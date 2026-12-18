import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "@tessera/ui";
import "./styles/app.css";
import { App } from "./App";
import { AuthProvider } from "./lib/auth";
import { I18nProvider } from "./lib/i18n";

const container = document.getElementById("root");
if (!container) throw new Error("Root element missing");

// StrictMode is intentionally off: its double mount would open two realtime
// connections and create throwaway rooms in development.
createRoot(container).render(
  <BrowserRouter>
    <I18nProvider>
      <AuthProvider>
        <App />
      </AuthProvider>
    </I18nProvider>
  </BrowserRouter>,
);

if (navigator.storage && typeof navigator.storage.persist === "function") {
  void navigator.storage.persist();
}

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    void navigator.serviceWorker.register("/sw.js").catch(() => {
      // Offline support is optional; the app still works online.
    });
  });
}
