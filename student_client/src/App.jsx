import { useEffect, useState } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { getPortalSettings } from "./config/systemConfig";
import Index from "./Index";
import Info from "./info";
import Mantainance from "./Mantainance";
import Result from "./Result";
import ResultAnalysisDashboard from "./ResultAnalysisDashboard";
import { getStoredAuthUser } from "./services/axiosClient";
import { systemSettingsApi } from "./services/studentApiService";
import TopperFinder from "./TopperFinder";
import PasswordRecoveryView from "./views/PasswordRecoveryView";
import TeacherAssignClassView from "./views/TeacherAssignClassView";
import TeacherDirectoryView from "./views/TeacherDirectoryView";
import TeacherProfileDetailView from "./views/TeacherProfileDetailView";
import StudentAttendanceDetailView from "./views/StudentAttendanceDetailView";
import TeacherAttendanceDetailView from "./views/TeacherAttendanceDetailView";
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

  if (maintenanceMode && !isAdminBypass && !isSettingsPath) {
    return <Mantainance />;
  }

  return (
    <BrowserRouter>
      {maintenanceMode && isAdminBypass && (
        <div className="bg-red-600 text-white text-[11px] font-black text-center py-1.5 px-3 sticky top-0 z-[9999] tracking-wide">
          মেইনটেন্যান্স মোড চালু আছে — সাধারণ ভিজিটর ও শিক্ষকদের জন্য পোর্টাল বন্ধ (শুধুমাত্র অ্যাডমিন অ্যাক্সেস চালু)
        </div>
      )}
      <Routes>
        <Route path="/" element={<Index />} />
        <Route path="/profile" element={<Index />} />
        <Route path="/promote" element={<Index />} />
        <Route path="/settings" element={<Index />} />
        <Route path="/attendance" element={<Index />} />
        <Route path="/teacher/attendance" element={<Index />} />
        <Route path="/search" element={<Index />} />
        <Route path="/admission" element={<Index />} />
        <Route path="/admission/:step" element={<Index />} />
        <Route path="/students/:studentId/attendance" element={<StudentAttendanceDetailView />} />
        <Route path="/students/:studentId" element={<Index />} />
        <Route path="/students/:studentId/edit" element={<Index />} />
        <Route path="/students/:studentId/edit/:step" element={<Index />} />
        <Route path="/password-recovery" element={<PasswordRecoveryView />} />

        <Route path="/student" element={<Info />} />
        <Route path="/result" element={<Result />} />
        <Route path="/teacher" element={<TeacherDirectoryView />} />
        <Route path="/teacher/assign-class" element={<TeacherAssignClassView />} />
        <Route path="/teacher/:id/attendance" element={<TeacherAttendanceDetailView />} />
        <Route path="/teacher/:id" element={<TeacherProfileDetailView />} />
        <Route path="/topper-finder" element={<TopperFinder />} />
        <Route path="/result-analysis" element={<ResultAnalysisDashboard />} />
        <Route path="/:Id" element={<Info />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;