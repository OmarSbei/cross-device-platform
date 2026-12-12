/**
 * The reusable game contract.
 *
 * A game never talks to sockets, rooms or timers directly. It receives a
 * state and an action, validates it, and returns a new state. The server owns
 * the clock and the transport, so the same engine can run on the backend
 * (authoritative multiplayer) and on a phone (offline solo play).
 */
import type {
  GameCategory,
  GameCatalogEntry,
  RoomMode,
} from "@tessera/contracts";
import type { z } from "zod";

export interface GamePlayer {
  id: string;
  name: string;
  avatar: string;
}

export interface GameContext {
  roomCode: string;
  players: GamePlayer[];
  settings: Record<string, unknown>;
  now: number;
  random: () => number;
}

export interface GameResultEntry {
  playerId: string;
  name: string;
  avatar: string;
  score: number;
  rank: number;
}

export interface GameResults {
  ranking: GameResultEntry[];
  winnerIds: string[];
  endedAt: number;
}

export interface ValidationResult {
  ok: boolean;
  error?: string;
  code?: string;
}

export interface GameEvent {
  type: string;
  payload?: Record<string, unknown>;
}

export interface ActionResult<TState> {
  state: TState;
  events?: GameEvent[];
}

export interface GameDefinition<
  TState = unknown,
  TAction = unknown,
  TDisplay = unknown,
  TController = unknown,
> {
  id: string;
  name: string;
  tagline: string;
  description: string;
  category: GameCategory;
  modes: RoomMode[];
  minPlayers: number;
  maxPlayers: number;
  estimatedMinutes: number;
  rules: string[];
  accent: string;
  image?: string;
  tags: string[];
  /** Optional settings validation; the server rejects invalid settings. */
  settingsSchema?: z.ZodTypeAny;
  createInitialState(context: GameContext): TState;
  validateAction(
    state: TState,
    action: TAction,
    context: GameContext,
  ): ValidationResult;
  handleAction(
    state: TState,
    action: TAction,
    context: GameContext,
  ): ActionResult<TState>;
  /** Advance timers. Called by the host clock at a fixed interval. */
  tick?(state: TState, context: GameContext): ActionResult<TState>;
  isFinished(state: TState): boolean;
  getDisplayState(state: TState, context: GameContext): TDisplay;
  getControllerState(
    state: TState,
    playerId: string,
    context: GameContext,
  ): TController;
  getResults(state: TState, context: GameContext): GameResults;
}

/** Type-erased game, used by the registry. */
export type AnyGameDefinition = GameDefinition<any, any, any, any>;

export interface GameRegistry {
  get(id: string): AnyGameDefinition | undefined;
  list(): AnyGameDefinition[];
  catalog(): GameCatalogEntry[];
  has(id: string): boolean;
}

export function createGameRegistry(games: AnyGameDefinition[]): GameRegistry {
  const byId = new Map<string, AnyGameDefinition>();
  for (const game of games) {
    if (byId.has(game.id)) {
      throw new Error(`Duplicate game id: ${game.id}`);
    }
    byId.set(game.id, game);
  }

  const catalog = games.map<GameCatalogEntry>((game) => ({
    id: game.id,
    name: game.name,
    tagline: game.tagline,
    description: game.description,
    category: game.category,
    minPlayers: game.minPlayers,
    maxPlayers: game.maxPlayers,
    estimatedMinutes: game.estimatedMinutes,
    modes: game.modes,
    rules: game.rules,
    accent: game.accent,
    image: game.image,
    playable: true,
    tags: game.tags,
  }));

  return {
    get: (id) => byId.get(id),
    list: () => [...games],
    catalog: () => catalog.map((entry) => ({ ...entry })),
    has: (id) => byId.has(id),
  };
}

/** Deterministic shuffle that accepts an injected random source. */
export function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const a = copy[i];
    const b = copy[j];
    if (a === undefined || b === undefined) continue;
    copy[i] = b;
    copy[j] = a;
  }
  return copy;
}

/** Rank players by score, sharing ranks on ties. */
export function rankPlayers(
  players: Array<{ id: string; name: string; avatar: string; score: number }>,
): GameResultEntry[] {
  const sorted = [...players].sort((a, b) => b.score - a.score);
  let lastScore: number | null = null;
  let lastRank = 0;
  return sorted.map((player, index) => {
    const rank = lastScore === player.score ? lastRank : index + 1;
    lastScore = player.score;
    lastRank = rank;
    return {
      playerId: player.id,
      name: player.name,
      avatar: player.avatar,
      score: player.score,
      rank,
    };
  });
}

/** Compact monotonic id helper for game-side entities. */
export function shortId(random: () => number, length = 8): string {
  const alphabet = "abcdefghijklmnopqrstuvwxyz0123456789";
  let out = "";
  for (let i = 0; i < length; i += 1) {
    out += alphabet[Math.floor(random() * alphabet.length)] ?? "0";
  }
  return out;
}
