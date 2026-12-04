const moment = require('moment-timezone');
const SystemSettings = require('../models/SystemSettings');
const EmailOutbox = require('../models/EmailOutbox');

const EVENT_SETTINGS = {
    teacher_registration: 'onRegisterEmail',
    teacher_profile_update: 'onEditEmail',
    teacher_approval: 'onApprovalEmail'
};

const EVENT_SETTING_DEFAULTS = {
    onRegisterEmail: true,
    onEditEmail: false,
    onApprovalEmail: true
};

const isTeacherEmailNotificationEnabled = (notificationPolicy, eventType) => (
    Boolean(EVENT_SETTINGS[eventType])
    && notificationPolicy?.emailEnabled !== false
    && (
        notificationPolicy?.teacher?.[EVENT_SETTINGS[eventType]]
        ?? EVENT_SETTING_DEFAULTS[EVENT_SETTINGS[eventType]]
    ) === true
);

const escapeHtml = (value) => String(value == null || value === '' ? '—' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const formatDate = (date = new Date()) => {
    const formatted = moment(date).tz(process.env.TIMEZONE || 'Asia/Dhaka');
    return formatted.isValid() ? formatted.format('DD/MM/YYYY hh:mm A') : '—';
};

const detailRows = (rows) => rows
    .filter(([, value]) => value !== undefined && value !== null && value !== '')
    .map(([label, value]) => `<tr><td style="padding:8px 0;color:#64748b;font-weight:700;">${escapeHtml(label)}</td><td style="padding:8px 0;text-align:right;color:#0f172a;font-weight:800;">${escapeHtml(value)}</td></tr>`)
    .join('');

const shell = ({ institutionName, address, eyebrow, title, recipientName, intro, content, footer }) => `
<!doctype html><html lang="bn"><head><meta charset="UTF-8"></head>
<body style="margin:0;padding:0;background:#f0f4ff;font-family:'Noto Sans Bengali','Hind Siliguri',Arial,sans-serif;color:#1e293b;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#f0f4ff;padding:28px 12px;"><tr><td align="center">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:620px;background:#fff;border-radius:20px;overflow:hidden;border:1px solid #e2e8f0;">
<tr><td style="background:#0b1830;padding:26px 24px;text-align:center;border-bottom:3px solid #d4a843;">
<p style="margin:0 0 7px;font-size:11px;font-weight:800;letter-spacing:1.5px;color:#f7e09a;">${escapeHtml(eyebrow)}</p>
<h1 style="margin:0;font-size:20px;font-weight:900;color:#fff;">${escapeHtml(institutionName)}</h1>
<p style="margin:5px 0 0;font-size:12px;color:#cbd5e1;">${escapeHtml(address)}</p>
<div style="display:inline-block;margin-top:13px;padding:6px 15px;border-radius:999px;background:#1f3a38;color:#f7e09a;font-size:12px;font-weight:800;">${escapeHtml(title)}</div>
</td></tr>
<tr><td style="padding:26px;">
<p style="margin:0 0 12px;font-size:15px;font-weight:800;color:#0b1830;">আসসালামু আলাইকুম, ${escapeHtml(recipientName)}</p>
<p style="margin:0 0 20px;font-size:13.5px;line-height:1.75;color:#475569;">${escapeHtml(intro)}</p>
${content}
</td></tr>
<tr><td style="background:#0b1830;padding:17px 22px;text-align:center;color:#cbd5e1;font-size:11.5px;line-height:1.6;">
<p style="margin:0;font-weight:800;color:#f7e09a;">${escapeHtml(institutionName)} · ERP সিস্টেম</p>
<p style="margin:4px 0 0;">${escapeHtml(footer)}: ${escapeHtml(formatDate())}</p>
</td></tr>
</table></td></tr></table></body></html>`;

const buildRegistrationEmail = (teacher, settings) => {
    const subject = 'শিক্ষক রেজিস্ট্রেশন আবেদন গৃহীত হয়েছে';
    const institutionName = settings.madrasahNameBng || 'আবদুর রাজ্জাক দাখিল মাদ্রাসা';
    const address = settings.addressBng || '';
    const content = `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:14px;padding:14px;">
<tr><td colspan="2" style="padding:8px 0 12px;font-weight:900;color:#0b1830;">নিবন্ধনের বিবরণ</td></tr>
${detailRows([
        ['নাম', teacher.fullNameBng],
        ['ইংরেজি নাম', teacher.fullNameEng],
        ['টিচার আইডি', teacher.teacherCode],
        ['বায়োমেট্রিক ID', teacher.biometricDeviceId],
        ['পদবি', teacher.designation],
        ['মোবাইল নম্বর', teacher.phone],
        ['বর্তমান অবস্থা', 'অনুমোদনের অপেক্ষায়']
    ])}</table>
<p style="margin:18px 0 0;padding:13px 15px;background:#fffbeb;border-left:4px solid #d4a843;border-radius:10px;color:#78350f;font-size:12.5px;line-height:1.7;">কর্তৃপক্ষ আবেদন যাচাই করার পর অ্যাকাউন্ট অনুমোদন করবেন। অনুমোদিত হলে আলাদা ইমেইলে জানানো হবে।</p>`;

    return {
        subject,
        text: `${subject}\nনাম: ${teacher.fullNameBng}\nটিচার আইডি: ${teacher.teacherCode}\nঅবস্থা: অনুমোদনের অপেক্ষায়\nকর্তৃপক্ষ যাচাই করার পর আপনাকে জানানো হবে।`,
        html: shell({
            institutionName,
            address,
            eyebrow: 'ARDM ENTERPRISE PORTAL',
            title: 'শিক্ষক রেজিস্ট্রেশন আবেদন গৃহীত হয়েছে',
            recipientName: teacher.fullNameBng,
            intro: 'আপনার শিক্ষক ও কর্মচারী পোর্টালের রেজিস্ট্রেশন আবেদন সফলভাবে জমা হয়েছে।',
            content,
            footer: 'আবেদনের তারিখ'
        })
    };
};

const PROFILE_FIELD_LABELS = {
    fullNameBng: 'নাম (বাংলা)',
    fullNameEng: 'নাম (ইংরেজি)',
    biometricDeviceId: 'বায়োমেট্রিক ID',
    designation: 'পদবি',
    subject: 'বিষয়',
    assignedClass: 'দায়িত্বপ্রাপ্ত শ্রেণি',
    basicSalary: 'মূল বেতন',
    phone: 'মোবাইল নম্বর',
    email: 'ইমেইল',
    role: 'Role',
    isActive: 'অ্যাকাউন্ট অবস্থা',
    joiningDate: 'যোগদানের তারিখ'
};

const formatProfileValue = (field, value) => {
    if (value === undefined || value === null || value === '') return '—';
    if (field === 'basicSalary') return `৳ ${Number(value).toLocaleString('bn-BD')}`;
    if (field === 'isActive') return value ? 'সক্রিয়' : 'নিষ্ক্রিয়';
    if (field === 'joiningDate') return formatDate(value);
    return String(value);
};

const buildProfileUpdateEmail = (teacher, changes, settings) => {
    const subject = 'আপনার শিক্ষক প্রোফাইল ও তথ্য হালনাগাদ করা হয়েছে';
    const institutionName = settings.madrasahNameBng || 'আবদুর রাজ্জাক দাখিল মাদ্রাসা';
    const changeRows = changes.map(({ field, before, after }) => (
        `<tr><td style="padding:10px;border-top:1px solid #e2e8f0;font-weight:800;">${escapeHtml(PROFILE_FIELD_LABELS[field])}</td><td style="padding:10px;border-top:1px solid #e2e8f0;color:#b91c1c;background:#fef2f2;">${escapeHtml(formatProfileValue(field, before))}</td><td style="padding:10px;border-top:1px solid #e2e8f0;color:#047857;font-weight:800;background:#ecfdf5;">${escapeHtml(formatProfileValue(field, after))}</td></tr>`
    )).join('');
    const identity = `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;margin-bottom:16px;"><tr><td style="padding:13px 15px;font-size:12.5px;color:#334155;"><strong>টিচার ID:</strong> ${escapeHtml(teacher.teacherCode)} &nbsp;·&nbsp; <strong>বায়োমেট্রিক ID:</strong> ${escapeHtml(teacher.biometricDeviceId)} &nbsp;·&nbsp; <strong>Role:</strong> ${escapeHtml(teacher.role)}</td></tr></table>`;
    const content = `${identity}<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;border:1px solid #cbd5e1;font-size:12.5px;">
<thead><tr style="background:#0b1830;color:#f7e09a;text-align:left;"><th style="padding:10px;">তথ্যের ধরন</th><th style="padding:10px;">আগের তথ্য</th><th style="padding:10px;">বর্তমান তথ্য</th></tr></thead>
<tbody>${changeRows}</tbody></table>
<p style="margin:18px 0 0;padding:13px 15px;background:#eff6ff;border-left:4px solid #2563eb;border-radius:10px;color:#1e3a8a;font-size:12.5px;line-height:1.7;">এই পরিবর্তন আপনি না করে থাকলে মাদ্রাসা কর্তৃপক্ষের সঙ্গে যোগাযোগ করুন।</p>`;
    const plainChanges = changes.map(({ field, before, after }) => (
        `${PROFILE_FIELD_LABELS[field]}: ${formatProfileValue(field, before)} → ${formatProfileValue(field, after)}`
    )).join('\n');

    return {
        subject,
        text: `${subject}\n${plainChanges}\nআপনি এই পরিবর্তন না করে থাকলে কর্তৃপক্ষের সঙ্গে যোগাযোগ করুন।`,
        html: shell({
            institutionName,
            address: settings.addressBng || '',
            eyebrow: 'PROFILE & SERVICE RECORD UPDATE',
            title: 'আপনার তথ্য হালনাগাদ করা হয়েছে',
            recipientName: teacher.fullNameBng,
            intro: 'মাদ্রাসার ERP সিস্টেমে আপনার প্রোফাইল ও সার্ভিস রেকর্ডের নিচের তথ্যগুলো পরিবর্তন করা হয়েছে।',
            content,
            footer: 'সর্বশেষ আপডেট'
        })
    };
};

const buildApprovalEmail = (teacher, settings) => {
    const subject = 'আপনার শিক্ষক অ্যাকাউন্ট অনুমোদিত হয়েছে';
    const institutionName = settings.madrasahNameBng || 'আবদুর রাজ্জাক দাখিল মাদ্রাসা';
    const clientOrigin = (process.env.CLIENT_URL || 'http://localhost:5173')
        .split(',')[0]
        .trim();
    let portalUrl = clientOrigin;
    try {
        portalUrl = new URL('/teacher', clientOrigin).toString();
    } catch {
        portalUrl = clientOrigin;
    }

    const content = `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:14px;padding:14px;">
<tr><td colspan="2" style="padding:8px 0 12px;font-weight:900;color:#0b1830;">অ্যাকাউন্ট ও লগইন তথ্য</td></tr>
${detailRows([
        ['শিক্ষকের নাম', teacher.fullNameBng],
        ['টিচার আইডি', teacher.teacherCode],
        ['বায়োমেট্রিক ID', teacher.biometricDeviceId],
        ['লগইন আইডি', teacher.phone || teacher.teacherCode],
        ['পদবি', teacher.designation],
        ['স্ট্যাটাস', 'অনুমোদিত']
    ])}</table>
<p style="margin:20px 0;text-align:center;"><a href="${escapeHtml(portalUrl)}" style="display:inline-block;padding:12px 24px;border-radius:12px;background:#0b1830;color:#f7e09a;text-decoration:none;font-weight:900;">পোর্টালে লগইন করুন</a></p>
<p style="margin:0;padding:13px 15px;background:#eff6ff;border-left:4px solid #2563eb;border-radius:10px;color:#1e3a8a;font-size:12.5px;line-height:1.7;">নিরাপত্তার স্বার্থে আপনার পাসওয়ার্ড গোপন রাখুন। এই ইমেইলে কোনো পাসওয়ার্ড পাঠানো হয়নি।</p>`;

    return {
        subject,
        text: `${subject}\nনাম: ${teacher.fullNameBng}\nটিচার আইডি: ${teacher.teacherCode}\nপোর্টালে লগইন: ${portalUrl}\nনিরাপত্তার জন্য পাসওয়ার্ড গোপন রাখুন।`,
        html: shell({
            institutionName,
            address: settings.addressBng || '',
            eyebrow: 'ACCOUNT APPROVED · ARDM PORTAL',
            title: 'আপনার শিক্ষক অ্যাকাউন্ট অনুমোদিত হয়েছে',
            recipientName: teacher.fullNameBng,
            intro: 'আপনার শিক্ষক অ্যাকাউন্ট অনুমোদিত হয়েছে। নিচের তথ্য দিয়ে পোর্টালে লগইন করতে পারবেন।',
            content,
            footer: 'অনুমোদনের তারিখ'
        })
    };
};

const buildTeacherNotification = (eventType, teacher, settings, changes = []) => {
    if (eventType === 'teacher_registration') return buildRegistrationEmail(teacher, settings);
    if (eventType === 'teacher_profile_update') {
        return changes.length ? buildProfileUpdateEmail(teacher, changes, settings) : null;
    }
    if (eventType === 'teacher_approval') return buildApprovalEmail(teacher, settings);
    return null;
};

const enqueueTeacherNotification = async ({ eventType, teacher, recipientEmail, changes = [] }) => {
    try {
        const settings = await SystemSettings.getSettings();
        const settingKey = EVENT_SETTINGS[eventType];
        const notificationPolicy = settings.notificationPolicy || {};
        if (!settingKey || !isTeacherEmailNotificationEnabled(notificationPolicy, eventType)) {
            return false;
        }

        const to = String(recipientEmail || teacher.email || '').trim();
        if (!to) return false;
        if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(to) || /[\r\n]/.test(to)) {
            console.warn('[EMAIL_OUTBOX_INVALID_RECIPIENT]', {
                eventType
            });
            return false;
        }
        const message = buildTeacherNotification(eventType, teacher, settings, changes);
        if (!message) return false;

        const queued = await EmailOutbox.create({
            eventType,
            to,
            ...message
        });
        console.info('[EMAIL_OUTBOX_QUEUED]', { id: String(queued._id), eventType });
        return true;
    } catch (error) {
        console.error('[EMAIL_OUTBOX_ENQUEUE_FAILED]', {
            eventType,
            errorName: String(error?.name || 'Error').slice(0, 60),
            errorCode: String(error?.code || 'UNKNOWN').slice(0, 60)
        });
        return false;
    }
};

module.exports = {
    buildTeacherNotification,
    isTeacherEmailNotificationEnabled,
    enqueueTeacherNotification
};
