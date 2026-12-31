/**
- ARDM Student Portal — API Service (Centralized ERP backend)
 */
import { ALLOWED_ROLES, syncPortalSettings } from '../config/systemConfig';
import axiosClient, {
    clearAuthSessionStorage,
    setAuthSessionStorage
} from './axiosClient';

export function assertPortalAccess(user) {
    if (!user || !(user._id || user.teacherCode)) {
        throw new Error('সার্ভার থেকে বৈধ ইউজার তথ্য পাওয়া যায়নি।');
    }
    if (user.registrationStatus === 'Pending') {
        throw new Error('আপনার রেজিস্ট্রেশন এখনও অনুমোদনের অপেক্ষায় আছে। অ্যাডমিনের সাথে যোগাযোগ করুন।');
    }
    if (user.registrationStatus === 'Rejected') {
        throw new Error('আপনার রেজিস্ট্রেশন বাতিল করা হয়েছে। অ্যাডমিনের সাথে যোগাযোগ করুন।');
    }
    if (user.isActive === false) {
        throw new Error('আপনার অ্যাকাউন্টটি নিষ্ক্রিয় করা হয়েছে।');
    }
    if (!ALLOWED_ROLES.includes(user.role)) {
        throw new Error('এই পোর্টালে প্রবেশের অনুমতি আপনার নেই।');
    }
    return true;
}

const unwrapUser = (res) =>
    res?.data?.data?.teacher || res?.data?.data?.user || res?.data?.data;

export const authApi = {
    async login(identifier, password) {
        const cleanId = String(identifier || '').trim();
        const res = await axiosClient.post('/auth/login', {
            phone: cleanId,
            identifier: cleanId,
            teacherCode: cleanId,
            password: String(password || '').trim()
        });
        const body = res.data?.data || res.data || {};
        const token = body.token || body.accessToken;
        const user = body.teacher || body.user;
        if (!token || !user) {
            throw new Error('সার্ভার থেকে বৈধ লগইন সেশন পাওয়া যায়নি।');
        }
        assertPortalAccess(user);
        setAuthSessionStorage(token, user);
        return { user, token, message: res.data?.message };
    },

    async me() {
        const res = await axiosClient.get('/auth/me');
        const user = unwrapUser(res);
        assertPortalAccess(user);
        return user;
    },

    async forgotPassword(email) {
        const res = await axiosClient.post('/auth/forgot-password', {
            email: String(email || '').trim().toLowerCase()
        });
        return res.data;
    },

    async resetPassword(token, newPassword) {
        const res = await axiosClient.post('/auth/reset-password', {
            token: String(token || '').trim(),
            newPassword: String(newPassword || '').trim()
        });
        return res.data;
    },

    async changePassword(currentPassword, newPassword, currentUserObj = null) {
        const res = await axiosClient.patch('/auth/change-password', {
            currentPassword: String(currentPassword || '').trim(),
            newPassword: String(newPassword || '').trim()
        });
        const newToken = res.data?.data?.token;
        if (newToken) {
            setAuthSessionStorage(newToken, currentUserObj);
        }
        return res.data;
    },

    async getUserSessions(userId) {
        const res = await axiosClient.get(`/auth/users/${encodeURIComponent(userId)}/sessions`);
        return res.data?.data || res.data || {};
    },

    async revokeUserSessions(userId) {
        const res = await axiosClient.post(`/auth/users/${encodeURIComponent(userId)}/sessions/revoke-all`);
        return res.data;
    },

    async revokeSession(sessionId) {
        const res = await axiosClient.delete(`/auth/admin/sessions/${encodeURIComponent(sessionId)}`);
        return res.data;
    },

    async logout() {
        try {
            await axiosClient.post('/auth/logout');
        } catch (e) {
            /* অফলাইনে থাকলেও লোকাল সেশন মুছবে */
        } finally {
            clearAuthSessionStorage();
        }
    }
};

