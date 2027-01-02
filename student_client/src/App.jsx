import { lazy, Suspense, useEffect, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { getPortalSettings } from "./config/systemConfig";
import { getStoredAuthUser } from "./services/axiosClient";
import { systemSettingsApi } from "./services/studentApiService";
import ToastProvider from "./components/teacher/context/ToastContext";

const Index = lazy(() => import("./Index"));
const Info = lazy(() => import("./info"));
const Mantainance = lazy(() => import("./Mantainance"));
const Result = lazy(() => import("./Result"));
const ResultAnalysisDashboard = lazy(() => import("./ResultAnalysisDashboard"));
const TopperFinder = lazy(() => import("./TopperFinder"));
const PasswordRecoveryView = lazy(() => import("./views/PasswordRecoveryView"));
const TeacherAssignClassView = lazy(() => import("./views/TeacherAssignClassView"));
const TeacherDirectoryView = lazy(() => import("./views/TeacherDirectoryView"));
const TeacherProfileDetailView = lazy(() => import("./views/TeacherProfileDetailView"));
const StudentAttendanceDetailView = lazy(() => import("./views/StudentAttendanceDetailView"));
const TeacherAttendanceDetailView = lazy(() => import("./views/TeacherAttendanceDetailView"));
const ProtoyonCertificateVerificationPage = lazy(() => import("./views/ProtoyonCertificateVerificationPage"));
const ProtoyonCertificateIssuePage = lazy(() => import("./views/ProtoyonCertificateIssuePage"));
const PayrollManagement = lazy(() => import("./pages/admin/PayrollManagement"));
const PageLoading = () => (
  <div
    className="min-h-screen flex items-center justify-center bg-[#f8fafc]"
    role="status"
    aria-live="polite"
  >
    <div className="flex flex-col items-center gap-4">
      <div className="relative h-14 w-14">
        <div className="absolute inset-0 rounded-full border-4 border-slate-200" />
        <div className="absolute inset-0 rounded-full border-4 border-transparent border-t-[#d4a843] animate-spin" />
        <div className="absolute inset-[11px] rounded-full bg-[#060d1f]" />
      </div>
      <p className="text-sm font-black tracking-wide text-slate-600">পেজ লোড হচ্ছে...</p>
    </div>
  </div>
);

const withSuspense = (Component) => (
  <Suspense fallback={<PageLoading />}>
    <Component />
  </Suspense>
);

function App() {
  const [maintenanceMode, setMaintenanceMode] = useState(
    () => Boolean(getPortalSettings().maintenanceMode)
  );

  useEffect(() => {
    let active = true;
    systemSettingsApi
      .getPublicSettings()
      .then((res) => {
        if (!active) return;
        const sp = res?.studentPortal || {};
        if (typeof sp.maintenanceMode === "boolean") {
          setMaintenanceMode(sp.maintenanceMode);
        }
      })
      .catch(() => {
        // অফলাইন বা সার্ভার ডাউন থাকলে localStorage-এ সংরক্ষিত সর্বশেষ সেটিংস ব্যবহার করবে
      });

    return () => {
      active = false;
    };
  }, []);

  const storedUser = getStoredAuthUser();
  const isAdminBypass = ["Admin", "SuperAdmin"].includes(storedUser?.role);
  const isSettingsPath = window.location.pathname === "/settings";
  const isPublicCertificateVerification =
    /^\/(?:certificate\/verify(?:\/[^/]+)?|protoyon\/[^/]+)$/.test(window.location.pathname);

  if (maintenanceMode && !isAdminBypass && !isSettingsPath && !isPublicCertificateVerification) {
    return withSuspense(Mantainance);
  }

  return (
    <BrowserRouter>
      <ToastProvider>
      {maintenanceMode && isAdminBypass && (
        <div className="bg-red-600 text-white text-[11px] font-black text-center py-1.5 px-3 sticky top-0 z-[9999] tracking-wide">
          মেইনটেন্যান্স মোড চালু আছে — সাধারণ ভিজিটর ও শিক্ষকদের জন্য পোর্টাল বন্ধ (শুধুমাত্র অ্যাডমিন অ্যাক্সেস চালু)
        </div>
      )}
      <Routes>
        <Route path="/" element={withSuspense(Index)} />
        <Route path="/profile" element={withSuspense(Index)} />
        <Route path="/promote" element={withSuspense(Index)} />
        <Route path="/settings" element={withSuspense(Index)} />
        <Route path="/analytics" element={withSuspense(Index)} />
        <Route path="/certificates" element={withSuspense(Index)} />
        <Route
          path="/certificates/issue"
          element={
            storedUser
              ? withSuspense(ProtoyonCertificateIssuePage)
              : <Navigate to="/" replace />
          }
        />
        <Route path="/certificate/verify" element={withSuspense(ProtoyonCertificateVerificationPage)} />
        <Route path="/certificate/verify/:publicId" element={withSuspense(ProtoyonCertificateVerificationPage)} />
        <Route path="/protoyon/:publicId" element={<Navigate to={(window.location.pathname.replace('/protoyon/', '/certificate/verify/')) + window.location.search} replace />} />
        <Route path="/attendance" element={withSuspense(Index)} />
        <Route path="/teacher/attendance" element={withSuspense(Index)} />
        <Route path="/search" element={withSuspense(Index)} />
        <Route path="/admission" element={withSuspense(Index)} />
        <Route path="/admission/:step" element={withSuspense(Index)} />
        <Route path="/students/:studentId/attendance" element={withSuspense(StudentAttendanceDetailView)} />
        <Route path="/students/:studentId" element={withSuspense(Index)} />
        <Route path="/students/:studentId/edit" element={withSuspense(Index)} />
        <Route path="/students/:studentId/edit/:step" element={withSuspense(Index)} />
        <Route path="/password-recovery" element={withSuspense(PasswordRecoveryView)} />

        <Route path="/student" element={withSuspense(Info)} />
        <Route path="/result" element={withSuspense(Result)} />
        <Route path="/teacher" element={withSuspense(TeacherDirectoryView)} />
        <Route path="/teacher/approvals" element={withSuspense(TeacherDirectoryView)} />
        <Route path="/teacher/assign-class" element={withSuspense(TeacherAssignClassView)} />
        <Route path="/teacher/:id/attendance" element={withSuspense(TeacherAttendanceDetailView)} />
        <Route path="/teacher/:id" element={withSuspense(TeacherProfileDetailView)} />
        <Route
          path="/admin/payroll"
          element={
            ["Admin", "SuperAdmin"].includes(storedUser?.role)
              ? withSuspense(PayrollManagement)
              : <Navigate to="/" replace />
          }
        />
        <Route path="/topper-finder" element={withSuspense(TopperFinder)} />
        <Route
          path="/result-analysis"
          element={
            ["Admin", "SuperAdmin"].includes(storedUser?.role)
              ? withSuspense(ResultAnalysisDashboard)
              : <Navigate to="/" replace />
          }
        />
        <Route path="/:Id" element={withSuspense(Info)} />
      </Routes>
      </ToastProvider>
    </BrowserRouter>
  );
}

export default App;