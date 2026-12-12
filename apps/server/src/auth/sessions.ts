import { avatarFor } from "@tessera/contracts";
import { newPlayerId, newToken } from "../util/ids";

export interface Session {
  playerId: string;
  token: string;
  name: string;
  avatar: string;
  createdAt: number;
  lastSeenAt: number;
}

/**
 * In-memory guest sessions. Guests get a token on their first room action and
 * send it back on reconnects, so a dropped phone keeps its identity and score.
 * Durable accounts replace this later without touching the room system.
 */
export class SessionStore {
  private readonly byToken = new Map<string, Session>();

  create(name: string, now = Date.now()): Session {
    const playerId = newPlayerId();
    const session: Session = {
      playerId,
      token: newToken(),
      name,
      avatar: avatarFor(playerId),
      createdAt: now,
      lastSeenAt: now,
    };
    this.byToken.set(session.token, session);
    return session;
  }

  get(token: string | undefined | null): Session | undefined {
    if (!token) return undefined;
    const session = this.byToken.get(token);
    if (session) session.lastSeenAt = Date.now();
    return session;
  }

  count(): number {
    return this.byToken.size;
  }

  clear(): void {
    this.byToken.clear();
  }
}