export const systemSettingsApi = {
    /** GET /system/settings/public (লগইন ছাড়াই পোর্টাল সেটিংস লোড) */
    async getPublicSettings() {
        const res = await axiosClient.get('/system/settings/public');
        const data = res.data?.data || res.data || {};
        if (data.studentPortal) {
            syncPortalSettings(data.studentPortal);
        }
        return data;
    },

    /** GET /system/settings (পূর্ণ গ্লোবাল সেটিংস) */
    async getSettings() {
        const res = await axiosClient.get('/system/settings');
        const data = res.data?.data || res.data || {};
        if (data.studentPortal) {
            syncPortalSettings(data.studentPortal);
        }
        return data;
    },
    /** GET /system/dashboard (Admin/SuperAdmin master overview) */
    async getDashboard() {
        const res = await axiosClient.get('/system/dashboard');
        return res.data?.data || res.data || {};
    },

    /** PUT /system/settings (SuperAdmin / Admin আপডেট) */
    async updateSettings(payload) {
        const res = await axiosClient.put('/system/settings', payload);
        const data = res.data?.data || res.data || {};
        if (data.studentPortal) {
            syncPortalSettings(data.studentPortal);
        }
        return { data, message: res.data?.message };
    }
};

export const analyticsApi = {
    async getWebsites() {
        const res = await axiosClient.get('/analytics/websites');
        return res.data?.data?.websites || [];
    },
    async getStats() {
        const res = await axiosClient.get('/analytics/stats');
        return res.data?.data || { totals: {}, websites: [], recent: [] };
    },
    async createWebsite(payload) {
        const res = await axiosClient.post('/analytics/websites', payload);
        return res.data?.data?.website;
    },
    async updateWebsite(id, payload) {
        const res = await axiosClient.patch(`/analytics/websites/${id}`, payload);
        return res.data?.data?.website;
    },
    async deleteWebsite(id) {
        const res = await axiosClient.delete(`/analytics/websites/${id}`);
        return res.data;
    },
    async clearWebsiteLogs(id) {
        const res = await axiosClient.delete(`/analytics/logs/${id}`);
        return res.data;
    },
    async clearAllLogs() {
        const res = await axiosClient.delete('/analytics/logs');
        return res.data;
    }
};

export const teacherPortalApi = {
    /** GET /teachers/my-portal/dashboard */
    async getMyDashboard(params = {}) {
        const res = await axiosClient.get('/teachers/my-portal/dashboard', { params });
        return res.data?.data || res.data || {};
    },

    /** GET /attendance/my-summary?month=MM&year=YYYY[&teacherId=...] */
    async getMyMonthlyAttendance(month, year, teacherId) {
        const params = { month, year };
        if (teacherId) params.teacherId = teacherId;
        const res = await axiosClient.get('/attendance/my-summary', {
            params
        });
        return res.data?.data || res.data || {};
    },

    /** GET /payroll/sheets */
    async getMySalaryHistory(params = {}) {
        const res = await axiosClient.get('/payroll/sheets', { params });
        return res.data?.data || res.data || [];
    },

    /** GET /teachers (র‍্যাংক অনুযায়ী তালিকা) */
    async listTeachers(params = {}) {
        const res = await axiosClient.get('/teachers', { params });
        return res.data?.data?.teachers || [];
    },

    /** GET /teachers/:id */
    async getTeacherById(id) {
        const res = await axiosClient.get(`/teachers/${encodeURIComponent(id)}`);
        return res.data?.data || null;
    },

    async publicVerifyTeacher(teacherCode) {
        const res = await axiosClient.get(
            `/teachers/public/verify/${encodeURIComponent(teacherCode)}`
        );
        return res.data?.data || null;
    },

    /** PATCH /teachers/:id (Admin / SuperAdmin) */
    async updateTeacher(id, payload) {
        const res = await axiosClient.patch(`/teachers/${encodeURIComponent(id)}`, payload);
        return res.data?.data?.teacher || res.data?.data || res.data;
    },

    /** PATCH /teachers/:id/approve (Admin / SuperAdmin) */
    async approveTeacher(id, payload) {
        const res = await axiosClient.patch(`/teachers/${encodeURIComponent(id)}/approve`, payload);
        return res.data?.data?.teacher || res.data?.data || res.data;
    },

    /** DELETE /teachers/:id (Admin / SuperAdmin; pending registrations only) */
    async deletePendingTeacher(id) {
        const res = await axiosClient.delete(`/teachers/${encodeURIComponent(id)}`);
        return res.data;
    },

    /** POST /teachers/recalculate-ranks (Admin) */
    async recalculateRanks() {
        const res = await axiosClient.post('/teachers/recalculate-ranks');
        return res.data;
    },

    /** PATCH /teachers/:id/reset-password (Admin / SuperAdmin) */
    async resetTeacherPassword(id, newPassword) {
        const res = await axiosClient.patch(`/teachers/${encodeURIComponent(id)}/reset-password`, {
            newPassword: String(newPassword || '').trim()
        });
        return res.data;
    }
};

