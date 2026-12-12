import { io, type Socket } from "socket.io-client";
import { getDisplayToken, getToken } from "./identity";
import { SERVER_URL } from "./serverUrl";

export type TokenScope = "player" | "display";

export function createRealtimeSocket(scope: TokenScope = "player"): Socket {
  const token = scope === "display" ? getDisplayToken() : getToken();
  return io(SERVER_URL, {
    transports: ["websocket", "polling"],
    auth: token ? { token } : {},
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 500,
    reconnectionDelayMax: 4000,
    timeout: 10_000,
  });
}
