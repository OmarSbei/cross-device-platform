import type { Server } from "socket.io";
import {
  SERVER_EVENTS,
  type GamePayload,
  type RoomView,
} from "@tessera/contracts";
import type {
  AnyGameDefinition,
  GameContext,
  GamePlayer,
  GameRegistry,
} from "@tessera/game-engine";
import type { Participant, Room, RoomManager } from "../rooms/roomManager";
import { buildRoomView, toSnapshot, toViewer } from "../rooms/view";
import { AppError } from "../errors";
import type { AccountStore } from "../auth/accounts";

export interface RealtimeDeps {
  io: Server;
  rooms: RoomManager;
  registry: GameRegistry;
  accounts?: AccountStore;
  now?: () => number;
  random?: () => number;
}

/**
 * Owns the authoritative clock. The server advances game state on a fixed
 * interval and broadcasts a fresh projection to every device. Clients never
 * mutate state; they only send validated actions.
 */
export class Realtime {
  private readonly now: () => number;
  private readonly random: () => number;

  constructor(private readonly deps: RealtimeDeps) {
    this.now = deps.now ?? Date.now;
    this.random = deps.random ?? Math.random;
  }

  gameFor(room: Room): AnyGameDefinition | undefined {
    return room.game ? this.deps.registry.get(room.game.gameId) : undefined;
  }

  contextFor(room: Room, game: AnyGameDefinition): GameContext {
    return {
      roomCode: room.code,
      players: this.playersOf(room),
      settings: room.settings,
      now: this.now(),
      random: this.random,
    };
  }

  playersOf(room: Room): GamePlayer[] {
    const players: GamePlayer[] = [];
    for (const participant of room.participants.values()) {
      if (participant.roles.has("player")) {
        players.push({
          id: participant.id,
          name: participant.name,
          avatar: participant.avatar,
        });
      }
    }
    return players;
  }

  viewFor(room: Room, participant: Participant): RoomView {
    return buildRoomView(
      room,
      participant,
      this.gameFor(room),
      this.deps.rooms.playerCount(room),
      this.now(),
    );
  }

  /** Send each connected device the projection it is allowed to see. */
  broadcast(room: Room): void {
    const game = this.gameFor(room);
    const playerCount = this.deps.rooms.playerCount(room);
    const now = this.now();
    for (const participant of room.participants.values()) {
      for (const socketId of participant.socketIds) {
        const socket = this.deps.io.sockets.sockets.get(socketId);
        if (!socket) continue;
        const view = buildRoomView(
          room,
          participant,
          game,
          playerCount,
          now,
        );
        socket.emit(SERVER_EVENTS.state, view);
      }
    }
  }

  snapshot(room: Room): ReturnType<typeof toSnapshot> {
    return toSnapshot(room, this.deps.rooms.playerCount(room));
  }

  viewer(participant: Participant) {
    return toViewer(participant);
  }

  startGame(room: Room): void {
    if (room.status !== "lobby") {
      throw new AppError("ALREADY_STARTED", "This room already started a game");
    }
    if (!room.gameId) {
      throw new AppError("GAME_NOT_FOUND", "Select a game first");
    }
    const game = this.deps.registry.get(room.gameId);
    if (!game) {
      throw new AppError("GAME_NOT_FOUND", "That game is not available");
    }
    const players = this.playersOf(room);
    if (players.length < game.minPlayers) {
      throw new AppError(
        "NOT_ENOUGH_PLAYERS",
        `${game.name} needs at least ${game.minPlayers} player${game.minPlayers === 1 ? "" : "s"}`,
      );
    }
    const context = this.contextFor(room, game);
    const state = game.createInitialState({ ...context, players });
    room.game = {
      gameId: game.id,
      state,
      startedAt: this.now(),
    };
    room.status = "playing";
    this.deps.rooms.touch(room);
    void this.deps.accounts?.recordMetric("game_started").catch(() => {});
    this.broadcast(room);
  }

  submitAnswer(
    room: Room,
    participant: Participant,
    action: { round: number; choiceIndex: number },
  ): void {
    this.submitAction(room, participant, {
      type: "answer",
      payload: { round: action.round, choiceIndex: action.choiceIndex },
    });
  }

  /** One validated entry point for every game action. */
  submitAction(
    room: Room,
    participant: Participant,
    incoming: { type: string; payload?: Record<string, unknown> },
  ): void {
    if (room.status !== "playing") {
      throw new AppError("WRONG_PHASE", "No game is running");
    }
    if (!participant.roles.has("player")) {
      throw new AppError("NOT_IN_ROOM", "This device is a display, not a player");
    }
    const game = this.gameFor(room);
    if (!game || !room.game) {
      throw new AppError("WRONG_PHASE", "No game is running");
    }
    const context = this.contextFor(room, game);
    const state = room.game.state;
    const action = {
      ...(incoming.payload ?? {}),
      type: incoming.type,
      playerId: participant.id,
    };
    const validation = game.validateAction(state, action, context);
    if (!validation.ok) {
      throw new AppError(
        (validation.code as AppError["code"]) ?? "WRONG_PHASE",
        validation.error ?? "That action is not allowed",
      );
    }
    const result = game.handleAction(state, action, context);
    room.game.state = result.state;
    if (game.isFinished(result.state)) {
      room.status = "finished";
      this.recordResults(room, game, result.state);
    }
    this.deps.rooms.touch(room);
    this.broadcast(room);
  }

  rematch(room: Room): void {
    if (room.status !== "finished") {
      throw new AppError("WRONG_PHASE", "The game is still running");
    }
    room.status = "lobby";
    this.startGame(room);
  }

  /** Advance every running game. Called by the server clock. */
  tickRooms(): Room[] {
    const changed: Room[] = [];
    const now = this.now();
    for (const room of this.deps.rooms.activeRooms()) {
      if (room.status !== "playing" || !room.game) continue;
      const game = this.gameFor(room);
      if (!game?.tick) continue;
      const before = room.game.state;
      const result = game.tick(before, {
        roomCode: room.code,
        players: this.playersOf(room),
        settings: room.settings,
        now,
        random: this.random,
      });
      if (result.state === before) continue;
      room.game.state = result.state;
      if (game.isFinished(result.state)) {
        room.status = "finished";
        this.deps.rooms.touch(room);
        this.recordResults(room, game, result.state);
        void this.deps.accounts?.recordMetric("game_finished").catch(() => {});
      }
      changed.push(room);
      this.broadcast(room);
    }
    return changed;
  }

  /** Persist finished game scores for signed-in players. */
  private recordResults(
    room: Room,
    game: AnyGameDefinition,
    state: unknown,
  ): void {
    const accounts = this.deps.accounts;
    if (!accounts || !room.gameId) return;
    const results = game.getResults(state, {
      roomCode: room.code,
      players: this.playersOf(room),
      settings: room.settings,
      now: this.now(),
      random: this.random,
    });
    for (const entry of results.ranking) {
      void accounts.recordResult(entry.playerId, room.gameId, entry.score, this.now()).catch(() => {});
    }
  }
}

export type { GamePayload };
