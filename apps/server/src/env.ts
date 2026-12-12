import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { ROOM_TTL_MS } from "@tessera/contracts";

export interface Env {
  port: number;
  host: string;
  corsOrigins: string[];
  publicWebUrl: string;
  brandName: string;
  brandTagline: string;
  roomTtlMs: number;
  /** SQLite file for accounts, sessions and game results (local fallback). */
  databasePath: string;
  /** Turso/libsql database URL. When set, used instead of the local file. */
  tursoUrl: string | null;
  /** Turso auth token. */
  tursoAuthToken: string | null;
  /** Resend API key. Without it, auth emails print to the server log. */
  resendApiKey: string | null;
  emailFrom: string;
  /** SMTP settings for sending email without a verified domain (e.g. Gmail). */
  smtpHost: string | null;
  smtpPort: number;
  smtpUser: string | null;
  smtpPass: string | null;
  supportEmail: string;
  /** Optional webhook that receives JSON error reports. */
  errorWebhookUrl: string | null;
  /** Days a finished-game row is kept before the cleanup removes it. */
  resultRetentionDays: number;
  adminToken: string | null;
  version: string;
}

function parsePort(raw: string | undefined, fallback: number): number {
  if (raw === undefined || raw.trim() === "") return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1 || value > 65535) return fallback;
  return value;
}

function parseOrigins(raw: string | undefined): string[] {
  return (raw ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
}

export function loadDotenv(): void {
  const candidates = [
    resolve(process.cwd(), ".env"),
    resolve(process.cwd(), "..", ".env"),
    resolve(process.cwd(), "..", "..", ".env"),
  ];
  const file = candidates.find((path) => existsSync(path));
  if (!file) return;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const equals = trimmed.indexOf("=");
    if (equals < 0) continue;
    const key = trimmed.slice(0, equals).trim();
    let value = trimmed.slice(equals + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (key && !(key in process.env)) process.env[key] = value;
  }
}

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const ttlMinutes = Number(source.ROOM_TTL_MINUTES ?? 120);
  return {
    port: parsePort(source.PORT, 4000),
    host: source.HOST?.trim() || "0.0.0.0",
    corsOrigins: parseOrigins(source.CORS_ORIGIN),
    publicWebUrl: (
      source.PUBLIC_WEB_URL?.trim() ||
      (source.NODE_ENV === "production"
        ? "https://tessera-platform.netlify.app"
        : "http://localhost:5173")
    ).replace(/\/$/, ""),
    brandName: source.BRAND_NAME?.trim() || "Tessera",
    brandTagline: source.BRAND_TAGLINE?.trim() || "Every screen. One game.",
    roomTtlMs:
      Number.isFinite(ttlMinutes) && ttlMinutes > 0
        ? ttlMinutes * 60 * 1000
        : ROOM_TTL_MS,
    databasePath: resolve(
      source.DATABASE_PATH?.trim() || "data/tessera.db",
    ),
    tursoUrl: source.TURSO_DATABASE_URL?.trim() || null,
    tursoAuthToken: source.TURSO_AUTH_TOKEN?.trim() || null,
    resendApiKey: source.RESEND_API_KEY?.trim() || null,
    emailFrom: source.EMAIL_FROM?.trim() || "Tessera <support.sbei@gmail.com>",
    smtpHost: source.SMTP_HOST?.trim() || null,
    smtpPort: parsePort(source.SMTP_PORT, 587),
    smtpUser: source.SMTP_USER?.trim() || null,
    smtpPass: source.SMTP_PASS?.trim() || null,
    supportEmail: source.SUPPORT_EMAIL?.trim() || "support.sbei@gmail.com",
    errorWebhookUrl: source.ERROR_WEBHOOK_URL?.trim() || null,
    resultRetentionDays:
      Number.isFinite(Number(source.RESULT_RETENTION_DAYS)) &&
      Number(source.RESULT_RETENTION_DAYS) > 0
        ? Math.floor(Number(source.RESULT_RETENTION_DAYS))
        : 365,
    adminToken: source.ADMIN_TOKEN?.trim() || null,
    version: "0.5.0",
  };
}
