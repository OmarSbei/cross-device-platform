import { SERVER_URL } from "./serverUrl";

/**
 * Cookieless counting. The server stores only an event name and a day; it
 * never sees who sent it and sets no identifier.
 */
export function sendMetric(
  name: "page_view" | "share_click" | "install_prompt" | "solo_start" | "solo_finish",
): void {
  try {
    void fetch(`${SERVER_URL}/api/metrics/event`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name }),
      keepalive: true,
    }).catch(() => {
      // Metrics must never break the app.
    });
  } catch {
    // ignore
  }
}
