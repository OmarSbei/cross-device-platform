import type { Server, Socket } from "socket.io";
import {
  CLIENT_EVENTS,
  SERVER_EVENTS,
  answerSchema,
  createRoomSchema,
  gameActionSchema,
  joinRoomSchema,
  rematchSchema,
  selectGameSchema,
  setRolesSchema,
  startGameSchema,
  type Response,
} from "@tessera/contracts";
import type { GameRegistry } from "@tessera/game-engine";
import type { AccountStore } from "../auth/accounts";
import type { SessionStore } from "../auth/sessions";
import { AppError, fail, isAppError } from "../errors";
import { Realtime } from "../game/realtime";
import type { Participant, Room, RoomManager } from "../rooms/roomManager";
import { channelFor } from "../rooms/roomManager";
import { moderateName } from "../util/moderation";
import { AttemptLimiter } from "../http/rateLimit";

type AckFn = (response: Response<unknown>) => void;

interface HandlerDeps {
  io: Server;
  rooms: RoomManager;
  sessions: SessionStore;
  accounts: AccountStore;
  registry: GameRegistry;
  realtime: Realtime;
  reconnectGraceMs: number;
}

interface Identity {
  playerId: string;
  name: string;
  avatar: string;
  token: string;
}

const RATE_WINDOW_MS = 10_000;
const RATE_MAX_EVENTS = 40;

function ackOf(raw: unknown): AckFn {
  return typeof raw === "function" ? (raw as AckFn) : () => {};
}

function ok<T>(data: T): Response<T> {
  return { ok: true, data };
}

