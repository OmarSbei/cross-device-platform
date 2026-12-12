import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { io as createClient, type Socket } from "socket.io-client";
import {
  CLIENT_EVENTS,
  SERVER_EVENTS,
  type Response,
  type RoomActionData,
  type RoomView,
} from "@tessera/contracts";
import type { GuessControllerState, GuessDisplayState } from "@tessera/game-guess";
import { buildServer, type BuiltServer } from "./app";
import { AccountStore } from "./auth/accounts";
import { loadEnv } from "./env";

let server: BuiltServer;
let url = "";
const clients: Socket[] = [];

async function connect(): Promise<Socket> {
  const socket = createClient(url, {
    transports: ["websocket"],
    forceNew: true,
    reconnection: false,
  });
  clients.push(socket);
  await new Promise<void>((resolve, reject) => {
    socket.once("connect", () => resolve());
    socket.once("connect_error", reject);
  });
  return socket;
}

function emit<T>(socket: Socket, event: string, payload: unknown): Promise<Response<T>> {
  return new Promise((resolve, reject) => {
    socket.timeout(5000).emit(
      event,
      payload,
      (error: Error | null, response: Response<T>) => {
        if (error) reject(error);
        else resolve(response);
      },
    );
  });
}

function nextPlayingState(socket: Socket): Promise<RoomView> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(SERVER_EVENTS.state, handler);
      reject(new Error("state timeout"));
    }, 5000);
    const handler = (view: RoomView) => {
      if (view.room.status !== "playing") return;
      clearTimeout(timer);
      socket.off(SERVER_EVENTS.state, handler);
      resolve(view);
    };
    socket.on(SERVER_EVENTS.state, handler);
  });
}

beforeAll(async () => {
  server = await buildServer({
    logger: false,
    accountStore: await AccountStore.create({ url: ":memory:" }),
    env: {
      ...loadEnv({}),
      port: 0,
      host: "127.0.0.1",
      databasePath: ":memory:",
      publicWebUrl: "http://127.0.0.1:5173",
    },
  });
  await server.app.listen({ port: 0, host: "127.0.0.1" });
  const address = server.app.server.address() as AddressInfo;
  url = `http://127.0.0.1:${address.port}`;
});

afterAll(async () => {
  for (const client of clients) client.close();
  await server.stop();
});

describe("new games and share routes", () => {
  it("plays Quick Guess through the generic action and hides the answer", async () => {
    const host = await connect();
    const created = await emit<RoomActionData>(host, CLIENT_EVENTS.roomCreate, {
      name: "Host",
      roles: ["display", "player"],
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const code = created.data.room.room.code;

    const phone = await connect();
    const joined = await emit<RoomActionData>(phone, CLIENT_EVENTS.roomJoin, {
      code,
      name: "Bea",
      roles: ["player"],
    });
    expect(joined.ok).toBe(true);

    const selected = await emit(host, CLIENT_EVENTS.roomSelectGame, {
      gameId: "quick-guess",
      settings: { rounds: 1, seconds: 10 },
    });
    expect(selected.ok).toBe(true);

    const displayState = nextPlayingState(host);
    const controllerState = nextPlayingState(phone);
    const started = await emit(host, CLIENT_EVENTS.gameStart, {});
    expect(started.ok).toBe(true);

    const display = (await displayState).game?.display as GuessDisplayState;
    const controller = (await controllerState).game?.controller as GuessControllerState;
    expect(display.question?.choices).toHaveLength(4);
    expect(display.correctIndex).toBeUndefined();
    expect(display.winners).toBeUndefined();
    expect(controller.hasAnswered).toBe(false);

    const answered = await emit(phone, CLIENT_EVENTS.gameAction, {
      type: "answer",
      payload: { round: 1, choiceIndex: 0 },
    });
    expect(answered.ok).toBe(true);

    const duplicate = await emit(phone, CLIENT_EVENTS.gameAction, {
      type: "answer",
      payload: { round: 1, choiceIndex: 1 },
    });
    expect(duplicate.ok).toBe(false);
    if (!duplicate.ok) expect(duplicate.code).toBe("ALREADY_ANSWERED");
  });

  it("serves a share page with Open Graph tags and aggregate metrics", async () => {
    const page = await fetch(`${url}/j/ABC234`);
    const html = await page.text();
    expect(page.status).toBe(200);
    expect(page.headers.get("content-type")).toContain("text/html");
    expect(html).toContain('property="og:title"');
    expect(html).toContain("/join/ABC234");

    const metrics = (await fetch(`${url}/api/metrics`).then((response) =>
      response.json(),
    )) as { totals: Record<string, number>; accounts: number };
    expect(metrics.totals.room_created ?? 0).toBeGreaterThan(0);
    expect(metrics.accounts).toBe(0);

    const health = (await fetch(`${url}/health`).then((response) =>
      response.json(),
    )) as { ok: boolean; email: string };
    expect(health.ok).toBe(true);
    expect(health.email).toBeTruthy();
  });
});
