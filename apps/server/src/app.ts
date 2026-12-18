import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import { Server } from "socket.io";
import { SERVER_EVENTS } from "@tessera/contracts";
import type { Env } from "./env";
import { loadEnv } from "./env";
import { AccountStore } from "./auth/accounts";
import { SessionStore } from "./auth/sessions";
import { createMailer, type Mailer } from "./email/mailer";
import { RoomManager, channelFor } from "./rooms/roomManager";
import { gameRegistry } from "./games/registry";
import { Realtime } from "./game/realtime";
import { registerSocketHandlers } from "./socket/handlers";
import { registerRoutes } from "./http/routes";
import { registerAuthRoutes } from "./http/authRoutes";
import { registerRecommendationRoutes } from "./http/recommendationRoutes";
import { registerSocialRoutes } from "./http/socialRoutes";
import { registerAdminRoutes } from "./http/adminRoutes";
import { applyHardening } from "./http/hardening";

export interface BuildServerOptions {
  env?: Env;
  logger?: boolean;
  /** Milliseconds a disconnected lobby player is kept before removal. */
  reconnectGraceMs?: number;
  /** Inject a store for tests; defaults to the database in env. */
  accountStore?: AccountStore;
  /** Inject a mailer for tests; defaults to Resend or the console. */
  mailer?: Mailer;
}

export interface BuiltServer {
  app: FastifyInstance;
  io: Server;
  env: Env;
  rooms: RoomManager;
  sessions: SessionStore;
  accounts: AccountStore;
  mailer: Mailer;
  realtime: Realtime;
  stop: () => Promise<void>;
}

const TICK_INTERVAL_MS = 200;
const SWEEP_INTERVAL_MS = 60_000;
const PURGE_INTERVAL_MS = 24 * 60 * 60 * 1000;

/** Frontends we host ourselves. Extra origins can come from CORS_ORIGIN. */
const BUILT_IN_WEB_ORIGINS = [
  "https://tessera-platform.netlify.app",
  "https://tessera-web-5dqu.onrender.com",
];

export async function buildServer(
  options: BuildServerOptions = {},
): Promise<BuiltServer> {
  const env = options.env ?? loadEnv();
  const app = Fastify({ logger: options.logger ?? true });
  applyHardening(app, env);

  // Allow the configured origins and our own hosted frontends.
  const allowedOrigins = new Set([
    ...env.corsOrigins,
    ...BUILT_IN_WEB_ORIGINS,
  ]);
  const corsOrigin =
    env.corsOrigins.length > 0 ? [...allowedOrigins] : true;

  await app.register(cors, {
    origin: corsOrigin,
    credentials: true,
  });

  const io = new Server(app.server, {
    serveClient: false,
    cors: {
      origin: corsOrigin,
      methods: ["GET", "POST", "PATCH"],
    },
    pingInterval: 20_000,
    pingTimeout: 20_000,
  });

  const rooms = new RoomManager({ ttlMs: env.roomTtlMs });
  const sessions = new SessionStore();
  const accounts =
    options.accountStore ??
    (await AccountStore.create({
      url: env.tursoUrl ?? `file:${env.databasePath}`,
      authToken: env.tursoAuthToken,
    }));
  const mailer = options.mailer ?? createMailer(env);
  const realtime = new Realtime({
    io,
    rooms,
    registry: gameRegistry,
    accounts,
  });

  /** Remove an account from rooms and close its sockets. */
  function disconnectAccount(userId: string, keepToken?: string): void {
    // A password change keeps the current session in its room. A reset or
    // "sign out everywhere" removes the account from every room.
    if (!keepToken) {
      for (const room of rooms.activeRooms()) {
        if (!room.participants.has(userId)) continue;
        rooms.leave(room, userId);
        const remaining = rooms.get(room.code);
        if (remaining) {
          realtime.broadcast(remaining);
        } else {
          io.to(channelFor(room.code)).emit(SERVER_EVENTS.roomClosed, {
            reason: "signed_out",
            message: "The host signed out.",
          });
        }
      }
    }
    for (const socket of io.sockets.sockets.values()) {
      if (socket.data.playerId !== userId) continue;
      if (keepToken && socket.data.token === keepToken) continue;
      socket.disconnect(true);
    }
  }

  function onAccountDeleted(userId: string): void {
    disconnectAccount(userId);
  }

  registerSocketHandlers({
    io,
    rooms,
    sessions,
    accounts,
    registry: gameRegistry,
    realtime,
    reconnectGraceMs: options.reconnectGraceMs ?? 20_000,
  });

  registerRoutes(app, {
    rooms,
    env,
    startedAt: Date.now(),
    accounts,
    emailTransport: mailer.kind,
  });
  registerRecommendationRoutes(app, {
    mailer,
    supportEmail: env.supportEmail,
    publicWebUrl: env.publicWebUrl,
  });
  registerAuthRoutes(app, {
    accounts,
    publicWebUrl: env.publicWebUrl,
    mailer,
    onAccountDeleted,
    onSessionsRevoked: disconnectAccount,
    recordMetric: (name) => {
      void accounts.recordMetric(name).catch(() => {});
    },
  });
  registerAdminRoutes(app, {
    accounts,
    adminToken: env.adminToken,
  });
  registerSocialRoutes(app, { accounts });

  const tickTimer = setInterval(() => {
    try {
      realtime.tickRooms();
    } catch (error) {
      app.log.error(error, "game tick failed");
    }
  }, TICK_INTERVAL_MS);
  tickTimer.unref?.();

  const sweepTimer = setInterval(() => {
    for (const room of rooms.sweep()) {
      io.to(channelFor(room.code)).emit(SERVER_EVENTS.roomClosed, {
        reason: "expired",
        message: "This room expired. Create a new one to keep playing.",
      });
      io.socketsLeave(channelFor(room.code));
    }
  }, SWEEP_INTERVAL_MS);
  sweepTimer.unref?.();

  const purgeTimer = setInterval(() => {
    void accounts
      .purgeExpired(Date.now(), env.resultRetentionDays)
      .catch((error) => app.log.error(error, "data retention sweep failed"));
  }, PURGE_INTERVAL_MS);
  purgeTimer.unref?.();

  let stopped = false;
  const stop = async (): Promise<void> => {
    if (stopped) return;
    stopped = true;
    clearInterval(tickTimer);
    clearInterval(sweepTimer);
    clearInterval(purgeTimer);
    await new Promise<void>((resolve) => {
      io.close(() => resolve());
    });
    try {
      await app.close();
    } catch {
      // The HTTP server is already closed by Socket.IO.
    }
    try {
      accounts.close();
    } catch {
      // A test store may already be closed.
    }
  };

  return { app, io, env, rooms, sessions, accounts, mailer, realtime, stop };
}