export function registerSocketHandlers(deps: HandlerDeps): void {
  const { io, rooms, sessions, realtime } = deps;
  const rate = new Map<string, { windowStart: number; count: number }>();
  const removalTimers = new Map<string, NodeJS.Timeout>();
  // Tracks which sockets belong to a signed-in account, for realtime chat.
  const accountSockets = new Map<string, Set<string>>();
  // A room code is six random characters; this also stops a script that tries
  // many codes from one address.
  const joinLimiter = new AttemptLimiter(30, 60_000);

  function checkRate(socket: Socket): void {
    const entry = rate.get(socket.id);
    const now = Date.now();
    if (!entry || now - entry.windowStart > RATE_WINDOW_MS) {
      rate.set(socket.id, { windowStart: now, count: 1 });
      return;
    }
    entry.count += 1;
    if (entry.count > RATE_MAX_EVENTS) {
      throw new AppError("RATE_LIMITED", "Too many actions. Slow down.");
    }
  }

  async function respond(ack: AckFn, handler: () => Response<unknown> | Promise<Response<unknown>>): Promise<void> {
    try {
      ack(await handler());
    } catch (error) {
      if (isAppError(error)) {
        ack(fail(error.code, error.message));
        return;
      }
      console.error("[socket] unexpected error", error);
      ack(fail("INTERNAL", "Something went wrong. Try again."));
    }
  }

  function currentRoom(socket: Socket): { room: Room; participant: Participant } {
    const code = typeof socket.data.roomCode === "string" ? socket.data.roomCode : null;
    const playerId =
      typeof socket.data.playerId === "string" ? socket.data.playerId : null;
    if (!code || !playerId) {
      throw new AppError("NOT_IN_ROOM", "Join a room first");
    }
    const room = rooms.get(code);
    if (!room) {
      socket.data.roomCode = null;
      throw new AppError("ROOM_NOT_FOUND", "This room no longer exists");
    }
    const participant = room.participants.get(playerId);
    if (!participant) {
      socket.data.roomCode = null;
      throw new AppError("NOT_IN_ROOM", "You are no longer in this room");
    }
    return { room, participant };
  }

  /** One guest identity belongs to one room at a time. */
  function leaveOtherRooms(playerId: string, keepCode: string | null): void {
    for (const room of rooms.activeRooms()) {
      if (room.code === keepCode) continue;
      if (!room.participants.has(playerId)) continue;
      rooms.leave(room, playerId);
      const remaining = rooms.get(room.code);
      if (remaining) {
        realtime.broadcast(remaining);
      } else {
        io.to(channelFor(room.code)).emit(SERVER_EVENTS.roomClosed, {
          reason: "empty",
          message: "The host moved to another room.",
        });
      }
    }
  }

  function detachFromRoom(socket: Socket): void {
    const code = typeof socket.data.roomCode === "string" ? socket.data.roomCode : null;
    const playerId =
      typeof socket.data.playerId === "string" ? socket.data.playerId : null;
    if (!code) return;
    socket.leave(channelFor(code));
    const room = rooms.get(code);
    if (!room || !playerId) {
      socket.data.roomCode = null;
      return;
    }
    const participant = room.participants.get(playerId);
    if (participant) {
      rooms.unbindSocket(participant, socket.id);
      if (room.participants.size > 0) realtime.broadcast(room);
    }
    socket.data.roomCode = null;
  }

  function attach(
    socket: Socket,
    room: Room,
    participant: Participant,
    identity: Identity,
  ): void {
    if (socket.data.roomCode && socket.data.roomCode !== room.code) {
      detachFromRoom(socket);
    }

    // Duplicate-session protection: a new socket for the same guest token
    // replaces the older one instead of creating a ghost player.
    for (const oldSocketId of participant.socketIds) {
      if (oldSocketId === socket.id) continue;
      const oldSocket = io.sockets.sockets.get(oldSocketId);
      if (oldSocket) {
        oldSocket.emit(SERVER_EVENTS.sessionReplaced, {
          message: "This player reconnected on another device.",
        });
        oldSocket.data.roomCode = null;
        oldSocket.disconnect(true);
      }
    }
    participant.socketIds.clear();

    socket.data.roomCode = room.code;
    socket.data.playerId = participant.id;
    socket.data.token = identity.token;
    rooms.bindSocket(participant, socket.id);
    void socket.join(channelFor(room.code));

    const timerKey = `${room.code}:${participant.id}`;
    const pending = removalTimers.get(timerKey);
    if (pending) {
      clearTimeout(pending);
      removalTimers.delete(timerKey);
    }
  }

  async function resolveIdentity(socket: Socket, name: string | undefined): Promise<Identity> {
    const accountId =
      typeof socket.data.accountId === "string" ? socket.data.accountId : null;
    if (accountId) {
      const account = await deps.accounts.getIdentityById(accountId);
      if (account) {
        return {
          playerId: account.id,
          name: account.name,
          avatar: account.avatar,
          token:
            typeof socket.data.token === "string" ? socket.data.token : "",
        };
      }
    }
    const existing = sessions.get(
      typeof socket.data.token === "string" ? socket.data.token : undefined,
    );
    if (existing) {
      return {
        playerId: existing.playerId,
        name: existing.name,
        avatar: existing.avatar,
        token: existing.token,
      };
    }
    if (!name || !name.trim()) {
      throw new AppError("INVALID_PAYLOAD", "Enter a name to continue");
    }
    if (!moderateName(name).ok) {
      throw new AppError("NAME_NOT_ALLOWED", "Choose a different display name");
    }
    const session = sessions.create(name.trim());
    socket.data.token = session.token;
    return {
      playerId: session.playerId,
      name: session.name,
      avatar: session.avatar,
      token: session.token,
    };
  }

  function actionResponse(
    room: Room,
    participant: Participant,
    identity: Identity,
  ) {
    return {
      room: realtime.viewFor(room, participant),
      token: identity.token,
      code: room.code,
    };
  }

  io.on("connection", (socket: Socket) => {
    const token =
      typeof socket.handshake.auth?.token === "string"
        ? socket.handshake.auth.token
        : null;

    // Resolve the device identity in the background. Register the event
    // handlers first so a join or create sent right after connect is not lost
    // while the database lookup is still running.
    const ready = (async () => {
      const account = await deps.accounts.getIdentityByToken(token);
      let restored: Identity | null = null;

      if (account && token) {
        socket.data.accountId = account.id;
        socket.data.token = token;
        restored = {
          playerId: account.id,
          name: account.name,
          avatar: account.avatar,
          token,
        };
      } else {
        const existing = sessions.get(token);
        if (existing) {
          socket.data.token = existing.token;
          restored = {
            playerId: existing.playerId,
            name: existing.name,
            avatar: existing.avatar,
            token: existing.token,
          };
        }
      }

      // Track this socket for the signed-in account so chat messages can be delivered.
      if (socket.data.accountId) {
        const set = accountSockets.get(socket.data.accountId) ?? new Set<string>();
        set.add(socket.id);
        accountSockets.set(socket.data.accountId, set);
      }

      if (restored) {
        // Restore a device that reconnects after a refresh or a network drop.
        const room = [...rooms.activeRooms()].find((candidate) =>
          candidate.participants.has(restored.playerId),
        );
        const participant = room?.participants.get(restored.playerId);
        if (room && participant) {
          attach(socket, room, participant, restored);
          realtime.broadcast(room);
          socket.emit(SERVER_EVENTS.state, realtime.viewFor(room, participant));
        }
      }
    })().catch((error: unknown) => {
      console.error("[socket] identity restore failed", error);
    });

    /** Run a room event only after the device identity is restored. */
    const onRoomEvent = (
      event: string,
      handler: (...args: any[]) => void,
    ): void => {
      socket.on(event, (...args: any[]) => {
        void ready.then(() => handler(...args));
      });
    };

    onRoomEvent(CLIENT_EVENTS.roomCreate, async (payload: unknown, rawAck?: unknown) => {
      const ack = ackOf(rawAck);
      await respond(ack, async () => {
        checkRate(socket);
        const parsed = createRoomSchema.safeParse(payload);
        if (!parsed.success) {
          return fail(
            "INVALID_PAYLOAD",
            parsed.error.issues[0]?.message ?? "Invalid request",
          );
        }
        const identity = await resolveIdentity(socket, parsed.data.name);
        const roles = parsed.data.roles ?? ["display", "player"];
        await deps.accounts.recordMetric("room_created");
        if (socket.data.roomCode) detachFromRoom(socket);
        leaveOtherRooms(identity.playerId, null);
        const { room, participant } = rooms.create({
          playerId: identity.playerId,
          name: identity.name,
          avatar: identity.avatar,
          roles,
        });
        attach(socket, room, participant, identity);
        realtime.broadcast(room);
        return ok(actionResponse(room, participant, identity));
      });
    });

    onRoomEvent(CLIENT_EVENTS.roomJoin, async (payload: unknown, rawAck?: unknown) => {
      const ack = ackOf(rawAck);
      await respond(ack, async () => {
        checkRate(socket);
        const parsed = joinRoomSchema.safeParse(payload);
        if (!parsed.success) {
          return fail(
            "INVALID_PAYLOAD",
            parsed.error.issues[0]?.message ?? "Invalid request",
          );
        }
        if (!joinLimiter.take(socket.handshake.address ?? "unknown")) {
          return fail("RATE_LIMITED", "Too many join attempts. Wait a minute.");
        }
        const identity = await resolveIdentity(socket, parsed.data.name);
        const room = rooms.get(parsed.data.code);
        if (!room) {
          return fail("ROOM_NOT_FOUND", "No room has that code");
        }
        if (room.expiresAt <= Date.now()) {
          rooms.remove(room);
          return fail("ROOM_EXPIRED", "This room expired");
        }
        const existingParticipant = room.participants.get(identity.playerId);
        if (room.status !== "lobby" && !existingParticipant) {
          return fail(
            "ROOM_IN_PROGRESS",
            "This game already started. Ask the host for a new room.",
          );
        }
        const roles = parsed.data.roles ?? ["player"];
        if (roles.includes("player") && !existingParticipant) {
          if (rooms.playerCount(room) >= room.maxPlayers) {
            return fail("ROOM_FULL", "This room is full");
          }
        }
        // A session that already exists in this room keeps its roles.
        leaveOtherRooms(identity.playerId, room.code);
        const joined = rooms.join(room, {
          playerId: identity.playerId,
          name: identity.name,
          avatar: identity.avatar,
          roles: existingParticipant ? [...existingParticipant.roles] : roles,
        });
        attach(socket, room, joined, identity);
        realtime.broadcast(room);
        return ok(actionResponse(room, joined, identity));
      });
    });

    onRoomEvent(CLIENT_EVENTS.roomLeave, (_payload: unknown, rawAck?: unknown) => {
      const ack = ackOf(rawAck);
      respond(ack, () => {
        const { room, participant } = currentRoom(socket);
        const code = room.code;
        socket.leave(channelFor(code));
        detachFromRoom(socket);
        rooms.leave(room, participant.id);
        const remaining = rooms.get(code);
        if (remaining) realtime.broadcast(remaining);
        return ok({ left: true });
      });
    });

    onRoomEvent(CLIENT_EVENTS.roomSetRoles, (payload: unknown, rawAck?: unknown) => {
      const ack = ackOf(rawAck);
      respond(ack, () => {
        checkRate(socket);
        const parsed = setRolesSchema.safeParse(payload);
        if (!parsed.success) {
          return fail("INVALID_PAYLOAD", "Invalid roles");
        }
        const { room, participant } = currentRoom(socket);
        if (room.status !== "lobby") {
          return fail("WRONG_PHASE", "Roles are locked during a game");
        }
        participant.roles = new Set(parsed.data.roles);
        if (
          parsed.data.roles.includes("player") &&
          rooms.playerCount(room) > room.maxPlayers
        ) {
          participant.roles = new Set(["display"]);
          return fail("ROOM_FULL", "This room is full");
        }
        if (!parsed.data.roles.includes("player") && rooms.playerCount(room) === 0) {
          participant.roles = new Set(["display", "player"]);
          return fail("NOT_ENOUGH_PLAYERS", "A room needs at least one player");
        }
        realtime.broadcast(room);
        return ok({ roles: parsed.data.roles });
      });
    });

    onRoomEvent(CLIENT_EVENTS.roomSelectGame, (payload: unknown, rawAck?: unknown) => {
      const ack = ackOf(rawAck);
      respond(ack, () => {
        checkRate(socket);
        const parsed = selectGameSchema.safeParse(payload);
        if (!parsed.success) {
          return fail("INVALID_PAYLOAD", "Invalid game");
        }
        const { room, participant } = currentRoom(socket);
        if (participant.id !== room.creatorId) {
          return fail("NOT_CREATOR", "Only the host can choose the game");
        }
        if (room.status !== "lobby") {
          return fail("WRONG_PHASE", "The game already started");
        }
        const game = deps.registry.get(parsed.data.gameId);
        if (!game) {
          return fail("GAME_NOT_FOUND", "That game is not available yet");
        }
        const settings = parsed.data.settings ?? {};
        if (game.settingsSchema) {
          const settingsParse = game.settingsSchema.safeParse(settings);
          if (!settingsParse.success) {
            return fail(
              "INVALID_PAYLOAD",
              settingsParse.error.issues[0]?.message ?? "Invalid game settings",
            );
          }
        }
        if (rooms.playerCount(room) > game.maxPlayers) {
          return fail(
            "ROOM_FULL",
            `${game.name} allows at most ${game.maxPlayers} players`,
          );
        }
        room.gameId = game.id;
        room.minPlayers = game.minPlayers;
        room.maxPlayers = game.maxPlayers;
        room.settings = settings as Record<string, unknown>;
        rooms.touch(room);
        realtime.broadcast(room);
        return ok({ gameId: game.id });
      });
    });

    onRoomEvent(CLIENT_EVENTS.gameStart, (payload: unknown, rawAck?: unknown) => {
      const ack = ackOf(rawAck);
      respond(ack, () => {
        checkRate(socket);
        const parsed = startGameSchema.safeParse(payload ?? {});
        if (!parsed.success) return fail("INVALID_PAYLOAD", "Invalid request");
        const { room, participant } = currentRoom(socket);
        if (participant.id !== room.creatorId) {
          return fail("NOT_CREATOR", "Only the host can start the game");
        }
        realtime.startGame(room);
        return ok({ started: true });
      });
    });

    onRoomEvent(CLIENT_EVENTS.gameAnswer, (payload: unknown, rawAck?: unknown) => {
      const ack = ackOf(rawAck);
      respond(ack, () => {
        checkRate(socket);
        const parsed = answerSchema.safeParse(payload);
        if (!parsed.success) {
          return fail("INVALID_PAYLOAD", "Invalid answer");
        }
        const { room, participant } = currentRoom(socket);
        realtime.submitAnswer(room, participant, parsed.data);
        return ok({ accepted: true });
      });
    });

    onRoomEvent(CLIENT_EVENTS.gameAction, (payload: unknown, rawAck?: unknown) => {
      const ack = ackOf(rawAck);
      respond(ack, () => {
        checkRate(socket);
        const parsed = gameActionSchema.safeParse(payload);
        if (!parsed.success) {
          return fail("INVALID_PAYLOAD", "Invalid action");
        }
        const { room, participant } = currentRoom(socket);
        realtime.submitAction(room, participant, parsed.data);
        return ok({ accepted: true });
      });
    });

    onRoomEvent(CLIENT_EVENTS.gameRematch, (payload: unknown, rawAck?: unknown) => {
      const ack = ackOf(rawAck);
      respond(ack, () => {
        checkRate(socket);
        const parsed = rematchSchema.safeParse(payload ?? {});
        if (!parsed.success) return fail("INVALID_PAYLOAD", "Invalid request");
        const { room, participant } = currentRoom(socket);
        if (participant.id !== room.creatorId) {
          return fail("NOT_CREATOR", "Only the host can start a rematch");
        }
        realtime.rematch(room);
        return ok({ rematch: true });
      });
    });

    onRoomEvent(CLIENT_EVENTS.chatSend, async (payload: unknown, rawAck?: unknown) => {
      const ack = ackOf(rawAck);
      await respond(ack, async () => {
        checkRate(socket);
        const accountId =
          typeof socket.data.accountId === "string" ? socket.data.accountId : null;
        if (!accountId) {
          return fail("UNAUTHORIZED", "Sign in to chat");
        }
        const body =
          typeof (payload as { body?: unknown })?.body === "string"
            ? (payload as { body: string }).body.trim()
            : "";
        const friendId =
          typeof (payload as { friendId?: unknown })?.friendId === "string"
            ? (payload as { friendId: string }).friendId
            : "";
        if (!friendId || body.length === 0) {
          return fail("INVALID_PAYLOAD", "Enter a message");
        }
        if (body.length > 500) {
          return fail("INVALID_PAYLOAD", "Message is too long");
        }
        const status = await deps.accounts.getFriendshipStatus(accountId, friendId);
        if (status !== "accepted") {
          return fail("INVALID_PAYLOAD", "You can only message friends");
        }
        const result = await deps.accounts.sendMessage(accountId, friendId, body);
        const message = {
          id: result.id,
          senderId: accountId,
          recipientId: friendId,
          body,
          createdAt: result.createdAt,
          readAt: null,
        };
        // Deliver to the recipient's sockets.
        const recipientSockets = accountSockets.get(friendId);
        if (recipientSockets) {
          for (const sid of recipientSockets) {
            const s = io.sockets.sockets.get(sid);
            if (s) s.emit(SERVER_EVENTS.chatMessage, message);
          }
        }
        // Deliver to the sender's other sockets (not this one).
        const senderSockets = accountSockets.get(accountId);
        if (senderSockets) {
          for (const sid of senderSockets) {
            if (sid === socket.id) continue;
            const s = io.sockets.sockets.get(sid);
            if (s) s.emit(SERVER_EVENTS.chatMessage, message);
          }
        }
        return ok({ message });
      });
    });

    socket.on("disconnect", () => {
      // Remove this socket from account tracking.
      const accountId =
        typeof socket.data.accountId === "string" ? socket.data.accountId : null;
      if (accountId) {
        const set = accountSockets.get(accountId);
        if (set) {
          set.delete(socket.id);
          if (set.size === 0) accountSockets.delete(accountId);
        }
      }
      rate.delete(socket.id);
      const code = typeof socket.data.roomCode === "string" ? socket.data.roomCode : null;
      const playerId =
        typeof socket.data.playerId === "string" ? socket.data.playerId : null;
      if (!code || !playerId) return;
      const room = rooms.get(code);
      if (!room) return;
      const participant = room.participants.get(playerId);
      if (!participant) return;
      rooms.unbindSocket(participant, socket.id);
      realtime.broadcast(room);

      if (!participant.connected && room.status === "lobby" && !participant.isCreator) {
        const key = `${room.code}:${participant.id}`;
        const timer = setTimeout(() => {
          removalTimers.delete(key);
          const live = rooms.get(room.code);
          if (!live) return;
          const still = live.participants.get(participant.id);
          if (still && !still.connected) {
            rooms.leave(live, participant.id);
            if (rooms.get(live.code)) realtime.broadcast(live);
          }
        }, deps.reconnectGraceMs);
        timer.unref?.();
        removalTimers.set(key, timer);
      }
    });

    socket.on("error", (error: unknown) => {
      console.error("[socket] transport error", error);
    });

  });
}
