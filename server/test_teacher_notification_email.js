const assert = require('node:assert/strict');
const {
    buildTeacherNotification,
    isTeacherEmailNotificationEnabled
} = require('./src/services/teacherNotificationEmail.service');

const settings = {
    madrasahNameBng: 'মাদ্রাসা <script>',
    addressBng: 'রাঙ্গুনিয়া',
    notificationPolicy: {
        emailEnabled: true,
        teacher: {
            onRegisterEmail: true,
            onEditEmail: false,
            onApprovalEmail: true
        }
    }
};

const teacher = {
    fullNameBng: 'শিক্ষক <img src=x>',
    fullNameEng: 'Teacher',
    teacherCode: '1026030301',
    biometricDeviceId: 123,
    designation: 'সহকারী শিক্ষক',
    phone: '01700000000',
    email: 'teacher@example.test',
    registrationStatus: 'Pending'
};

assert.equal(isTeacherEmailNotificationEnabled(settings.notificationPolicy, 'teacher_registration'), true);
assert.equal(isTeacherEmailNotificationEnabled(settings.notificationPolicy, 'teacher_profile_update'), false);
assert.equal(isTeacherEmailNotificationEnabled({}, 'teacher_registration'), true);
assert.equal(isTeacherEmailNotificationEnabled({}, 'teacher_profile_update'), false);
assert.equal(isTeacherEmailNotificationEnabled({
    ...settings.notificationPolicy,
    emailEnabled: false
}, 'teacher_approval'), false);
assert.equal(isTeacherEmailNotificationEnabled(settings.notificationPolicy, 'unknown'), false);

const registration = buildTeacherNotification('teacher_registration', teacher, settings);
assert.match(registration.subject, /রেজিস্ট্রেশন/);
assert.match(registration.html, /&lt;img src=x&gt;/);
assert.match(registration.html, /&lt;script&gt;/);
assert.doesNotMatch(registration.html, /<img src=x>/);

const profile = buildTeacherNotification('teacher_profile_update', teacher, settings, [{
    field: 'designation',
    before: 'সহকারী শিক্ষক',
    after: '<script>alert(1)</script>'
}]);
assert.match(profile.html, /আগের তথ্য/);
assert.match(profile.html, /বায়োমেট্রিক ID/);
assert.match(profile.html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
assert.doesNotMatch(profile.html, /<script>/);
assert.equal(buildTeacherNotification('teacher_profile_update', teacher, settings, []), null);

const approval = buildTeacherNotification('teacher_approval', teacher, settings);
assert.match(approval.html, /অনুমোদিত/);
assert.match(approval.text, /1026030301/);
assert.doesNotMatch(approval.html, /password|পাসওয়ার্ড:/i);

console.log('Teacher notification email tests passed: settings gates, event templates, and HTML escaping.');
