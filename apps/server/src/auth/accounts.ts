import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { Client } from "@libsql/client";
import { createClient } from "@libsql/client";
import {
  TERMS_VERSION,
  avatarFor,
  type AccountExport,
  type AccountGameSummary,
  type AccountProfile,
  type AccountStats,
} from "@tessera/contracts";
import { hashPassword, verifyPassword } from "./passwords";

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const VERIFY_TTL_MS = 24 * 60 * 60 * 1000;
const RESET_TTL_MS = 60 * 60 * 1000;
const MAX_FAILED_ATTEMPTS = 8;
const LOCK_MS = 15 * 60 * 1000;
const RESULT_RETENTION_DAYS = 365;

export type EmailTokenKind = "verify" | "reset";

export class AccountError extends Error {
  constructor(
    readonly code:
      | "EMAIL_IN_USE"
      | "INVALID_CREDENTIALS"
      | "ACCOUNT_NOT_FOUND"
      | "UNAUTHORIZED"
      | "INVALID_PAYLOAD"
      | "ACCOUNT_LOCKED"
      | "TOKEN_INVALID"
      | "TOKEN_EXPIRED",
    message: string,
  ) {
    super(message);
    this.name = "AccountError";
  }
}

export interface AccountIdentity {
  id: string;
  email: string;
  name: string;
  avatar: string;
  createdAt: number;
}

interface UserRow {
  id: string;
  email: string;
  name: string;
  avatar: string;
  password_hash: string;
  created_at: number;
  terms_version: string;
  terms_accepted_at: number;
  email_verified_at: number | null;
  last_sign_in_at: number | null;
  sign_in_count: number;
}

interface SessionRow {
  user_id: string;
  expires_at: number;
}

interface ResultRow {
  game_id: string;
  score: number;
  played_at: number;
}

interface StatsRow {
  games: number;
  best: number | null;
  total: number | null;
}

interface TokenRow {
  user_id: string;
  kind: EmailTokenKind;
  expires_at: number;
  used_at: number | null;
}

interface FailureRow {
  count: number;
  locked_until: number | null;
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function newEmailToken(): string {
  return randomBytes(32).toString("base64url");
}

export interface AccountStoreOptions {
  url: string;
  authToken?: string | null;
}

export class AccountStore {
  private readonly db: Client;

  private constructor(db: Client) {
    this.db = db;
  }

  static async create(options: AccountStoreOptions): Promise<AccountStore> {
    // libsql does not create parent directories for file: URLs, so make sure
    // the directory exists before opening a local database.
    if (options.url.startsWith("file:")) {
      const filePath = options.url.slice("file:".length);
      if (filePath && filePath !== ":memory:") {
        const { dirname } = await import("node:path");
        const { mkdirSync } = await import("node:fs");
        mkdirSync(dirname(filePath), { recursive: true });
      }
    }
    const db = createClient({
      url: options.url,
      authToken: options.authToken ?? undefined,
    });
    const store = new AccountStore(db);
    await store.migrate();
    await store.purgeExpired();
    return store;
  }

  private async run(sql: string, args: any[] = []): Promise<{
    rows: any[];
    rowsAffected: number;
    lastInsertRowid: number;
  }> {
    const result = await this.db.execute({ sql, args });
    return {
      rows: (result.rows ?? []) as any[],
      rowsAffected: result.rowsAffected ?? 0,
      lastInsertRowid: Number(result.lastInsertRowid ?? 0),
    };
  }

