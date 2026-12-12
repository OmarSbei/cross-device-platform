import { useState } from "react";
import { Link, useLocation } from "react-router-dom";

const KEY = "tessera.storageNotice";

function dismissed(): boolean {
  try {
    return window.localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

interface Props {
  onOpenSettings?: () => void;
}

export function CookieNotice({ onOpenSettings }: Props = {}) {
  const location = useLocation();
  const [visible, setVisible] = useState(() => !dismissed());
  // Shared screens and phone controllers are part of a live game, not a place
  // for a website notice.
  if (!visible || location.pathname.startsWith("/display") || location.pathname.startsWith("/play")) {
    return null;
  }

  const accept = () => {
    try {
      window.localStorage.setItem(KEY, "1");
      window.localStorage.setItem("tessera.cookieConsent", "essential");
    } catch {
      // The notice can reappear if storage is unavailable.
    }
    setVisible(false);
  };

  return (
    <div className="storage-notice" role="region" aria-label="Cookies and storage">
      <div className="storage-notice-copy">
        <strong>No tracking cookies. Ever.</strong>
        <p>
          Tessera keeps a sign-in token and your display name in this browser so
          a refresh does not lose your seat. Nothing is sold or shared with ad
          networks.{" "}
          <Link to="/cookies">What we store</Link>.
        </p>
      </div>
      <div className="storage-notice-actions">
        <Link to="/privacy" className="storage-notice-link">
          Privacy
        </Link>
        {onOpenSettings ? (
          <button type="button" className="storage-notice-link" onClick={onOpenSettings}>
            Cookie settings
          </button>
        ) : null}
        <button type="button" className="ts-btn ts-btn--primary ts-btn--sm" onClick={accept}>
          <span>Got it</span>
        </button>
      </div>
    </div>
  );
}