export const studentApi = {
    async list(params = {}) {
        const res = await axiosClient.get('/students', { params });
        return res.data?.data?.students || [];
    },

    async getById(id) {
        const res = await axiosClient.get(`/students/${encodeURIComponent(id)}`);
        return res.data?.data || null;
    },

    async create(payload) {
        const res = await axiosClient.post('/students', payload);
        return { student: res.data?.data, message: res.data?.message };
    },

    async update(id, payload) {
        const res = await axiosClient.patch(`/students/${encodeURIComponent(id)}`, payload);
        return { student: res.data?.data, message: res.data?.message };
    },

    async remove(id, statusReason = '') {
        const res = await axiosClient.delete(`/students/${encodeURIComponent(id)}`, {
            data: statusReason ? { statusReason } : {}
        });
        return { message: res.data?.message };
    },

    async listDeleted(params = {}) {
        const res = await axiosClient.get('/students', {
            params: { ...params, includeDeleted: 'true', status: 'Deleted' }
        });
        return res.data?.data?.students || [];
    },

    async restore(id, payload = {}) {
        const res = await axiosClient.patch(
            `/students/${encodeURIComponent(id)}/restore`,
            payload
        );
        return { student: res.data?.data, message: res.data?.message };
    },

    async permanentDelete(id) {
        const res = await axiosClient.delete(
            `/students/${encodeURIComponent(id)}/permanent`
        );
        return { message: res.data?.message };
    },

    async publicVerify(studentCode) {
        const res = await axiosClient.get(
            `/students/public/verify/${encodeURIComponent(studentCode)}`
        );
        return res.data?.data || null;
    },

    async metadata() {
        const res = await axiosClient.get('/students/metadata');
        return res.data?.data || {};
    },

    async legacyLookup(studentCode) {
        const res = await axiosClient.get(
            `/students/legacy-lookup/${encodeURIComponent(studentCode)}`
        );
        return { ...(res.data?.data || {}), message: res.data?.message };
    },

    async promoteBulk(payload) {
        const res = await axiosClient.post('/students/promote', payload);
        return { ...(res.data?.data || {}), message: res.data?.message };
    }
};

export const protoyonCertificateApi = {
    async list(page = 1) {
        const res = await axiosClient.get('/certificates', { params: { page } });
        return res.data?.data || { certificates: [], pagination: {} };
    },

    async create(studentCodes, expiresAt) {
        const res = await axiosClient.post('/certificates', { studentCodes, expiresAt });
        return res.data?.data || {};
    },

    async publicVerify(publicId) {
        const res = await axiosClient.get(
            `/certificates/public/verify/${encodeURIComponent(publicId)}`
        );
        return res.data?.data || null;
    },

    async remove(id) {
        const res = await axiosClient.delete(`/certificates/${encodeURIComponent(id)}`);
        return res.data?.data || {};
    },

    async removeBulk(ids) {
        const res = await axiosClient.delete('/certificates/bulk', { data: { ids } });
        return res.data?.data || {};
    }
};

