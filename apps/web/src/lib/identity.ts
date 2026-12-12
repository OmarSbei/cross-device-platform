const TOKEN_KEY = "tessera.token";
const DISPLAY_TOKEN_KEY = "tessera.displayToken";
const NAME_KEY = "tessera.name";
const ACCOUNT_KEY = "tessera.account";
const RECENT_KEY = "tessera.recentRooms";

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string | null): void {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // Storage can be disabled; the session still works for this tab.
  }
}

export function getToken(): string | null {
  return read(TOKEN_KEY);
}

export function saveToken(token: string): void {
  write(TOKEN_KEY, token);
}

/** A screen keeps its own identity so it does not hijack a player session. */
export function getDisplayToken(): string | null {
  return read(DISPLAY_TOKEN_KEY);
}

export function saveDisplayToken(token: string): void {
  write(DISPLAY_TOKEN_KEY, token);
}

export function getSavedName(): string {
  return read(NAME_KEY) ?? "";
}

export function saveName(name: string): void {
  write(NAME_KEY, name.trim());
}

export function clearIdentity(): void {
  write(TOKEN_KEY, null);
  write(ACCOUNT_KEY, null);
}

export function saveAccount(account: unknown): void {
  try {
    write(ACCOUNT_KEY, JSON.stringify(account));
  } catch {
    // Ignore storage errors.
  }
}

export function getSavedAccount<T = unknown>(): T | null {
  try {
    const raw = read(ACCOUNT_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function recentCodes(): string[] {
  try {
    const raw = read(RECENT_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((value): value is string => typeof value === "string").slice(0, 4);
  } catch {
    return [];
  }
}

export function rememberCode(code: string): void {
  const next = [code.toUpperCase(), ...recentCodes().filter((item) => item !== code.toUpperCase())].slice(0, 4);
  write(RECENT_KEY, JSON.stringify(next));
}