  private async migrate(): Promise<void> {
    const versionResult = await this.db.execute("PRAGMA user_version");
    const version = Number(versionResult.rows?.[0]?.user_version ?? 0);

    await this.db.executeMultiple(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        email TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        avatar TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        terms_version TEXT NOT NULL,
        terms_accepted_at INTEGER NOT NULL,
        email_verified_at INTEGER,
        last_sign_in_at INTEGER,
        sign_in_count INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS sessions (
        token_hash TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        created_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
      CREATE TABLE IF NOT EXISTS results (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        game_id TEXT NOT NULL,
        score INTEGER NOT NULL,
        played_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_results_user ON results(user_id, played_at DESC);
      CREATE TABLE IF NOT EXISTS email_tokens (
        token_hash TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        kind TEXT NOT NULL CHECK (kind IN ('verify', 'reset')),
        created_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL,
        used_at INTEGER
      );
      CREATE INDEX IF NOT EXISTS idx_email_tokens_user ON email_tokens(user_id, kind);
      CREATE TABLE IF NOT EXISTS auth_failures (
        email TEXT PRIMARY KEY,
        count INTEGER NOT NULL,
        locked_until INTEGER
      );
      CREATE TABLE IF NOT EXISTS metrics (
        name TEXT NOT NULL,
        day TEXT NOT NULL,
        count INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (name, day)
      );
      CREATE TABLE IF NOT EXISTS friendships (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        friend_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        status TEXT NOT NULL CHECK (status IN ('pending','accepted','blocked')),
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        UNIQUE (user_id, friend_id)
      );
      CREATE INDEX IF NOT EXISTS idx_friendships_user ON friendships(user_id, status);
      CREATE INDEX IF NOT EXISTS idx_friendships_friend ON friendships(friend_id, status);
      CREATE TABLE IF NOT EXISTS friend_messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        recipient_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        body TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        read_at INTEGER
      );
      CREATE INDEX IF NOT EXISTS idx_friend_messages_pair ON friend_messages(sender_id, recipient_id, created_at);
      CREATE TABLE IF NOT EXISTS notifications (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        type TEXT NOT NULL,
        title TEXT NOT NULL,
        body TEXT,
        data TEXT,
        created_at INTEGER NOT NULL,
        read_at INTEGER
      );
      CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, created_at DESC);
      CREATE TABLE IF NOT EXISTS newsletter_subscribers (
        email TEXT PRIMARY KEY,
        created_at INTEGER NOT NULL
      );
    `);

    if (version < 3) {
      const columns = (await this.db.execute("PRAGMA table_info(users)")).rows as unknown as Array<{ name: string }>;
      if (!columns.some((column) => column.name === "email_verified_at")) {
        await this.db.execute("ALTER TABLE users ADD COLUMN email_verified_at INTEGER");
      }
      await this.db.execute("PRAGMA user_version = 3");
    }
    if (version < 4) {
      const columns = (await this.db.execute("PRAGMA table_info(users)")).rows as unknown as Array<{ name: string }>;
      if (!columns.some((column) => column.name === "last_sign_in_at")) {
        await this.db.execute("ALTER TABLE users ADD COLUMN last_sign_in_at INTEGER");
      }
      if (!columns.some((column) => column.name === "sign_in_count")) {
        await this.db.execute("ALTER TABLE users ADD COLUMN sign_in_count INTEGER NOT NULL DEFAULT 0");
      }
      await this.db.execute("PRAGMA user_version = 4");
    }
    if (version < 5) {
      await this.db.executeMultiple(`
        CREATE TABLE IF NOT EXISTS friendships (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          friend_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          status TEXT NOT NULL CHECK (status IN ('pending','accepted','blocked')),
          created_at INTEGER NOT NULL,
          updated_at INTEGER NOT NULL,
          UNIQUE (user_id, friend_id)
        );
        CREATE TABLE IF NOT EXISTS friend_messages (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          recipient_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          body TEXT NOT NULL,
          created_at INTEGER NOT NULL,
          read_at INTEGER
        );
        CREATE TABLE IF NOT EXISTS notifications (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          type TEXT NOT NULL,
          title TEXT NOT NULL,
          body TEXT,
          data TEXT,
          created_at INTEGER NOT NULL,
          read_at INTEGER
        );
        CREATE TABLE IF NOT EXISTS newsletter_subscribers (
          email TEXT PRIMARY KEY,
          created_at INTEGER NOT NULL
        );
      `);
      await this.db.execute("PRAGMA user_version = 5");
    }
  }

  async purgeExpired(
    now = Date.now(),
    resultRetentionDays = RESULT_RETENTION_DAYS,
  ): Promise<{ sessions: number; tokens: number; results: number }> {
    const sessions = Number((await this.run("DELETE FROM sessions WHERE expires_at <= ?", [now])).rowsAffected);
    const tokens = Number(
      (await this.run("DELETE FROM email_tokens WHERE expires_at <= ?", [now])).rowsAffected,
    );
    const results = Number(
      (
        await this.run("DELETE FROM results WHERE played_at <= ?", [now - resultRetentionDays * 24 * 60 * 60 * 1000])
      ).rowsAffected,
    );
    return { sessions, tokens, results };
  }

  /* ------------------------------------------------------------------ */
  /* Social: friends, messages, notifications, newsletter                 */
  /* ------------------------------------------------------------------ */

  async listUsersForSearch(query: string, excludeUserId: string, limit = 20): Promise<Array<{
    id: string;
    name: string;
    email: string;
    avatar: string;
  }>> {
    const like = `%${query.trim().toLowerCase()}%`;
    const r = await this.run(
      `SELECT id, name, email, avatar FROM users
       WHERE id != ? AND (LOWER(name) LIKE ? OR LOWER(email) LIKE ?)
       ORDER BY name ASC LIMIT ?`,
      [excludeUserId, like, like, limit],
    );
    return r.rows as Array<{ id: string; name: string; email: string; avatar: string }>;
  }

  async getFriendshipStatus(
    userId: string,
    friendId: string,
  ): Promise<"none" | "pending_out" | "pending_in" | "accepted" | "blocked"> {
    const r = await this.run(
      "SELECT user_id, friend_id, status FROM friendships WHERE (user_id = ? AND friend_id = ?) OR (user_id = ? AND friend_id = ?)",
      [userId, friendId, friendId, userId],
    );
    const row = r.rows[0] as { user_id: string; friend_id: string; status: string } | undefined;
    if (!row) return "none";
    if (row.status === "accepted") return "accepted";
    if (row.status === "blocked") return "blocked";
    return row.user_id === userId ? "pending_out" : "pending_in";
  }

  async requestFriend(
    userId: string,
    friendId: string,
    now = Date.now(),
  ): Promise<{ ok: boolean; status: string; reason?: string }> {
    if (userId === friendId) return { ok: false, status: "none", reason: "self" };
    if (!(await this.hasAccount(friendId))) return { ok: false, status: "none", reason: "not_found" };
    const status = await this.getFriendshipStatus(userId, friendId);
    if (status === "accepted") return { ok: true, status: "accepted" };
    if (status === "pending_out") return { ok: true, status: "pending_out" };
    if (status === "pending_in") {
      await this.acceptFriend(userId, friendId, now);
      return { ok: true, status: "accepted" };
    }
    if (status === "blocked") return { ok: false, status: "blocked", reason: "blocked" };
    await this.run(
      "INSERT INTO friendships (user_id, friend_id, status, created_at, updated_at) VALUES (?, ?, 'pending', ?, ?)",
      [userId, friendId, now, now],
    );
    const requester = await this.getIdentityById(userId);
    await this.createNotification(
      friendId,
      "friend_request",
      "New friend request",
      `${requester?.name ?? "Someone"} wants to be your friend.`,
      { fromUserId: userId },
      now,
    );
    return { ok: true, status: "pending_out" };
  }

  async acceptFriend(userId: string, friendId: string, now = Date.now()): Promise<boolean> {
    const r = await this.run(
      "SELECT id FROM friendships WHERE user_id = ? AND friend_id = ? AND status = 'pending'",
      [friendId, userId],
    );
    const row = r.rows[0] as { id: number } | undefined;
    if (!row) return false;
    await this.run("UPDATE friendships SET status = 'accepted', updated_at = ? WHERE id = ?", [now, row.id]);
    const accepter = await this.getIdentityById(userId);
    await this.createNotification(
      friendId,
      "friend_accepted",
      "Friend request accepted",
      `${accepter?.name ?? "Someone"} accepted your friend request.`,
      { fromUserId: userId },
      now,
    );
    return true;
  }

  async removeFriend(userId: string, friendId: string): Promise<boolean> {
    const r = await this.run(
      "DELETE FROM friendships WHERE (user_id = ? AND friend_id = ?) OR (user_id = ? AND friend_id = ?)",
      [userId, friendId, friendId, userId],
    );
    return Number(r.rowsAffected) > 0;
  }

  async listFriends(userId: string): Promise<Array<{
    id: string;
    name: string;
    email: string;
    avatar: string;
    since: number;
  }>> {
    const r = await this.run(
      `SELECT f.updated_at AS since,
              u.id, u.name, u.email, u.avatar
       FROM friendships f
       JOIN users u ON u.id = CASE WHEN f.user_id = ? THEN f.friend_id ELSE f.user_id END
       WHERE f.status = 'accepted' AND (f.user_id = ? OR f.friend_id = ?)
       ORDER BY u.name ASC`,
      [userId, userId, userId],
    );
    return (r.rows as Array<{ since: number; id: string; name: string; email: string; avatar: string }>).map((row) => ({
      id: row.id,
      name: row.name,
      email: row.email,
      avatar: row.avatar,
      since: row.since,
    }));
  }

  async listPendingRequests(userId: string): Promise<{
    incoming: Array<{ id: number; from: { id: string; name: string; email: string; avatar: string }; createdAt: number }>;
    outgoing: Array<{ id: number; to: { id: string; name: string; email: string; avatar: string }; createdAt: number }>;
  }> {
    const incomingRows = (await this.run(
      `SELECT f.id, f.created_at, u.id AS uid, u.name, u.email, u.avatar
       FROM friendships f JOIN users u ON u.id = f.user_id
       WHERE f.friend_id = ? AND f.status = 'pending' ORDER BY f.created_at DESC`,
      [userId],
    )).rows as Array<{ id: number; created_at: number; uid: string; name: string; email: string; avatar: string }>;
    const outgoingRows = (await this.run(
      `SELECT f.id, f.created_at, u.id AS uid, u.name, u.email, u.avatar
       FROM friendships f JOIN users u ON u.id = f.friend_id
       WHERE f.user_id = ? AND f.status = 'pending' ORDER BY f.created_at DESC`,
      [userId],
    )).rows as Array<{ id: number; created_at: number; uid: string; name: string; email: string; avatar: string }>;
    return {
      incoming: incomingRows.map((row) => ({
        id: row.id,
        from: { id: row.uid, name: row.name, email: row.email, avatar: row.avatar },
        createdAt: row.created_at,
      })),
      outgoing: outgoingRows.map((row) => ({
        id: row.id,
        to: { id: row.uid, name: row.name, email: row.email, avatar: row.avatar },
        createdAt: row.created_at,
      })),
    };
  }

  async sendMessage(
    senderId: string,
    recipientId: string,
    body: string,
    now = Date.now(),
  ): Promise<{ id: number; createdAt: number }> {
    const result = await this.run(
      "INSERT INTO friend_messages (sender_id, recipient_id, body, created_at) VALUES (?, ?, ?, ?)",
      [senderId, recipientId, body.trim(), now],
    );
    const sender = await this.getIdentityById(senderId);
    await this.createNotification(
      recipientId,
      "message",
      "New message",
      `${sender?.name ?? "Someone"}: ${body.trim().slice(0, 80)}`,
      { fromUserId: senderId },
      now,
    );
    return { id: result.lastInsertRowid, createdAt: now };
  }

  async listMessages(
    userId: string,
    friendId: string,
    limit = 100,
  ): Promise<Array<{
    id: number;
    senderId: string;
    recipientId: string;
    body: string;
    createdAt: number;
    readAt: number | null;
  }>> {
    const r = await this.run(
      `SELECT id, sender_id, recipient_id, body, created_at, read_at
       FROM friend_messages
       WHERE (sender_id = ? AND recipient_id = ?) OR (sender_id = ? AND recipient_id = ?)
       ORDER BY created_at ASC LIMIT ?`,
      [userId, friendId, friendId, userId, limit],
    );
    await this.run(
      "UPDATE friend_messages SET read_at = COALESCE(read_at, ?) WHERE recipient_id = ? AND sender_id = ? AND read_at IS NULL",
      [Date.now(), userId, friendId],
    );
    return (r.rows as Array<{ id: number; sender_id: string; recipient_id: string; body: string; created_at: number; read_at: number | null }>).map((row) => ({
      id: row.id,
      senderId: row.sender_id,
      recipientId: row.recipient_id,
      body: row.body,
      createdAt: row.created_at,
      readAt: row.read_at,
    }));
  }

  async sendPlayInvite(
    senderId: string,
    friendId: string,
    now = Date.now(),
  ): Promise<{ ok: boolean; reason?: string }> {
    if ((await this.getFriendshipStatus(senderId, friendId)) !== "accepted") {
      return { ok: false, reason: "not_friends" };
    }
    const sender = await this.getIdentityById(senderId);
    await this.createNotification(
      friendId,
      "play_invite",
      "Play invite",
      `${sender?.name ?? "A friend"} invited you to play Tessera.`,
      { fromUserId: senderId, link: "/join" },
      now,
    );
    return { ok: true };
  }

  async createNotification(
    userId: string,
    type: string,
    title: string,
    body: string | null,
    data: Record<string, unknown> | null = null,
    now = Date.now(),
  ): Promise<number> {
    const result = await this.run(
      "INSERT INTO notifications (user_id, type, title, body, data, created_at) VALUES (?, ?, ?, ?, ?, ?)",
      [userId, type, title, body, data ? JSON.stringify(data) : null, now],
    );
    return result.lastInsertRowid;
  }

  async listNotifications(
    userId: string,
    limit = 50,
  ): Promise<Array<{
    id: number;
    type: string;
    title: string;
    body: string | null;
    data: Record<string, unknown> | null;
    createdAt: number;
    readAt: number | null;
  }>> {
    const r = await this.run(
      "SELECT id, type, title, body, data, created_at, read_at FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT ?",
      [userId, limit],
    );
    return (r.rows as Array<{ id: number; type: string; title: string; body: string | null; data: string | null; created_at: number; read_at: number | null }>).map((row) => ({
      id: row.id,
      type: row.type,
      title: row.title,
      body: row.body,
      data: row.data ? (JSON.parse(row.data) as Record<string, unknown>) : null,
      createdAt: row.created_at,
      readAt: row.read_at,
    }));
  }

  async markNotificationRead(userId: string, notificationId: number, now = Date.now()): Promise<boolean> {
    const r = await this.run(
      "UPDATE notifications SET read_at = ? WHERE id = ? AND user_id = ? AND read_at IS NULL",
      [now, notificationId, userId],
    );
    return Number(r.rowsAffected) > 0;
  }

  async markAllNotificationsRead(userId: string, now = Date.now()): Promise<number> {
    const r = await this.run("UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL", [now, userId]);
    return Number(r.rowsAffected);
  }

  async unreadNotificationCount(userId: string): Promise<number> {
    const r = await this.run("SELECT COUNT(*) AS count FROM notifications WHERE user_id = ? AND read_at IS NULL", [userId]);
    return Number((r.rows[0] as { count: number })?.count ?? 0);
  }

  async subscribeNewsletter(email: string, now = Date.now()): Promise<boolean> {
    const r = await this.run("INSERT OR IGNORE INTO newsletter_subscribers (email, created_at) VALUES (?, ?)", [email.trim().toLowerCase(), now]);
    return Number(r.rowsAffected) > 0;
  }

  async close(): Promise<void> {
    // libsql client has no close in older versions; best effort
    try {
      (this.db as any).close?.();
    } catch {
      // ignore
    }
  }

  async countAccounts(): Promise<number> {
    const r = await this.run("SELECT COUNT(*) AS count FROM users");
    return Number((r.rows[0] as { count: number })?.count ?? 0);
  }

  async signUp(input: {
    name: string;
    email: string;
    password: string;
    termsVersion?: string;
    now?: number;
  }): Promise<{ identity: AccountIdentity; token: string; expiresAt: number }> {
    const now = input.now ?? Date.now();
    const email = input.email.trim().toLowerCase();
    const existing = await this.run("SELECT id FROM users WHERE email = ?", [email]);
    if (existing.rows.length) {
      throw new AccountError("EMAIL_IN_USE", "An account already uses this email");
    }

    const id = `u_${randomUUID().replace(/-/g, "").slice(0, 16)}`;
    const passwordHash = await hashPassword(input.password);
    await this.run(
      `INSERT INTO users (id, email, name, avatar, password_hash, created_at, terms_version, terms_accepted_at, email_verified_at, last_sign_in_at, sign_in_count)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, 0)`,
      [id, email, input.name.trim(), avatarFor(id), passwordHash, now, input.termsVersion ?? TERMS_VERSION, now],
    );

    const identity = await this.getIdentityById(id);
    if (!identity) throw new Error("Account insert failed");
    const session = await this.createSession(id, now);
    return { identity, ...session };
  }

  async signIn(input: {
    email: string;
    password: string;
    now?: number;
  }): Promise<{ identity: AccountIdentity; token: string; expiresAt: number }> {
    const now = input.now ?? Date.now();
    const email = input.email.trim().toLowerCase();
    const lock = (await this.run("SELECT count, locked_until FROM auth_failures WHERE email = ?", [email])).rows[0] as FailureRow | undefined;
    if (lock?.locked_until && lock.locked_until > now) {
      throw new AccountError("ACCOUNT_LOCKED", "Too many attempts. Wait a few minutes and try again.");
    }

    const row = (await this.run("SELECT * FROM users WHERE email = ?", [email])).rows[0] as UserRow | undefined;
    const stored = row?.password_hash;
    const ok = stored
      ? await verifyPassword(input.password, stored)
      : await verifyPassword(input.password, "scrypt$16384$8$1$00$00");
    if (!row || !ok) {
      await this.recordFailure(email, now);
      throw new AccountError("INVALID_CREDENTIALS", "Email or password is incorrect");
    }
    await this.run("DELETE FROM auth_failures WHERE email = ?", [email]);
    await this.run("UPDATE users SET last_sign_in_at = ?, sign_in_count = sign_in_count + 1 WHERE id = ?", [now, row.id]);
    const identity = this.rowToIdentity(row);
    const session = await this.createSession(row.id, now);
    return { identity, ...session };
  }

  private async recordFailure(email: string, now: number): Promise<void> {
    const current = (await this.run("SELECT count, locked_until FROM auth_failures WHERE email = ?", [email])).rows[0] as FailureRow | undefined;
    const count = (current?.count ?? 0) + 1;
    const lockedUntil = count >= MAX_FAILED_ATTEMPTS ? now + LOCK_MS : null;
    await this.run(
      `INSERT INTO auth_failures (email, count, locked_until) VALUES (?, ?, ?)
       ON CONFLICT(email) DO UPDATE SET count = excluded.count, locked_until = excluded.locked_until`,
      [email, lockedUntil ? 0 : count, lockedUntil],
    );
  }

  private async createSession(userId: string, now: number): Promise<{ token: string; expiresAt: number }> {
    const token = randomBytes(32).toString("base64url");
    const expiresAt = now + SESSION_TTL_MS;
    await this.run("INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)", [
      hashToken(token),
      userId,
      now,
      expiresAt,
    ]);
    await this.run("DELETE FROM sessions WHERE expires_at <= ?", [now]);
    return { token, expiresAt };
  }

  async getIdentityByToken(token: string | null | undefined): Promise<AccountIdentity | null> {
    if (!token) return null;
    const session = (await this.run("SELECT user_id, expires_at FROM sessions WHERE token_hash = ?", [hashToken(token)])).rows[0] as SessionRow | undefined;
    if (!session) return null;
    if (session.expires_at <= Date.now()) {
      await this.run("DELETE FROM sessions WHERE token_hash = ?", [hashToken(token)]);
      return null;
    }
    return await this.getIdentityById(session.user_id);
  }

  async getIdentityById(userId: string): Promise<AccountIdentity | null> {
    const row = (await this.run("SELECT * FROM users WHERE id = ?", [userId])).rows[0] as UserRow | undefined;
    return row ? this.rowToIdentity(row) : null;
  }

  async getUserByEmail(email: string): Promise<{ id: string; name: string; email: string } | null> {
    const row = (await this.run("SELECT id, name, email FROM users WHERE email = ?", [email.trim().toLowerCase()])).rows[0] as
      | { id: string; name: string; email: string }
      | undefined;
    return row ?? null;
  }

  async hasAccount(userId: string): Promise<boolean> {
    const r = await this.run("SELECT 1 FROM users WHERE id = ?", [userId]);
    return r.rows.length > 0;
  }

  async getProfileByToken(token: string): Promise<AccountProfile | null> {
    const identity = await this.getIdentityByToken(token);
    return identity ? await this.getProfile(identity.id) : null;
  }

  async getProfile(userId: string): Promise<AccountProfile | null> {
    const row = (await this.run("SELECT * FROM users WHERE id = ?", [userId])).rows[0] as UserRow | undefined;
    if (!row) return null;
    const statsRow = (await this.run(
      "SELECT COUNT(*) AS games, MAX(score) AS best, SUM(score) AS total FROM results WHERE user_id = ?",
      [userId],
    )).rows[0] as unknown as StatsRow;
    const recent = (await this.run(
      "SELECT game_id, score, played_at FROM results WHERE user_id = ? ORDER BY played_at DESC LIMIT 10",
      [userId],
    )).rows as unknown as ResultRow[];
    const stats: AccountStats = {
      gamesPlayed: statsRow?.games ?? 0,
      bestScore: statsRow?.best ?? 0,
      totalPoints: statsRow?.total ?? 0,
      recentGames: recent.map((entry) => ({
        gameId: entry.game_id,
        score: entry.score,
        playedAt: entry.played_at,
      })),
    };
    return {
      id: row.id,
      email: row.email,
      name: row.name,
      avatar: row.avatar,
      createdAt: row.created_at,
      termsVersion: row.terms_version,
      emailVerified: row.email_verified_at !== null,
      stats,
    };
  }

  async updateName(userId: string, name: string): Promise<AccountProfile | null> {
    await this.run("UPDATE users SET name = ? WHERE id = ?", [name.trim(), userId]);
    return await this.getProfile(userId);
  }

  async updateAvatar(userId: string, avatar: string): Promise<AccountProfile | null> {
    await this.run("UPDATE users SET avatar = ? WHERE id = ?", [avatar, userId]);
    return await this.getProfile(userId);
  }

  async listAccounts(): Promise<Array<{
    id: string;
    name: string;
    email: string;
    avatar: string;
    createdAt: number;
    emailVerified: boolean;
    lastSignInAt: number | null;
    signInCount: number;
    gamesPlayed: number;
  }>> {
    const rows = (await this.run(
      `SELECT u.id, u.name, u.email, u.avatar, u.created_at, u.email_verified_at,
              u.last_sign_in_at, u.sign_in_count,
              (SELECT COUNT(*) FROM results r WHERE r.user_id = u.id) AS games_played
       FROM users u ORDER BY u.created_at DESC`,
    )).rows as Array<{
      id: string;
      name: string;
      email: string;
      avatar: string;
      created_at: number;
      email_verified_at: number | null;
      last_sign_in_at: number | null;
      sign_in_count: number;
      games_played: number;
    }>;
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      email: row.email,
      avatar: row.avatar,
      createdAt: row.created_at,
      emailVerified: row.email_verified_at !== null,
      lastSignInAt: row.last_sign_in_at,
      signInCount: row.sign_in_count ?? 0,
      gamesPlayed: row.games_played ?? 0,
    }));
  }

  async signOut(token: string): Promise<void> {
    await this.run("DELETE FROM sessions WHERE token_hash = ?", [hashToken(token)]);
  }

  async revokeAllSessions(userId: string): Promise<number> {
    const r = await this.run("DELETE FROM sessions WHERE user_id = ?", [userId]);
    return Number(r.rowsAffected);
  }

  async revokeOtherSessions(userId: string, keepToken: string): Promise<void> {
    await this.run("DELETE FROM sessions WHERE user_id = ? AND token_hash != ?", [userId, hashToken(keepToken)]);
  }

  /* ------------------------------------------------------------------ */
  /* Email verification and password reset                               */
  /* ------------------------------------------------------------------ */

  async createEmailToken(userId: string, kind: EmailTokenKind, now = Date.now()): Promise<string> {
    const token = newEmailToken();
    const ttl = kind === "verify" ? VERIFY_TTL_MS : RESET_TTL_MS;
    await this.run("DELETE FROM email_tokens WHERE user_id = ? AND kind = ? AND used_at IS NULL", [userId, kind]);
    await this.run(
      "INSERT INTO email_tokens (token_hash, user_id, kind, created_at, expires_at) VALUES (?, ?, ?, ?, ?)",
      [hashToken(token), userId, kind, now, now + ttl],
    );
    return token;
  }

  private async readEmailToken(token: string, kind: EmailTokenKind, now: number): Promise<TokenRow> {
    const row = (await this.run("SELECT * FROM email_tokens WHERE token_hash = ? AND kind = ?", [hashToken(token), kind])).rows[0] as TokenRow | undefined;
    if (!row || row.used_at !== null) {
      throw new AccountError("TOKEN_INVALID", "This link is not valid. Request a new one.");
    }
    if (row.expires_at <= now) {
      throw new AccountError("TOKEN_EXPIRED", "This link has expired. Request a new one.");
    }
    return row;
  }

  async isEmailVerified(userId: string): Promise<boolean> {
    const row = (await this.run("SELECT email_verified_at FROM users WHERE id = ?", [userId])).rows[0] as { email_verified_at: number | null } | undefined;
    return Boolean(row?.email_verified_at);
  }

  async verifyEmail(token: string, now = Date.now()): Promise<AccountProfile> {
    const row = await this.readEmailToken(token, "verify", now);
    await this.run("UPDATE users SET email_verified_at = COALESCE(email_verified_at, ?) WHERE id = ?", [now, row.user_id]);
    await this.run("UPDATE email_tokens SET used_at = ? WHERE token_hash = ?", [now, hashToken(token)]);
    const profile = await this.getProfile(row.user_id);
    if (!profile) throw new AccountError("ACCOUNT_NOT_FOUND", "Account not found");
    return profile;
  }

  async createPasswordReset(email: string, now = Date.now()): Promise<{ userId: string; name: string; email: string; token: string } | null> {
    const user = await this.getUserByEmail(email);
    if (!user) return null;
    const token = await this.createEmailToken(user.id, "reset", now);
    return { userId: user.id, name: user.name, email: user.email, token };
  }

  async resetPassword(token: string, password: string, now = Date.now()): Promise<{ userId: string; token: string; expiresAt: number }> {
    const row = await this.readEmailToken(token, "reset", now);
    const hash = await hashPassword(password);
    await this.run("UPDATE users SET password_hash = ? WHERE id = ?", [hash, row.user_id]);
    await this.run("UPDATE email_tokens SET used_at = ? WHERE token_hash = ?", [now, hashToken(token)]);
    await this.revokeAllSessions(row.user_id);
    const session = await this.createSession(row.user_id, now);
    return { userId: row.user_id, ...session };
  }

  async changePassword(userId: string, currentPassword: string, newPassword: string): Promise<boolean> {
    const row = (await this.run("SELECT password_hash FROM users WHERE id = ?", [userId])).rows[0] as { password_hash: string } | undefined;
    if (!row) return false;
    if (!(await verifyPassword(currentPassword, row.password_hash))) return false;
    const hash = await hashPassword(newPassword);
    await this.run("UPDATE users SET password_hash = ? WHERE id = ?", [hash, userId]);
    return true;
  }

  async deleteAccount(userId: string, password: string): Promise<{ deleted: boolean; reason?: "INVALID_CREDENTIALS" | "ACCOUNT_NOT_FOUND" }> {
    const row = (await this.run("SELECT * FROM users WHERE id = ?", [userId])).rows[0] as UserRow | undefined;
    if (!row) return { deleted: false, reason: "ACCOUNT_NOT_FOUND" };
    const ok = await verifyPassword(password, row.password_hash);
    if (!ok) return { deleted: false, reason: "INVALID_CREDENTIALS" };
    await this.run("DELETE FROM users WHERE id = ?", [userId]);
    return { deleted: true };
  }

  async recordResult(userId: string, gameId: string, score: number, now = Date.now()): Promise<void> {
    if (!(await this.hasAccount(userId))) return;
    await this.run("INSERT INTO results (user_id, game_id, score, played_at) VALUES (?, ?, ?, ?)", [
      userId,
      gameId,
      Math.max(0, Math.round(score)),
      now,
    ]);
  }

  async exportData(userId: string): Promise<AccountExport | null> {
    const profile = await this.getProfile(userId);
    if (!profile) return null;
    return {
      exportedAt: Date.now(),
      account: profile,
      termsVersion: profile.termsVersion,
      recentGames: profile.stats.recentGames as AccountGameSummary[],
    };
  }

  /* ------------------------------------------------------------------ */
  /* Maintenance and metrics                                             */
  /* ------------------------------------------------------------------ */

  async recordMetric(name: string, now = Date.now()): Promise<void> {
    const day = new Date(now).toISOString().slice(0, 10);
    await this.run(
      `INSERT INTO metrics (name, day, count) VALUES (?, ?, 1)
       ON CONFLICT(name, day) DO UPDATE SET count = count + 1`,
      [name, day],
    );
  }

  async metricsSummary(days = 30, now = Date.now()): Promise<{
    days: number;
    totals: Record<string, number>;
    series: Array<{ day: string; name: string; count: number }>;
  }> {
    const since = new Date(now - days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const totals = (await this.run("SELECT name, SUM(count) AS count FROM metrics WHERE day >= ? GROUP BY name", [since])).rows as Array<{ name: string; count: number }>;
    const series = (await this.run("SELECT day, name, count FROM metrics WHERE day >= ? ORDER BY day ASC", [since])).rows as Array<{ day: string; name: string; count: number }>;
    return {
      days,
      totals: Object.fromEntries(totals.map((row) => [row.name, row.count])),
      series,
    };
  }

  private rowToIdentity(row: UserRow): AccountIdentity {
    return {
      id: row.id,
      email: row.email,
      name: row.name,
      avatar: row.avatar,
      createdAt: row.created_at,
    };
  }
}