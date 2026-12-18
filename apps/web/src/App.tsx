import { Suspense, lazy, useEffect, useState } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { CookieNotice } from "./components/CookieNotice";
import { CookieSettings } from "./components/CookieSettings";
import { sendMetric } from "./lib/metrics";

const HomePage = lazy(() => import("./pages/HomePage").then((m) => ({ default: m.HomePage })));
const JoinPage = lazy(() => import("./pages/JoinPage").then((m) => ({ default: m.JoinPage })));
const LibraryPage = lazy(() => import("./pages/LibraryPage").then((m) => ({ default: m.LibraryPage })));
const PlayPage = lazy(() => import("./pages/PlayPage").then((m) => ({ default: m.PlayPage })));
const DisplayPage = lazy(() => import("./pages/DisplayPage").then((m) => ({ default: m.DisplayPage })));
const LegalPage = lazy(() => import("./pages/LegalPage").then((m) => ({ default: m.LegalPage })));
const SoloPage = lazy(() => import("./pages/SoloPage").then((m) => ({ default: m.SoloPage })));
const DownloadPage = lazy(() => import("./pages/DownloadPage").then((m) => ({ default: m.DownloadPage })));

function PageMetrics() {
  const location = useLocation();
  useEffect(() => {
    sendMetric("page_view");
  }, [location.pathname]);
  return null;
}

function PageFallback() {
  return (
    <div className="account-loading container">
      <p className="muted">Loading…</p>
    </div>
  );
}

export function App() {
  const [cookieSettingsOpen, setCookieSettingsOpen] = useState(false);
  useEffect(() => {
    const handler = () => setCookieSettingsOpen(true);
    window.addEventListener("tessera:cookie-settings", handler);
    return () => window.removeEventListener("tessera:cookie-settings", handler);
  }, []);
  return (
    <>
      <PageMetrics />
      <Suspense fallback={<PageFallback />}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/games" element={<LibraryPage />} />
          <Route path="/solo" element={<SoloPage />} />
          <Route path="/join" element={<JoinPage />} />
          <Route path="/join/:code" element={<JoinPage />} />
          <Route path="/play/:code" element={<PlayPage />} />
          <Route path="/play" element={<Navigate to="/join" replace />} />
          <Route path="/display" element={<DisplayPage />} />
          <Route path="/display/:code" element={<DisplayPage />} />
          <Route path="/download" element={<DownloadPage />} />
          <Route path="/terms" element={<LegalPage kind="terms" />} />
          <Route path="/privacy" element={<LegalPage kind="privacy" />} />
          <Route path="/cookies" element={<LegalPage kind="cookies" />} />
          <Route path="/signin" element={<Navigate to="/" replace />} />
          <Route path="/signup" element={<Navigate to="/" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
      <CookieNotice onOpenSettings={() => setCookieSettingsOpen(true)} />
      <CookieSettings open={cookieSettingsOpen} onClose={() => setCookieSettingsOpen(false)} />
    </>
  );
}