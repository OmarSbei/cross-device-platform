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
  return `${window.location.protocol}//${window.location.hostname}:4000`;
}

export const SERVER_URL = resolveServerUrl();

export function joinUrlFor(code: string): string {
  if (typeof window === "undefined") return `/join/${code}`;
  return `${window.location.origin}/join/${code}`;
}
