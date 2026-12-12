import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { AccountError, type AccountStore } from "../auth/accounts";

function bearer(request: FastifyRequest): string | null {
  const header = request.headers.authorization;
  if (!header) return null;
  const trimmed = header.trim();
  if (!/^Bearer /i.test(trimmed)) return null;
  return trimmed.slice(7).trim();
}

function errorBody(code: string, message: string) {
  return { code, message };
}

export function registerSocialRoutes(
  app: FastifyInstance,
  deps: { accounts: AccountStore },
): void {
  const { accounts } = deps;

  async function requireAccount(
    request: FastifyRequest,
    reply: FastifyReply,
  ): Promise<{ id: string } | null> {
    const token = bearer(request);
    const profile = token ? await accounts.getProfileByToken(token) : null;
    if (!profile) {
      void reply.code(401).send(errorBody("UNAUTHORIZED", "Sign in to continue"));
      return null;
    }
    return { id: profile.id };
  }

  // Search users
  app.get("/api/social/users", async (request, reply) => {
    const account = await requireAccount(request, reply);
    if (!account) return reply;
    const q = (request.query as { q?: string })?.q ?? "";
    if (q.trim().length < 2) {
      return reply.send({ users: [] });
    }
    const users = await accounts.listUsersForSearch(q, account.id);
    return reply.send({ users });
  });

  // Friends list
  app.get("/api/social/friends", async (request, reply) => {
    const account = await requireAccount(request, reply);
    if (!account) return reply;
    const friends = await accounts.listFriends(account.id);
    return reply.send({ friends });
  });

  // Pending requests
  app.get("/api/social/requests", async (request, reply) => {
    const account = await requireAccount(request, reply);
    if (!account) return reply;
    const pending = await accounts.listPendingRequests(account.id);
    return reply.send(pending);
  });

  // Friend status + request
  app.post("/api/social/friends/request", async (request, reply) => {
    const account = await requireAccount(request, reply);
    if (!account) return reply;
    const body = request.body as { friendId?: unknown; email?: unknown };
    let friendId = typeof body?.friendId === "string" ? body.friendId : null;
    if (!friendId && typeof body?.email === "string") {
      const found = await accounts.getUserByEmail(body.email);
      friendId = found?.id ?? null;
    }
    if (!friendId) {
      return reply.code(400).send(errorBody("INVALID_PAYLOAD", "Enter a valid user or email"));
    }
    const result = await accounts.requestFriend(account.id, friendId);
    if (!result.ok) {
      return reply.code(400).send(errorBody("INVALID_PAYLOAD", result.reason ?? "Could not add friend"));
    }
    return reply.send({ status: result.status });
  });

  app.post("/api/social/friends/accept", async (request, reply) => {
    const account = await requireAccount(request, reply);
    if (!account) return reply;
    const body = request.body as { friendId?: unknown };
    const friendId = typeof body?.friendId === "string" ? body.friendId : "";
    if (!friendId) {
      return reply.code(400).send(errorBody("INVALID_PAYLOAD", "Missing friend"));
    }
    const ok = await accounts.acceptFriend(account.id, friendId);
    if (!ok) {
      return reply.code(400).send(errorBody("INVALID_PAYLOAD", "No pending request"));
    }
    return reply.send({ ok: true });
  });

  app.post("/api/social/friends/remove", async (request, reply) => {
    const account = await requireAccount(request, reply);
    if (!account) return reply;
    const body = request.body as { friendId?: unknown };
    const friendId = typeof body?.friendId === "string" ? body.friendId : "";
    if (!friendId) {
      return reply.code(400).send(errorBody("INVALID_PAYLOAD", "Missing friend"));
    }
    await accounts.removeFriend(account.id, friendId);
    return reply.send({ ok: true });
  });

  // Messages
  app.get("/api/social/messages/:friendId", async (request, reply) => {
    const account = await requireAccount(request, reply);
    if (!account) return reply;
    const friendId = (request.params as { friendId: string }).friendId;
    const messages = await accounts.listMessages(account.id, friendId);
    return reply.send({ messages });
  });

  app.post("/api/social/messages", async (request, reply) => {
    const account = await requireAccount(request, reply);
    if (!account) return reply;
    const body = request.body as { friendId?: unknown; body?: unknown };
    const friendId = typeof body?.friendId === "string" ? body.friendId : "";
    const text = typeof body?.body === "string" ? body.body.trim() : "";
    if (!friendId || text.length === 0) {
      return reply.code(400).send(errorBody("INVALID_PAYLOAD", "Enter a message"));
    }
    if (text.length > 500) {
      return reply.code(400).send(errorBody("INVALID_PAYLOAD", "Message is too long"));
    }
    const status = await accounts.getFriendshipStatus(account.id, friendId);
    if (status !== "accepted") {
      return reply.code(403).send(errorBody("INVALID_PAYLOAD", "You can only message friends"));
    }
    const result = await accounts.sendMessage(account.id, friendId, text);
    return reply.code(201).send(result);
  });

  // Play invite
  app.post("/api/social/invite", async (request, reply) => {
    const account = await requireAccount(request, reply);
    if (!account) return reply;
    const body = request.body as { friendId?: unknown };
    const friendId = typeof body?.friendId === "string" ? body.friendId : "";
    if (!friendId) {
      return reply.code(400).send(errorBody("INVALID_PAYLOAD", "Missing friend"));
    }
    const result = await accounts.sendPlayInvite(account.id, friendId);
    if (!result.ok) {
      return reply.code(400).send(errorBody("INVALID_PAYLOAD", result.reason ?? "Could not invite"));
    }
    return reply.send({ ok: true });
  });

  // Notifications
  app.get("/api/social/notifications", async (request, reply) => {
    const account = await requireAccount(request, reply);
    if (!account) return reply;
    return reply.send({
      notifications: await accounts.listNotifications(account.id),
      unread: await accounts.unreadNotificationCount(account.id),
    });
  });

  app.post("/api/social/notifications/read", async (request, reply) => {
    const account = await requireAccount(request, reply);
    if (!account) return reply;
    const body = request.body as { id?: unknown; all?: unknown };
    if (body?.all === true) {
      await accounts.markAllNotificationsRead(account.id);
      return reply.send({ ok: true });
    }
    const id = typeof body?.id === "number" ? body.id : Number(body?.id);
    if (!Number.isFinite(id)) {
      return reply.code(400).send(errorBody("INVALID_PAYLOAD", "Missing notification"));
    }
    await accounts.markNotificationRead(account.id, id);
    return reply.send({ ok: true });
  });

  // Newsletter
  app.post("/api/newsletter/subscribe", async (request, reply) => {
    const body = request.body as { email?: unknown };
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) {
      return reply.code(400).send(errorBody("INVALID_PAYLOAD", "Enter a valid email"));
    }
    await accounts.subscribeNewsletter(email);
    return reply.send({ ok: true, message: "You are subscribed." });
  });
}
