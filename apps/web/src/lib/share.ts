import { SERVER_URL, joinUrlFor } from "./serverUrl";
import { sendMetric } from "./metrics";

export function roomShareUrl(code: string): string {
  return `${SERVER_URL}/j/${code}`;
}

export async function shareRoom(
  code: string,
  gameName?: string,
): Promise<"shared" | "copied" | "failed"> {
  sendMetric("share_click");
  const url = roomShareUrl(code);
  const text = gameName
    ? `Join my ${gameName} game on Tessera. Room ${code}.`
    : `Join my Tessera game. Room ${code}.`;
  try {
    if (navigator.share) {
      await navigator.share({ title: `Tessera · Room ${code}`, text, url });
      return "shared";
    }
  } catch {
    // The user cancelled or the browser refused. Fall through to copy.
  }
  try {
    await navigator.clipboard.writeText(`${text} ${url}`);
    return "copied";
  } catch {
    try {
      window.prompt("Copy this room link", url);
      return "copied";
    } catch {
      return "failed";
    }
  }
}

export function fallbackJoinUrl(code: string): string {
  return joinUrlFor(code);
}
