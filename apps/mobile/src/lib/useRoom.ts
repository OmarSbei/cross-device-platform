import { useCallback, useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import {
  CLIENT_EVENTS,
  SERVER_EVENTS,
  type DeviceRole,
  type Response,
  type RoomActionData,
  type RoomView,
} from "@tessera/contracts";
import { SERVER_URL } from "./config";
import { getToken, saveToken } from "./storage";

export type RoomPhase = "connecting" | "joined" | "reconnecting" | "error" | "closed";

export interface RoomProblem {
  code: string;
  message: string;
}

interface UseRoomOptions {
  mode: "create" | "join";
  code?: string;
  roles: DeviceRole[];
  name: string;
}

export function useRoom({ mode, code, roles, name }: UseRoomOptions) {
  const [view, setView] = useState<RoomView | null>(null);
  const [phase, setPhase] = useState<RoomPhase>("connecting");
  const [error, setError] = useState<RoomProblem | null>(null);
  const socketRef = useRef<Socket | null>(null);
  const roleKey = roles.join(",");

  useEffect(() => {
    let disposed = false;
    let socket: Socket | null = null;

    void (async () => {
      const token = await getToken();
      if (disposed) return;
      socket = io(SERVER_URL, {
        transports: ["websocket"],
        auth: token ? { token } : {},
        reconnection: true,
        reconnectionAttempts: Infinity,
        reconnectionDelay: 600,
        reconnectionDelayMax: 5000,
        timeout: 10_000,
      });
      socketRef.current = socket;

      const joinNow = () => {
        if (!socket) return;
        const payload =
          mode === "create"
            ? { name, roles }
            : { code: (code ?? "").toUpperCase(), name, roles };
        const event = mode === "create" ? CLIENT_EVENTS.roomCreate : CLIENT_EVENTS.roomJoin;
        socket.emit(event, payload, (response: Response<RoomActionData>) => {
          if (disposed || !socket) return;
          if (response.ok) {
            setView(response.data.room);
            setPhase("joined");
            setError(null);
            void saveToken(response.data.token);
          } else {
            setError({ code: response.code, message: response.message });
            setPhase("error");
          }
        });
      };

      socket.on("connect", joinNow);
      socket.on("disconnect", () => {
        if (!disposed) setPhase((current) => (current === "error" ? current : "reconnecting"));
      });
      socket.on("connect_error", () => {
        if (!disposed) setPhase("connecting");
      });
      socket.on(SERVER_EVENTS.state, (next: RoomView) => {
        if (disposed) return;
        setView(next);
        setPhase("joined");
        setError(null);
      });
      socket.on(SERVER_EVENTS.sessionReplaced, (payload: { message: string }) => {
        if (disposed) return;
        setError({ code: "SESSION_EXPIRED", message: payload.message });
        setPhase("error");
        socket?.disconnect();
      });
      socket.on(SERVER_EVENTS.roomClosed, (payload: { message?: string }) => {
        if (disposed) return;
        setError({
          code: "ROOM_EXPIRED",
          message: payload.message ?? "This room has closed.",
        });
        setPhase("closed");
      });
      socket.connect();
    })();

    return () => {
      disposed = true;
      socket?.removeAllListeners();
      socket?.disconnect();
      socketRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, code, roleKey, name]);

  const call = useCallback(
    <T,>(event: string, payload: unknown = {}): Promise<Response<T>> =>
      new Promise((resolve) => {
        const socket = socketRef.current;
        if (!socket || !socket.connected) {
          resolve({
            ok: false,
            code: "INTERNAL",
            message: "Not connected to the server.",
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

  return {
    view,
    phase,
    error,
    selectGame: useCallback(
      (gameId: string, settings?: Record<string, unknown>) =>
        call(CLIENT_EVENTS.roomSelectGame, { gameId, ...(settings ? { settings } : {}) }),
      [call],
    ),
    startGame: useCallback(() => call(CLIENT_EVENTS.gameStart, {}), [call]),
    answer: useCallback(
      (round: number, choiceIndex: number) =>
        call(CLIENT_EVENTS.gameAnswer, { round, choiceIndex }),
      [call],
    ),
    action: useCallback(
      (type: string, payload?: Record<string, unknown>) =>
        call(CLIENT_EVENTS.gameAction, { type, ...(payload ? { payload } : {}) }),
      [call],
    ),
    rematch: useCallback(() => call(CLIENT_EVENTS.gameRematch, {}), [call]),
    leave: useCallback(() => call(CLIENT_EVENTS.roomLeave, {}), [call]),
  };
}
