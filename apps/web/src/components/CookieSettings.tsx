import { useEffect, useState } from "react";

const CONSENT_KEY = "tessera.cookieConsent";

const STORED_KEYS = [
  "tessera.token",
  "tessera.displayToken",
  "tessera.name",
  "tessera.account",
  "tessera.recentRooms",
  "tessera.storageNotice",
  "tessera.cookieConsent",
];

export function getCookieConsent(): string {
  try {
    return window.localStorage.getItem(CONSENT_KEY) ?? "unset";
  } catch {
    return "unset";
  }
}

export function setCookieConsent(value: string): void {
  try {
    window.localStorage.setItem(CONSENT_KEY, value);
  } catch {
    // ignore
  }
}

interface Props {
  open: boolean;
  onClose: () => void;
}

export function CookieSettings({ open, onClose }: Props) {
  const [cleared, setCleared] = useState(false);

  useEffect(() => {
    if (!open) setCleared(false);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const clearData = () => {
    try {
      for (const key of STORED_KEYS) window.localStorage.removeItem(key);
    } catch {
      // ignore
    }
    setCleared(true);
  };

  return (
    <div className="cookie-modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="Cookie settings">
      <div className="cookie-modal" onClick={(e) => e.stopPropagation()}>
        <div className="cookie-modal-head">
          <h2>Cookie settings</h2>
          <button type="button" className="cookie-modal-close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
        <p className="muted small">
          Tessera uses only essential storage. There are no tracking or
          advertising cookies.
        </p>
        <ul className="cookie-list">
          <li>
            <strong>Essential storage (always on)</strong>
            <span className="muted small">
              Sign-in token, display name, recent room codes, and your cookie
              choice. Needed for the app to work.
            </span>
          </li>
          <li>
            <strong>Analytics / advertising</strong>
            <span className="muted small">None. Tessera does not track you.</span>
          </li>
        </ul>
        {cleared ? (
          <p className="success-text">Stored data cleared. Reload to apply.</p>
        ) : (
          <button type="button" className="btn btn-ghost btn-sm" onClick={clearData}>
            Clear stored data
          </button>
        )}
        <div className="cookie-modal-actions">
          <button type="button" className="btn btn-primary btn-sm" onClick={onClose}>
            Save and close
          </button>
        </div>
      </div>
    </div>
  );
}
