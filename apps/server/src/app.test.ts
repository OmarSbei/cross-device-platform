import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { io as createClient, type Socket } from "socket.io-client";
import {
  CLIENT_EVENTS,
  SERVER_EVENTS,
  type Response,
  type RoomActionData,
  type RoomLookupResponse,
  type RoomView,
} from "@tessera/contracts";
import type { TriviaControllerState, TriviaDisplayState } from "@tessera/game-trivia";
import { buildServer, type BuiltServer } from "./app";
import { loadEnv } from "./env";

let server: BuiltServer;
let url = "";
const clients: Socket[] = [];

async function connect(token?: string): Promise<Socket> {
  const socket = createClient(url, {
    transports: ["websocket"],
    forceNew: true,
    auth: token ? { token } : {},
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
    socket.timeout(5000).emit(event, payload, (error: Error | null, response: Response<T>) => {
      if (error) reject(error);
      else resolve(response);
    });
  });
}

function nextState(socket: Socket): Promise<RoomView> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("state timeout")), 5000);
    socket.once(SERVER_EVENTS.state, (view: RoomView) => {
      clearTimeout(timer);
      resolve(view);
    });
  });
}

beforeAll(async () => {
  server = await buildServer({
    logger: false,
    env: {
      ...loadEnv({}),
      port: 0,
      host: "127.0.0.1",
      roomTtlMs: 10 * 60 * 1000,
    },
    reconnectGraceMs: 60_000,
  });
  await server.app.listen({ port: 0, host: "127.0.0.1" });
  const address = server.app.server.address() as AddressInfo;
  url = `http://127.0.0.1:${address.port}`;
});

afterAll(async () => {
  for (const client of clients) client.close();
  await server.stop();
});

describe("realtime room flow", () => {
  it("creates a room, joins players and runs trivia end to end", async () => {
    const host = await connect();
    const created = await emit<RoomActionData>(host, CLIENT_EVENTS.roomCreate, {
      name: "Host",
      roles: ["display", "player"],
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const code = created.data.room.room.code;
    const hostToken = created.data.token;
    expect(code).toHaveLength(6);
    expect(created.data.room.you?.isCreator).toBe(true);

    const phone = await connect();
    const statePromise = nextState(host);
    const joined = await emit<RoomActionData>(phone, CLIENT_EVENTS.roomJoin, {
      code,
      name: "Bea",
      roles: ["player"],
    });
    expect(joined.ok).toBe(true);
    if (!joined.ok) return;
    const phoneToken = joined.data.token;
    expect(joined.data.room.room.players).toHaveLength(2);

    const hostView = await statePromise;
    expect(hostView.room.players).toHaveLength(2);
    expect(hostView.room.players.some((player) => player.name === "Bea")).toBe(true);

    // Only the host can choose the game and start it.
    const deniedSelect = await emit(phone, CLIENT_EVENTS.roomSelectGame, {
      gameId: "trivia-battle",
    });
    expect(deniedSelect.ok).toBe(false);
    if (!deniedSelect.ok) expect(deniedSelect.code).toBe("NOT_CREATOR");

    const selected = await emit(host, CLIENT_EVENTS.roomSelectGame, {
      gameId: "trivia-battle",
      settings: { rounds: 2, secondsPerQuestion: 20 },
    });
    expect(selected.ok).toBe(true);

    const deniedStart = await emit(phone, CLIENT_EVENTS.gameStart, {});
    expect(deniedStart.ok).toBe(false);

    const displayState = nextState(host);
    const controllerState = nextState(phone);
    const started = await emit(host, CLIENT_EVENTS.gameStart, {});
    expect(started.ok).toBe(true);

    const display = (await displayState).game
      ?.display as TriviaDisplayState | undefined;
    const controller = (await controllerState).game
      ?.controller as TriviaControllerState | undefined;

    expect(display?.question?.choices).toHaveLength(4);
    // The answer must not be exposed during the question phase.
    expect(display?.correctIndex).toBeUndefined();
    expect(controller?.hasAnswered).toBe(false);
    expect(controller?.round).toBe(1);

    const answer = await emit(phone, CLIENT_EVENTS.gameAnswer, {
      round: 1,
      choiceIndex: 1,
    });
    expect(answer.ok).toBe(true);

    const duplicate = await emit(phone, CLIENT_EVENTS.gameAnswer, {
      round: 1,
      choiceIndex: 2,
    });
    expect(duplicate.ok).toBe(false);
    if (!duplicate.ok) expect(duplicate.code).toBe("ALREADY_ANSWERED");

    // A late joiner cannot enter a running game.
    const late = await connect();
    const lateJoin = await emit(late, CLIENT_EVENTS.roomJoin, {
      code,
      name: "Late",
    });
    expect(lateJoin.ok).toBe(false);
    if (!lateJoin.ok) expect(lateJoin.code).toBe("ROOM_IN_PROGRESS");

    // Reconnecting keeps the same identity and does not add a ghost player.
    phone.close();
    const reconnected = await connect(phoneToken);
    const restoredAck = await emit<RoomActionData>(reconnected, CLIENT_EVENTS.roomJoin, {
      code,
      name: "Bea",
    });
    expect(restoredAck.ok).toBe(true);
    if (!restoredAck.ok) return;
    const restored = restoredAck.data.room;
    expect(restored.room.players).toHaveLength(2);
    expect(restored.you?.name).toBe("Bea");
    expect((restored.game?.controller as TriviaControllerState).hasAnswered).toBe(true);

    // Host token is stable across a reconnect as well.
    const hostAgain = await connect(hostToken);
    const hostAck = await emit<RoomActionData>(hostAgain, CLIENT_EVENTS.roomJoin, {
      code,
      name: "Host",
    });
    expect(hostAck.ok).toBe(true);
    if (!hostAck.ok) return;
    expect(hostAck.data.room.you?.isCreator).toBe(true);
  });

  it("keeps one identity in one room at a time", async () => {
    const socket = await connect();
    const first = await emit<RoomActionData>(socket, CLIENT_EVENTS.roomCreate, {
      name: "Mover",
      roles: ["display"],
    });
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    const firstCode = first.data.code;

    const second = await emit<RoomActionData>(socket, CLIENT_EVENTS.roomCreate, {
      name: "Mover",
      roles: ["display"],
    });
    expect(second.ok).toBe(true);
    if (!second.ok) return;
    expect(second.data.code).not.toBe(firstCode);

    const lookup = await fetch(`${url}/api/rooms/${firstCode}`).then(
      (response) => response.json() as Promise<RoomLookupResponse>,
    );
    expect(lookup.found).toBe(false);
  });

  it("rejects unknown room codes and invalid payloads", async () => {
    const socket = await connect();
    const missing = await emit(socket, CLIENT_EVENTS.roomJoin, {
      code: "ZZZZZZ",
      name: "Nobody",
    });
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.code).toBe("ROOM_NOT_FOUND");

    const invalid = await emit(socket, CLIENT_EVENTS.roomCreate, { name: "" });
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) expect(invalid.code).toBe("INVALID_PAYLOAD");
  });
});
