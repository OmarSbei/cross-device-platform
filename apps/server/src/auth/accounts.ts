import { createHash, randomBytes, randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import type { DatabaseSync as DatabaseSyncType } from "node:sqlite";
const sqliteSpecifier = ["node", "sqlite"].join(":");
const { DatabaseSync } = await import(sqliteSpecifier);
type DatabaseSync = DatabaseSyncType;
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

/**
 * Durable accounts, password hashes, sessions, email tokens and game results.
 *
 * SQLite keeps the MVP deployable as a single process while giving the same
 * guarantees Postgres would: transactions, constraints and data that survives
 * a restart. Schema changes run through `PRAGMA user_version`, so an existing
 * database keeps its accounts when the code updates.
 */
export class AccountStore {
  private readonly db: DatabaseSync;

  constructor(databasePath: string) {
    if (databasePath !== ":memory:") {
      mkdirSync(dirname(databasePath), { recursive: true });
    }
    this.db = new DatabaseSync(databasePath);
    this.db.exec("PRAGMA foreign_keys = ON;");
    if (databasePath !== ":memory:") {
      this.db.exec("PRAGMA journal_mode = WAL;");
    }
    this.migrate();
    this.purgeExpired();
  }

  private migrate(): void {
    const version = (
      this.db.prepare("PRAGMA user_version").get() as { user_version: number }
    ).user_version;

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        email TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        avatar TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        terms_version TEXT NOT NULL,
        terms_accepted_at INTEGER NOT NULL,
        email_verified_at INTEGER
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

    // Databases created before email verification lack the column.
    if (version < 3) {
      const columns = this.db
        .prepare("PRAGMA table_info(users)")
        .all() as Array<{ name: string }>;
      if (!columns.some((column) => column.name === "email_verified_at")) {
        this.db.exec("ALTER TABLE users ADD COLUMN email_verified_at INTEGER");
      }
      this.db.exec("PRAGMA user_version = 3;");
    }
    if (version < 4) {
      const columns = this.db
        .prepare("PRAGMA table_info(users)")
        .all() as Array<{ name: string }>;
      if (!columns.some((column) => column.name === "last_sign_in_at")) {
        this.db.exec("ALTER TABLE users ADD COLUMN last_sign_in_at INTEGER");
      }
      if (!columns.some((column) => column.name === "sign_in_count")) {
        this.db.exec("ALTER TABLE users ADD COLUMN sign_in_count INTEGER NOT NULL DEFAULT 0");
      }
      if (!columns.some((column) => column.name === "avatar")) {
        // avatar already exists in v1; guard only for safety
      }
      this.db.exec("PRAGMA user_version = 4;");
    }
    if (version < 5) {
      // Create social tables on databases that predate them.
      this.db.exec(`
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
      this.db.exec("PRAGMA user_version = 5;");
    }
  }

  /* ------------------------------------------------------------------ */
  /* Social: friends, messages, notifications, newsletter                 */
  /* ------------------------------------------------------------------ */

  listUsersForSearch(query: string, excludeUserId: string, limit = 20): Array<{
    id: string;
    name: string;
    email: string;
    avatar: string;
  }> {
    const like = `%${query.trim().toLowerCase()}%`;
    const rows = this.db
      .prepare(
        `SELECT id, name, email, avatar FROM users
         WHERE id != ? AND (LOWER(name) LIKE ? OR LOWER(email) LIKE ?)
         ORDER BY name ASC LIMIT ?`,
      )
      .all(excludeUserId, like, like, limit) as Array<{
        id: string;
        name: string;
        email: string;
        avatar: string;
      }>;
    return rows;
  }

  getFriendshipStatus(
    userId: string,
    friendId: string,
  ): "none" | "pending_out" | "pending_in" | "accepted" | "blocked" {
    const row = this.db
      .prepare(
        "SELECT user_id, friend_id, status FROM friendships WHERE (user_id = ? AND friend_id = ?) OR (user_id = ? AND friend_id = ?)",
      )
      .get(userId, friendId, friendId, userId) as
      | { user_id: string; friend_id: string; status: string }
      | undefined;
    if (!row) return "none";
    if (row.status === "accepted") return "accepted";
    if (row.status === "blocked") return "blocked";
    return row.user_id === userId ? "pending_out" : "pending_in";
  }

  requestFriend(
    userId: string,
    friendId: string,
    now = Date.now(),
  ): { ok: boolean; status: string; reason?: string } {
    if (userId === friendId) return { ok: false, status: "none", reason: "self" };
    if (!this.hasAccount(friendId)) return { ok: false, status: "none", reason: "not_found" };
    const status = this.getFriendshipStatus(userId, friendId);
    if (status === "accepted") return { ok: true, status: "accepted" };
    if (status === "pending_out") return { ok: true, status: "pending_out" };
    if (status === "pending_in") {
      this.acceptFriend(userId, friendId, now);
      return { ok: true, status: "accepted" };
    }
    if (status === "blocked") return { ok: false, status: "blocked", reason: "blocked" };
    this.db
      .prepare(
        "INSERT INTO friendships (user_id, friend_id, status, created_at, updated_at) VALUES (?, ?, 'pending', ?, ?)",
      )
      .run(userId, friendId, now, now);
    const requester = this.getIdentityById(userId);
    this.createNotification(
      friendId,
      "friend_request",
      "New friend request",
      `${requester?.name ?? "Someone"} wants to be your friend.`,
      { fromUserId: userId },
      now,
    );
    return { ok: true, status: "pending_out" };
  }

  acceptFriend(userId: string, friendId: string, now = Date.now()): boolean {
    const row = this.db
      .prepare(
        "SELECT id FROM friendships WHERE user_id = ? AND friend_id = ? AND status = 'pending'",
      )
      .get(friendId, userId) as { id: number } | undefined;
    if (!row) return false;
    this.db
      .prepare(
        "UPDATE friendships SET status = 'accepted', updated_at = ? WHERE id = ?",
      )
      .run(now, row.id);
    const accepter = this.getIdentityById(userId);
    this.createNotification(
      friendId,
      "friend_accepted",
      "Friend request accepted",
      `${accepter?.name ?? "Someone"} accepted your friend request.`,
      { fromUserId: userId },
      now,
    );
    return true;
  }

  removeFriend(userId: string, friendId: string): boolean {
    const result = this.db
      .prepare(
        "DELETE FROM friendships WHERE (user_id = ? AND friend_id = ?) OR (user_id = ? AND friend_id = ?)",
      )
      .run(userId, friendId, friendId, userId);
    return Number(result.changes) > 0;
  }

  listFriends(userId: string): Array<{
    id: string;
    name: string;
    email: string;
    avatar: string;
    since: number;
  }> {
    const rows = this.db
      .prepare(
        `SELECT f.updated_at AS since,
                u.id, u.name, u.email, u.avatar
         FROM friendships f
         JOIN users u ON u.id = CASE WHEN f.user_id = ? THEN f.friend_id ELSE f.user_id END
         WHERE f.status = 'accepted' AND (f.user_id = ? OR f.friend_id = ?)
         ORDER BY u.name ASC`,
      )
      .all(userId, userId, userId) as Array<{
        since: number;
        id: string;
        name: string;
        email: string;
        avatar: string;
      }>;
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      email: row.email,
      avatar: row.avatar,
      since: row.since,
    }));
  }

  listPendingRequests(userId: string): {
    incoming: Array<{ id: number; from: { id: string; name: string; email: string; avatar: string }; createdAt: number }>;
    outgoing: Array<{ id: number; to: { id: string; name: string; email: string; avatar: string }; createdAt: number }>;
  } {
    const incomingRows = this.db
      .prepare(
        `SELECT f.id, f.created_at, u.id AS uid, u.name, u.email, u.avatar
         FROM friendships f JOIN users u ON u.id = f.user_id
         WHERE f.friend_id = ? AND f.status = 'pending' ORDER BY f.created_at DESC`,
      )
      .all(userId) as Array<{
        id: number;
        created_at: number;
        uid: string;
        name: string;
        email: string;
        avatar: string;
      }>;
    const outgoingRows = this.db
      .prepare(
        `SELECT f.id, f.created_at, u.id AS uid, u.name, u.email, u.avatar
         FROM friendships f JOIN users u ON u.id = f.friend_id
         WHERE f.user_id = ? AND f.status = 'pending' ORDER BY f.created_at DESC`,
      )
      .all(userId) as Array<{
        id: number;
        created_at: number;
        uid: string;
        name: string;
        email: string;
        avatar: string;
      }>;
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

  sendMessage(
    senderId: string,
    recipientId: string,
    body: string,
    now = Date.now(),
  ): { id: number; createdAt: number } {
    const result = this.db
      .prepare(
        "INSERT INTO friend_messages (sender_id, recipient_id, body, created_at) VALUES (?, ?, ?, ?)",
      )
      .run(senderId, recipientId, body.trim(), now);
    const sender = this.getIdentityById(senderId);
    this.createNotification(
      recipientId,
      "message",
      "New message",
      `${sender?.name ?? "Someone"}: ${body.trim().slice(0, 80)}`,
      { fromUserId: senderId },
      now,
    );
    return { id: Number(result.lastInsertRowid), createdAt: now };
  }

  listMessages(
    userId: string,
    friendId: string,
    limit = 100,
  ): Array<{
    id: number;
    senderId: string;
    recipientId: string;
    body: string;
    createdAt: number;
    readAt: number | null;
  }> {
    const rows = this.db
      .prepare(
        `SELECT id, sender_id, recipient_id, body, created_at, read_at
         FROM friend_messages
         WHERE (sender_id = ? AND recipient_id = ?) OR (sender_id = ? AND recipient_id = ?)
         ORDER BY created_at ASC LIMIT ?`,
      )
      .all(userId, friendId, friendId, userId, limit) as Array<{
        id: number;
        sender_id: string;
        recipient_id: string;
        body: string;
        created_at: number;
        read_at: number | null;
      }>;
    // mark as read
    this.db
      .prepare(
        "UPDATE friend_messages SET read_at = COALESCE(read_at, ?) WHERE recipient_id = ? AND sender_id = ? AND read_at IS NULL",
      )
      .run(Date.now(), userId, friendId);
    return rows.map((row) => ({
      id: row.id,
      senderId: row.sender_id,
      recipientId: row.recipient_id,
      body: row.body,
      createdAt: row.created_at,
      readAt: row.read_at,
    }));
  }

  sendPlayInvite(
    senderId: string,
    friendId: string,
    now = Date.now(),
  ): { ok: boolean; reason?: string } {
    if (this.getFriendshipStatus(senderId, friendId) !== "accepted") {
      return { ok: false, reason: "not_friends" };
    }
    const sender = this.getIdentityById(senderId);
    this.createNotification(
      friendId,
      "play_invite",
      "Play invite",
      `${sender?.name ?? "A friend"} invited you to play Tessera.`,
      { fromUserId: senderId, link: "/join" },
      now,
    );
    return { ok: true };
  }

  createNotification(
    userId: string,
    type: string,
    title: string,
    body: string | null,
    data: Record<string, unknown> | null = null,
    now = Date.now(),
  ): number {
    const result = this.db
      .prepare(
        "INSERT INTO notifications (user_id, type, title, body, data, created_at) VALUES (?, ?, ?, ?, ?, ?)",
      )
      .run(
        userId,
        type,
        title,
        body,
        data ? JSON.stringify(data) : null,
        now,
      );
    return Number(result.lastInsertRowid);
  }

  listNotifications(
    userId: string,
    limit = 50,
  ): Array<{
    id: number;
    type: string;
    title: string;
    body: string | null;
    data: Record<string, unknown> | null;
    createdAt: number;
    readAt: number | null;
  }> {
    const rows = this.db
      .prepare(
        "SELECT id, type, title, body, data, created_at, read_at FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT ?",
      )
      .all(userId, limit) as Array<{
        id: number;
        type: string;
        title: string;
        body: string | null;
        data: string | null;
        created_at: number;
        read_at: number | null;
      }>;
    return rows.map((row) => ({
      id: row.id,
      type: row.type,
      title: row.title,
      body: row.body,
      data: row.data ? (JSON.parse(row.data) as Record<string, unknown>) : null,
      createdAt: row.created_at,
      readAt: row.read_at,
    }));
  }

  markNotificationRead(userId: string, notificationId: number, now = Date.now()): boolean {
    const result = this.db
      .prepare(
        "UPDATE notifications SET read_at = ? WHERE id = ? AND user_id = ? AND read_at IS NULL",
      )
      .run(now, notificationId, userId);
    return Number(result.changes) > 0;
  }

  markAllNotificationsRead(userId: string, now = Date.now()): number {
    const result = this.db
      .prepare(
        "UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL",
      )
      .run(now, userId);
    return Number(result.changes);
  }

  unreadNotificationCount(userId: string): number {
    const row = this.db
      .prepare("SELECT COUNT(*) AS count FROM notifications WHERE user_id = ? AND read_at IS NULL")
      .get(userId) as { count: number };
    return row.count ?? 0;
  }

  subscribeNewsletter(email: string, now = Date.now()): boolean {
    const result = this.db
      .prepare(
        "INSERT OR IGNORE INTO newsletter_subscribers (email, created_at) VALUES (?, ?)",
      )
      .run(email.trim().toLowerCase(), now);
    return Number(result.changes) > 0;
  }

  close(): void {
    this.db.close();
  }

  countAccounts(): number {
    const row = this.db.prepare("SELECT COUNT(*) AS count FROM users").get() as
      | { count: number }
      | undefined;
    return row?.count ?? 0;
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
    const existing = this.db
      .prepare("SELECT id FROM users WHERE email = ?")
      .get(email);
    if (existing) {
      throw new AccountError("EMAIL_IN_USE", "An account already uses this email");
    }

    const id = `u_${randomUUID().replace(/-/g, "").slice(0, 16)}`;
    const passwordHash = await hashPassword(input.password);
    this.db
      .prepare(
        `INSERT INTO users (id, email, name, avatar, password_hash, created_at, terms_version, terms_accepted_at, email_verified_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
      )
      .run(
        id,
        email,
        input.name.trim(),
        avatarFor(id),
        passwordHash,
        now,
        input.termsVersion ?? TERMS_VERSION,
        now,
      );

    const identity = this.getIdentityById(id);
    if (!identity) throw new Error("Account insert failed");
    const session = this.createSession(id, now);
    return { identity, ...session };
  }

  async signIn(input: {
    email: string;
    password: string;
    now?: number;
  }): Promise<{ identity: AccountIdentity; token: string; expiresAt: number }> {
    const now = input.now ?? Date.now();
    const email = input.email.trim().toLowerCase();
    const lock = this.db
      .prepare("SELECT count, locked_until FROM auth_failures WHERE email = ?")
      .get(email) as FailureRow | undefined;
    if (lock?.locked_until && lock.locked_until > now) {
      throw new AccountError(
        "ACCOUNT_LOCKED",
        "Too many attempts. Wait a few minutes and try again.",
      );
    }

    const row = this.db
      .prepare("SELECT * FROM users WHERE email = ?")
      .get(email) as UserRow | undefined;
    // Always run a hash comparison to avoid leaking which emails exist.
    const stored = row?.password_hash;
    const ok = stored
      ? await verifyPassword(input.password, stored)
      : await verifyPassword(input.password, "scrypt$16384$8$1$00$00");
    if (!row || !ok) {
      this.recordFailure(email, now);
      throw new AccountError(
        "INVALID_CREDENTIALS",
        "Email or password is incorrect",
      );
    }
    this.db.prepare("DELETE FROM auth_failures WHERE email = ?").run(email);
    this.db
      .prepare(
        "UPDATE users SET last_sign_in_at = ?, sign_in_count = sign_in_count + 1 WHERE id = ?",
      )
      .run(now, row.id);
    const identity = this.rowToIdentity(row);
    const session = this.createSession(row.id, now);
    return { identity, ...session };
  }

  private recordFailure(email: string, now: number): void {
    const current = this.db
      .prepare("SELECT count, locked_until FROM auth_failures WHERE email = ?")
      .get(email) as FailureRow | undefined;
    const count = (current?.count ?? 0) + 1;
    const lockedUntil = count >= MAX_FAILED_ATTEMPTS ? now + LOCK_MS : null;
    this.db
      .prepare(
        `INSERT INTO auth_failures (email, count, locked_until) VALUES (?, ?, ?)
         ON CONFLICT(email) DO UPDATE SET count = excluded.count, locked_until = excluded.locked_until`,
      )
      .run(email, lockedUntil ? 0 : count, lockedUntil);
  }

  private createSession(
    userId: string,
    now: number,
  ): { token: string; expiresAt: number } {
    const token = randomBytes(32).toString("base64url");
    const expiresAt = now + SESSION_TTL_MS;
    this.db
      .prepare(
        "INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
      )
      .run(hashToken(token), userId, now, expiresAt);
    this.db.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(now);
    return { token, expiresAt };
  }

  getIdentityByToken(token: string | null | undefined): AccountIdentity | null {
    if (!token) return null;
    const session = this.db
      .prepare("SELECT user_id, expires_at FROM sessions WHERE token_hash = ?")
      .get(hashToken(token)) as SessionRow | undefined;
    if (!session) return null;
    if (session.expires_at <= Date.now()) {
      this.db
        .prepare("DELETE FROM sessions WHERE token_hash = ?")
        .run(hashToken(token));
      return null;
    }
    return this.getIdentityById(session.user_id);
  }

  getIdentityById(userId: string): AccountIdentity | null {
    const row = this.db
      .prepare("SELECT * FROM users WHERE id = ?")
      .get(userId) as UserRow | undefined;
    return row ? this.rowToIdentity(row) : null;
  }

  getUserByEmail(email: string): { id: string; name: string; email: string } | null {
    const row = this.db
      .prepare("SELECT id, name, email FROM users WHERE email = ?")
      .get(email.trim().toLowerCase()) as
      | { id: string; name: string; email: string }
      | undefined;
    return row ?? null;
  }

  hasAccount(userId: string): boolean {
    return Boolean(this.db.prepare("SELECT 1 FROM users WHERE id = ?").get(userId));
  }

  getProfileByToken(token: string): AccountProfile | null {
    const identity = this.getIdentityByToken(token);
    return identity ? this.getProfile(identity.id) : null;
  }

  getProfile(userId: string): AccountProfile | null {
    const row = this.db
      .prepare("SELECT * FROM users WHERE id = ?")
      .get(userId) as UserRow | undefined;
    if (!row) return null;
    const statsRow = this.db
      .prepare(
        "SELECT COUNT(*) AS games, MAX(score) AS best, SUM(score) AS total FROM results WHERE user_id = ?",
      )
      .get(userId) as unknown as StatsRow;
    const recent = this.db
      .prepare(
        "SELECT game_id, score, played_at FROM results WHERE user_id = ? ORDER BY played_at DESC LIMIT 10",
      )
      .all(userId) as unknown as ResultRow[];
    const stats: AccountStats = {
      gamesPlayed: statsRow.games ?? 0,
      bestScore: statsRow.best ?? 0,
      totalPoints: statsRow.total ?? 0,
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

  updateName(userId: string, name: string): AccountProfile | null {
    this.db
      .prepare("UPDATE users SET name = ? WHERE id = ?")
      .run(name.trim(), userId);
    return this.getProfile(userId);
  }

  updateAvatar(userId: string, avatar: string): AccountProfile | null {
    this.db
      .prepare("UPDATE users SET avatar = ? WHERE id = ?")
      .run(avatar, userId);
    return this.getProfile(userId);
  }

  listAccounts(): Array<{
    id: string;
    name: string;
    email: string;
    avatar: string;
    createdAt: number;
    emailVerified: boolean;
    lastSignInAt: number | null;
    signInCount: number;
    gamesPlayed: number;
  }> {
    const rows = this.db
      .prepare(
        `SELECT u.id, u.name, u.email, u.avatar, u.created_at, u.email_verified_at,
                u.last_sign_in_at, u.sign_in_count,
                (SELECT COUNT(*) FROM results r WHERE r.user_id = u.id) AS games_played
         FROM users u ORDER BY u.created_at DESC`,
      )
      .all() as Array<{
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

  signOut(token: string): void {
    this.db
      .prepare("DELETE FROM sessions WHERE token_hash = ?")
      .run(hashToken(token));
  }

  revokeAllSessions(userId: string): number {
    const result = this.db
      .prepare("DELETE FROM sessions WHERE user_id = ?")
      .run(userId);
    return Number(result.changes);
  }

  revokeOtherSessions(userId: string, keepToken: string): void {
    this.db
      .prepare("DELETE FROM sessions WHERE user_id = ? AND token_hash != ?")
      .run(userId, hashToken(keepToken));
  }

  /* ------------------------------------------------------------------ */
  /* Email verification and password reset                               */
  /* ------------------------------------------------------------------ */

  createEmailToken(
    userId: string,
    kind: EmailTokenKind,
    now = Date.now(),
  ): string {
    const token = newEmailToken();
    const ttl = kind === "verify" ? VERIFY_TTL_MS : RESET_TTL_MS;
    this.db
      .prepare("DELETE FROM email_tokens WHERE user_id = ? AND kind = ? AND used_at IS NULL")
      .run(userId, kind);
    this.db
      .prepare(
        "INSERT INTO email_tokens (token_hash, user_id, kind, created_at, expires_at) VALUES (?, ?, ?, ?, ?)",
      )
      .run(hashToken(token), userId, kind, now, now + ttl);
    return token;
  }

  private readEmailToken(
    token: string,
    kind: EmailTokenKind,
    now: number,
  ): TokenRow {
    const row = this.db
      .prepare("SELECT * FROM email_tokens WHERE token_hash = ? AND kind = ?")
      .get(hashToken(token), kind) as TokenRow | undefined;
    if (!row || row.used_at !== null) {
      throw new AccountError("TOKEN_INVALID", "This link is not valid. Request a new one.");
    }
    if (row.expires_at <= now) {
      throw new AccountError("TOKEN_EXPIRED", "This link has expired. Request a new one.");
    }
    return row;
  }

  isEmailVerified(userId: string): boolean {
    const row = this.db
      .prepare("SELECT email_verified_at FROM users WHERE id = ?")
      .get(userId) as { email_verified_at: number | null } | undefined;
    return Boolean(row?.email_verified_at);
  }

  verifyEmail(token: string, now = Date.now()): AccountProfile {
    const row = this.readEmailToken(token, "verify", now);
    this.db
      .prepare("UPDATE users SET email_verified_at = COALESCE(email_verified_at, ?) WHERE id = ?")
      .run(now, row.user_id);
    this.db
      .prepare("UPDATE email_tokens SET used_at = ? WHERE token_hash = ?")
      .run(now, hashToken(token));
    const profile = this.getProfile(row.user_id);
    if (!profile) throw new AccountError("ACCOUNT_NOT_FOUND", "Account not found");
    return profile;
  }

  /** Returns a reset token for an existing email, or null for unknown ones. */
  createPasswordReset(
    email: string,
    now = Date.now(),
  ): { userId: string; name: string; email: string; token: string } | null {
    const user = this.getUserByEmail(email);
    if (!user) return null;
    const token = this.createEmailToken(user.id, "reset", now);
    return { userId: user.id, name: user.name, email: user.email, token };
  }

  async resetPassword(
    token: string,
    password: string,
    now = Date.now(),
  ): Promise<{ userId: string; token: string; expiresAt: number }> {
    const row = this.readEmailToken(token, "reset", now);
    const hash = await hashPassword(password);
    this.db
      .prepare("UPDATE users SET password_hash = ? WHERE id = ?")
      .run(hash, row.user_id);
    this.db
      .prepare("UPDATE email_tokens SET used_at = ? WHERE token_hash = ?")
      .run(now, hashToken(token));
    this.revokeAllSessions(row.user_id);
    return { userId: row.user_id, ...this.createSession(row.user_id, now) };
  }

  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<boolean> {
    const row = this.db
      .prepare("SELECT password_hash FROM users WHERE id = ?")
      .get(userId) as { password_hash: string } | undefined;
    if (!row) return false;
    if (!(await verifyPassword(currentPassword, row.password_hash))) return false;
    const hash = await hashPassword(newPassword);
    this.db
      .prepare("UPDATE users SET password_hash = ? WHERE id = ?")
      .run(hash, userId);
    return true;
  }

  async deleteAccount(
    userId: string,
    password: string,
  ): Promise<{ deleted: boolean; reason?: "INVALID_CREDENTIALS" | "ACCOUNT_NOT_FOUND" }> {
    const row = this.db
      .prepare("SELECT * FROM users WHERE id = ?")
      .get(userId) as UserRow | undefined;
    if (!row) return { deleted: false, reason: "ACCOUNT_NOT_FOUND" };
    const ok = await verifyPassword(password, row.password_hash);
    if (!ok) return { deleted: false, reason: "INVALID_CREDENTIALS" };
    // Foreign keys cascade sessions, results and email tokens.
    this.db.prepare("DELETE FROM users WHERE id = ?").run(userId);
    return { deleted: true };
  }

  recordResult(userId: string, gameId: string, score: number, now = Date.now()): void {
    if (!this.hasAccount(userId)) return;
    this.db
      .prepare(
        "INSERT INTO results (user_id, game_id, score, played_at) VALUES (?, ?, ?, ?)",
      )
      .run(userId, gameId, Math.max(0, Math.round(score)), now);
  }

  exportData(userId: string): AccountExport | null {
    const profile = this.getProfile(userId);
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

  purgeExpired(
    now = Date.now(),
    resultRetentionDays = RESULT_RETENTION_DAYS,
  ): { sessions: number; tokens: number; results: number } {
    const sessions = Number(
      this.db.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(now).changes,
    );
    const tokens = Number(
      this.db
        .prepare("DELETE FROM email_tokens WHERE expires_at <= ?")
        .run(now).changes,
    );
    const results = Number(
      this.db
        .prepare("DELETE FROM results WHERE played_at <= ?")
        .run(now - resultRetentionDays * 24 * 60 * 60 * 1000).changes,
    );
    return { sessions, tokens, results };
  }

  recordMetric(name: string, now = Date.now()): void {
    const day = new Date(now).toISOString().slice(0, 10);
    this.db
      .prepare(
        `INSERT INTO metrics (name, day, count) VALUES (?, ?, 1)
         ON CONFLICT(name, day) DO UPDATE SET count = count + 1`,
      )
      .run(name, day);
  }

  metricsSummary(days = 30, now = Date.now()): {
    days: number;
    totals: Record<string, number>;
    series: Array<{ day: string; name: string; count: number }>;
  } {
    const since = new Date(now - days * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    const totals = this.db
      .prepare("SELECT name, SUM(count) AS count FROM metrics WHERE day >= ? GROUP BY name")
      .all(since) as Array<{ name: string; count: number }>;
    const series = this.db
      .prepare("SELECT day, name, count FROM metrics WHERE day >= ? ORDER BY day ASC")
      .all(since) as Array<{ day: string; name: string; count: number }>;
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
