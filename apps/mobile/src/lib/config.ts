import Constants from "expo-constants";

/**
 * Resolve the backend URL. A physical phone cannot use localhost, so we fall
 * back to the host that serves the Expo bundle (usually the laptop's LAN IP)
 * and use port 4000. EXPO_PUBLIC_SERVER_URL overrides everything.
 */
function resolveServerUrl(): string {
  const explicit = process.env.EXPO_PUBLIC_SERVER_URL;
  if (explicit && explicit.trim().length > 0) {
    return explicit.trim().replace(/\/$/, "");
  }
  const legacy = Constants as unknown as {
    manifest2?: { extra?: { expoGo?: { debuggerHost?: string } } };
  };
  const hostUri =
    Constants.expoConfig?.hostUri ?? legacy.manifest2?.extra?.expoGo?.debuggerHost;
  const host = hostUri?.split(":")[0];
  if (host && host.length > 0) return `http://${host}:4000`;
  return "http://localhost:4000";
}

export const SERVER_URL = resolveServerUrl();

/**
 * Base URL for web assets such as game cover images. Mobile cannot resolve
 * relative paths, so relative catalog image paths are joined to this URL.
 */
function resolveWebUrl(): string {
  const explicit = process.env.EXPO_PUBLIC_WEB_URL;
  if (explicit && explicit.trim().length > 0) {
    return explicit.trim().replace(/\/$/, "");
  }
  return "https://tessera-platform.netlify.app";
}

export const WEB_URL = resolveWebUrl();