export const studentAttendanceApi = {
    async getDaily(params = {}) {
        const res = await axiosClient.get('/attendance/students/daily', { params });
        return res.data?.data || {};
    },

    async override(payload) {
        const res = await axiosClient.put('/attendance/students/override', payload);
        return { data: res.data?.data, message: res.data?.message };
    },

    async saveBulk(payload) {
        const res = await axiosClient.put('/attendance/students/bulk', payload);
        return { data: res.data?.data, message: res.data?.message };
    },

    async getMonthly(params = {}) {
        const res = await axiosClient.get('/attendance/students/monthly', { params });
        return res.data?.data || {};
    },

    async getRangeReport(params = {}) {
        const res = await axiosClient.get('/attendance/students/report', { params });
        return res.data?.data || {};
    },

    async setClassWorkingDay(payload) {
        const res = await axiosClient.put('/attendance/students/class-working-day', payload);
        return { data: res.data?.data, message: res.data?.message };
    },

    async uploadUsb({ file, rawLogsText }) {
        if (file) {
            const formData = new FormData();
            formData.append('file', file);
            const res = await axiosClient.post('/attendance/students/upload-usb', formData, {
                headers: { 'Content-Type': 'multipart/form-data' },
                timeout: 60000
            });
            return { data: res.data?.data, message: res.data?.message };
        }
        const res = await axiosClient.post(
            '/attendance/students/upload-usb',
            { rawLogsText },
            { timeout: 60000 }
        );
        return { data: res.data?.data, message: res.data?.message };
    },

    async reconcile(payload = {}) {
        const res = await axiosClient.post('/attendance/students/reconcile', payload);
        return { data: res.data?.data, message: res.data?.message };
    },

    async setSpecialDate(payload) {
        const res = await axiosClient.post('/attendance/special-date', payload);
        return { data: res.data?.data, message: res.data?.message };
    },

    async getPublicAttendance(studentCode, params = {}) {
        const res = await axiosClient.get(
            `/attendance/students/public/${encodeURIComponent(studentCode)}`,
            { params }
        );
        return res.data?.data || {};
    }
};

export const teacherAttendanceApi = {
    async getDaily(params = {}) {
        const res = await axiosClient.get('/attendance/daily', { params });
        return res.data?.data || {};
    },

    async override(payload) {
        const res = await axiosClient.put('/attendance/override', payload);
        return { data: res.data?.data, message: res.data?.message };
    },

    async excuseLateOrDuty(payload) {
        const res = await axiosClient.post('/attendance/excuse-late', payload);
        return { data: res.data?.data, message: res.data?.message };
    },

    async getBulk(params = {}) {
        const res = await axiosClient.get('/attendance/bulk', { params });
        return res.data?.data || {};
    },

    async saveBulk(payload) {
        const res = await axiosClient.put('/attendance/bulk', payload);
        return { data: res.data?.data, message: res.data?.message };
    },

    async getMonthlySummary(params = {}) {
        const res = await axiosClient.get('/attendance/my-summary', { params });
        return res.data?.data || {};
    },

    async uploadUsb({ file, rawLogsText }) {
        if (file) {
            const formData = new FormData();
            formData.append('file', file);
            const res = await axiosClient.post('/attendance/upload-usb-logs', formData, {
                headers: { 'Content-Type': 'multipart/form-data' },
                timeout: 60000
            });
            return { data: res.data?.data, message: res.data?.message };
        }
        const res = await axiosClient.post(
            '/attendance/upload-usb-logs',
            { rawLogsText },
            { timeout: 60000 }
        );
        return { data: res.data?.data, message: res.data?.message };
    },

    async setSpecialDate(payload) {
        const res = await axiosClient.post('/attendance/special-date', payload);
        return { data: res.data?.data, message: res.data?.message };
    },

    async runDailyAudit(payload = {}) {
        const res = await axiosClient.post('/attendance/run-daily-audit', payload);
        return { data: res.data?.data, message: res.data?.message };
    }
};

export default studentApi;