import { useCallback, useEffect, useRef, useState } from "react";
import type { Socket } from "socket.io-client";
import {
  CLIENT_EVENTS,
  SERVER_EVENTS,
  type DeviceRole,
  type Response,
  type RoomActionData,
  type RoomView,
  type ToastPayload,
} from "@tessera/contracts";
import { createRealtimeSocket, type TokenScope } from "./socket";
import {
  getSavedName,
  getToken,
  saveDisplayToken,
  saveName,
  saveToken,
} from "./identity";

export type RoomPhase = "connecting" | "joined" | "reconnecting" | "error" | "closed";

export interface RoomError {
  code: string;
  message: string;
}

interface UseRoomOptions {
  mode: "create" | "join";
  code?: string;
  roles: DeviceRole[];
  /** Host label for a freshly created room. */
  hostName?: string;
  /** Screens use a separate guest token so they never take over a player. */
  tokenScope?: TokenScope;
}

const CONNECT_TIMEOUT_MS = 12_000;

export function useRoom({
  mode,
  code,
  roles,
  hostName,
  tokenScope = "player",
}: UseRoomOptions) {
  const [view, setView] = useState<RoomView | null>(null);
  const [phase, setPhase] = useState<RoomPhase>("connecting");
  const [error, setError] = useState<RoomError | null>(null);
  const [toast, setToast] = useState<ToastPayload | null>(null);
  const socketRef = useRef<Socket | null>(null);
  const roleKey = roles.join(",");

  useEffect(() => {
    let disposed = false;
    const socket = createRealtimeSocket(tokenScope);
    socketRef.current = socket;
    let hasJoined = false;

    const joinNow = () => {
      // A screen keeps its own label and never borrows the player's name.
      const name =
        tokenScope === "display"
          ? hostName ?? "Screen"
          : getSavedName() || hostName || "Player";
      const payload =
        mode === "create"
          ? { name, roles }
          : { code: (code ?? "").toUpperCase(), name, roles };
      const event = mode === "create" ? CLIENT_EVENTS.roomCreate : CLIENT_EVENTS.roomJoin;
      socket.emit(
        event,
        payload,
        (response: Response<RoomActionData>) => {
          if (disposed) return;
          if (response.ok) {
            hasJoined = true;
            setView(response.data.room);
            setPhase("joined");
            setError(null);
            if (tokenScope === "display") {
              saveDisplayToken(response.data.token);
            } else {
              saveToken(response.data.token);
              if (response.data.room.you) saveName(response.data.room.you.name);
            }
            rememberCodeSafely(response.data.room.room.code);
          } else {
            setError({ code: response.code, message: response.message });
            setPhase("error");
          }
        },
      );
    };

    const connectTimeout = setTimeout(() => {
      if (!disposed && !hasJoined) setPhase("error");
    }, CONNECT_TIMEOUT_MS);

    socket.on("connect", () => {
      joinNow();
    });

    socket.on("disconnect", () => {
      if (!disposed) setPhase((current) => (current === "error" ? current : "reconnecting"));
    });

    socket.on("connect_error", () => {
      if (!disposed) setPhase((current) => (current === "joined" ? "reconnecting" : "connecting"));
    });

    socket.on(SERVER_EVENTS.state, (next: RoomView) => {
      if (disposed) return;
      // A screen that is creating a room can still get the state of an old room
      // saved on this device. Ignore it until the new room exists.
      if (mode === "create" && !hasJoined) return;
      setView(next);
      setPhase("joined");
      setError(null);
    });

    socket.on(SERVER_EVENTS.sessionReplaced, (payload: { message: string }) => {
      if (disposed) return;
      // Same rule as above: an old room session closing is not an error here.
      if (mode === "create" && !hasJoined) return;
      setError({ code: "SESSION_EXPIRED", message: payload.message });
      setPhase("error");
      socket.disconnect();
    });

    socket.on(SERVER_EVENTS.roomClosed, (payload: { message?: string }) => {
      if (disposed) return;
      if (mode === "create" && !hasJoined) return;
      setError({
        code: "ROOM_EXPIRED",
        message: payload.message ?? "This room has closed.",
      });
      setPhase("closed");
    });

    socket.on(SERVER_EVENTS.toast, (payload: ToastPayload) => {
      if (!disposed) setToast(payload);
    });

    socket.connect();

    return () => {
      disposed = true;
      clearTimeout(connectTimeout);
      socket.removeAllListeners();
      socket.disconnect();
      socketRef.current = null;
    };
    // roles is stable per page; roleKey avoids array identity loops.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, code, roleKey, hostName, tokenScope]);

  const call = useCallback(
    <T,>(event: string, payload: unknown = {}): Promise<Response<T>> =>
      new Promise((resolve) => {
        const socket = socketRef.current;
        if (!socket || !socket.connected) {
          resolve({
            ok: false,
            code: "INTERNAL",
            message: "Not connected to the server. Check your connection and try again.",
          });
          return;
        }
        socket.timeout(8000).emit(
          event,
          payload,
          (timeoutError: Error | null, response: Response<T>) => {
            if (timeoutError) {
              resolve({
                ok: false,
                code: "INTERNAL",
                message: "The server did not respond. Try again.",
              });
            } else {
              resolve(response);
            }
          },
        );
      }),
    [],
  );

  const selectGame = useCallback(
    (gameId: string, settings?: Record<string, unknown>) =>
      call(CLIENT_EVENTS.roomSelectGame, { gameId, ...(settings ? { settings } : {}) }),
    [call],
  );

  const startGame = useCallback(() => call(CLIENT_EVENTS.gameStart, {}), [call]);

  const answer = useCallback(
    (round: number, choiceIndex: number) =>
      call(CLIENT_EVENTS.gameAnswer, { round, choiceIndex }),
    [call],
  );

  const action = useCallback(
    (type: string, payload?: Record<string, unknown>) =>
      call(CLIENT_EVENTS.gameAction, { type, ...(payload ? { payload } : {}) }),
    [call],
  );

  const rematch = useCallback(() => call(CLIENT_EVENTS.gameRematch, {}), [call]);

  const leave = useCallback(() => call(CLIENT_EVENTS.roomLeave, {}), [call]);

  const setRoles = useCallback(
    (nextRoles: DeviceRole[]) => call(CLIENT_EVENTS.roomSetRoles, { roles: nextRoles }),
    [call],
  );

  return {
    view,
    phase,
    error,
    toast,
    clearError: () => setError(null),
    socket: socketRef,
    selectGame,
    startGame,
    answer,
    action,
    rematch,
    leave,
    setRoles,
    hasToken: Boolean(getToken()),
  };
}

function rememberCodeSafely(code: string): void {
  try {
    const key = "tessera.recentRooms";
    const raw = window.localStorage.getItem(key);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    const list = Array.isArray(parsed)
      ? parsed.filter((value): value is string => typeof value === "string")
      : [];
    const next = [code, ...list.filter((item) => item !== code)].slice(0, 4);
    window.localStorage.setItem(key, JSON.stringify(next));
  } catch {
    // ignore storage failures
  }
}
