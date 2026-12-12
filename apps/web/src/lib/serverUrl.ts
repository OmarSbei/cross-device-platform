/**
 * The backend URL is configurable so a phone on the same Wi-Fi can reach the
 * laptop that runs the server. Without a VITE_SERVER_URL we derive it from the
 * page hostname, which keeps LAN testing working out of the box.
 */
function resolveServerUrl(): string {
  const configured = import.meta.env.VITE_SERVER_URL as string | undefined;
  if (configured && configured.trim().length > 0) {
    return configured.trim().replace(/\/$/, "");
  }
  if (typeof window === "undefined") return "http://localhost:4000";
  const host = window.location.hostname;
  const isLocal =
    host === "localhost" ||
    host === "127.0.0.1" ||
    /^192\.168\./.test(host) ||
    /^10\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host);
  if (isLocal) {
    return `${window.location.protocol}//${host}:4000`;
  }
  // Production frontend (e.g. Netlify) talks to the Render backend.
  return "https://cross-device-platform-1.onrender.com";
}

export const SERVER_URL = resolveServerUrl();

export function joinUrlFor(code: string): string {
  if (typeof window === "undefined") return `/join/${code}`;
  return `${window.location.origin}/join/${code}`;
}
