import { z } from "zod";
import {
  rankPlayers,
  shuffled,
  type GameContext,
  type GameDefinition,
  type GameResults,
} from "@tessera/game-engine";
import {
  ROLE_HINTS,
  ROLE_LABELS,
  type LogEntry,
  type NightResult,
  type SeerNote,
  type VoteResult,
  type WolvesAction,
  type WolvesControllerState,
  type WolvesDisplayState,
  type WolvesPhase,
  type WolvesRole,
  type WolvesState,
  type WolvesTeam,
} from "./types";

export const WOLVES_GAME_ID = "wolves-classic";
export const NIGHT_MS = 45_000;
export const DAWN_MS = 6_000;
export const VOTE_MS = 30_000;

export const wolvesSettingsSchema = z
  .object({
    discussionSeconds: z.number().int().min(20).max(180).optional(),
  })
  .default({});

export function wolvesSettings(settings: Record<string, unknown>): {
  discussionSeconds: number;
} {
  const parsed = wolvesSettingsSchema.safeParse(settings);
  return { discussionSeconds: parsed.success ? (parsed.data.discussionSeconds ?? 60) : 60 };
}

function wolfCountFor(players: number): number {
  if (players >= 10) return 3;
  if (players >= 8) return 2;
  return 1;
}

function assignRoles(
  players: GameContext["players"],
  random: () => number,
): WolvesState["roster"] {
  const wolves = wolfCountFor(players.length);
  const roles: WolvesRole[] = [
    ...Array.from({ length: wolves }, () => "werewolf" as const),
    "seer",
    "doctor",
    ...Array.from({ length: Math.max(0, players.length - wolves - 2) }, () => "villager" as const),
  ];
  const shuffledRoles = shuffled(roles, random);
  return players.map((player, index) => ({
    ...player,
    role: shuffledRoles[index] ?? "villager",
    alive: true,
  }));
}

function log(state: WolvesState, text: string, now: number): LogEntry[] {
  return [...state.log, { at: now, text }].slice(-14);
}

function aliveOf(state: WolvesState, role?: WolvesRole) {
  return state.roster.filter((player) => player.alive && (!role || player.role === role));
}

function checkWinner(state: WolvesState): WolvesTeam | null {
  const wolves = aliveOf(state, "werewolf").length;
  const others = state.roster.filter((p) => p.alive && p.role !== "werewolf").length;
  if (wolves === 0) return "village";
  if (wolves >= others) return "wolves";
  return null;
}

function majority(votes: Record<string, string>): string | null {
  const counts = new Map<string, number>();
  for (const target of Object.values(votes)) {
    counts.set(target, (counts.get(target) ?? 0) + 1);
  }
  let best: string | null = null;
  let bestCount = 0;
  let tied = false;
  for (const [target, count] of counts) {
    if (count > bestCount) {
      best = target;
      bestCount = count;
      tied = false;
    } else if (count === bestCount) {
      tied = true;
    }
  }
  return tied ? null : best;
}

function startNight(state: WolvesState, round: number, now: number): WolvesState {
  return {
    ...state,
    phase: "night",
    round,
    phaseEndsAt: now + NIGHT_MS,
    wolfVotes: {},
    doctorTargetId: null,
    seerTargetId: null,
    dayVotes: {},
    lastVote: null,
    log: log(state, `Night ${round}. The village sleeps.`, now),
  };
}

function resolveNight(state: WolvesState, now: number): WolvesState {
  const targetId = majority(state.wolfVotes);
  const target = targetId ? state.roster.find((p) => p.id === targetId) : null;
  const saved = Boolean(targetId && state.doctorTargetId === targetId);
  let next: WolvesState = {
    ...state,
    phase: "dawn",
    phaseEndsAt: now + DAWN_MS,
    lastNight: {
      victimId: targetId,
      victimName: target?.name ?? null,
      saved,
    } satisfies NightResult,
  };
  if (!target) {
    next = { ...next, log: log(next, "The wolves did not choose a victim.", now) };
  } else if (saved) {
    next = {
      ...next,
      log: log(next, `${target.name} was attacked, but the doctor saved them.`, now),
    };
  } else {
    next = {
      ...next,
      roster: next.roster.map((player) =>
        player.id === target.id ? { ...player, alive: false } : player,
      ),
    };
    next = { ...next, log: log(next, `${target.name} was found by the wolves.`, now) };
  }
  return next;
}

function finish(state: WolvesState, winner: WolvesTeam, now: number): WolvesState {
  return {
    ...state,
    phase: "finished",
    winner,
    phaseEndsAt: now,
    endedAt: now,
    log: log(
      state,
      winner === "wolves" ? "The werewolves win." : "The village wins.",
      now,
    ),
  };
}

function afterNight(state: WolvesState, now: number): WolvesState {
  const winner = checkWinner(state);
  if (winner) return finish(state, winner, now);
  return {
    ...state,
    phase: "discussion",
    phaseEndsAt: now + state.settings.discussionSeconds * 1000,
    log: log(state, "Day breaks. Discuss who looks suspicious.", now),
  };
}

function resolveVote(state: WolvesState, now: number): WolvesState {
  const eliminatedId = majority(state.dayVotes);
  const eliminated = eliminatedId
    ? state.roster.find((player) => player.id === eliminatedId)
    : null;
  const tied = !eliminatedId && Object.keys(state.dayVotes).length > 0;
  let next: WolvesState = {
    ...state,
    phase: "discussion",
    lastVote: {
      eliminatedId,
      name: eliminated?.name ?? null,
      role: eliminated?.role ?? null,
      tied,
    } satisfies VoteResult,
  };
  if (!eliminated) {
    next = {
      ...next,
      log: log(
        next,
        tied ? "The village vote was tied. Nobody left." : "Nobody was voted out.",
        now,
      ),
    };
  } else {
    next = {
      ...next,
      roster: next.roster.map((player) =>
        player.id === eliminated.id ? { ...player, alive: false } : player,
      ),
      log: log(
        next,
        `${eliminated.name} was voted out. They were a ${ROLE_LABELS[eliminated.role]}.`,
        now,
      ),
    };
  }
  const winner = checkWinner(next);
  if (winner) return finish(next, winner, now);
  return startNight(next, next.round + 1, now);
}

function resultsOf(state: WolvesState): GameResults {
  const ranking = rankPlayers(
    state.roster.map((player) => ({
      id: player.id,
      name: player.name,
      avatar: player.avatar,
      score:
        state.winner && player.role === "werewolf"
          ? state.winner === "wolves"
            ? 1500
            : 500
          : state.winner === "village"
            ? 1500
            : 500,
    })),
  );
  return {
    ranking,
    winnerIds: state.winner
      ? state.roster
          .filter((player) =>
            state.winner === "wolves"
              ? player.role === "werewolf"
              : player.role !== "werewolf",
          )
          .map((player) => player.id)
      : [],
    endedAt: state.endedAt ?? Date.now(),
  };
}

function targetsFor(state: WolvesState, player: WolvesState["roster"][number]) {
  if (state.phase === "vote") {
    return aliveOf(state).filter((target) => target.id !== player.id);
  }
  if (state.phase !== "night") return [];
  if (player.role === "werewolf") {
    return aliveOf(state).filter((target) => target.role !== "werewolf");
  }
  if (player.role === "seer") {
    return aliveOf(state).filter((target) => target.id !== player.id);
  }
  if (player.role === "doctor") return aliveOf(state);
  return [];
}

export const wolvesGame: GameDefinition<
  WolvesState,
  WolvesAction,
  WolvesDisplayState,
  WolvesControllerState
> = {
  id: WOLVES_GAME_ID,
  name: "Wolves at Dusk",
  tagline: "Trust nobody after dark.",
  description:
    "A social deduction game for a shared screen and private phones. Some players are secretly werewolves, the village must find them, and every night brings one more loss.",
  category: "party",
  modes: ["screen", "mobile"],
  minPlayers: 5,
  maxPlayers: 12,
  estimatedMinutes: 12,
  rules: [
    "Everyone receives a secret role on their phone.",
    "Werewolves choose a victim each night. The doctor may save one player.",
    "The seer inspects one player each night and learns their role.",
    "By day, the village discusses and votes out one suspect.",
    "The village wins when every werewolf is gone. The wolves win when they match the rest.",
  ],
  accent: "#ff5c7a",
  image: "/games/wolves-at-dusk.jpg",
  tags: ["deduction", "party", "social"],
  settingsSchema: wolvesSettingsSchema,

  createInitialState(context: GameContext): WolvesState {
    const now = context.now;
    const settings = wolvesSettings(context.settings);
    const roster = assignRoles(context.players, context.random);
    return {
      phase: "night",
      round: 1,
      phaseEndsAt: now + NIGHT_MS,
      roster,
      wolfVotes: {},
      doctorTargetId: null,
      seerTargetId: null,
      seerNotes: [],
      lastNight: null,
      dayVotes: {},
      lastVote: null,
      log: [{ at: now, text: "Night 1. The village sleeps.", }],
      winner: null,
      endedAt: null,
      settings,
    };
  },

  validateAction(state, action, context) {
    if (state.phase !== "night" && state.phase !== "vote") {
      return { ok: false, error: "Wait for the next phase", code: "WRONG_PHASE" };
    }
    const player = state.roster.find((entry) => entry.id === action.playerId);
    if (!player) return { ok: false, error: "You are not in this game", code: "NOT_IN_ROOM" };
    if (!player.alive) return { ok: false, error: "You are out of the game", code: "WRONG_PHASE" };
    if (state.phase === "night" && action.type !== "night") {
      return { ok: false, error: "Wait for the village vote", code: "WRONG_PHASE" };
    }
    if (state.phase === "vote" && action.type !== "vote") {
      return { ok: false, error: "The village is voting", code: "WRONG_PHASE" };
    }
    if (state.phase === "night" && player.role === "villager") {
      return { ok: false, error: "You have no night action", code: "WRONG_PHASE" };
    }
    const allowed = targetsFor(state, player);
    if (!allowed.some((target) => target.id === action.targetId)) {
      return { ok: false, error: "That player is not a valid target", code: "INVALID_PAYLOAD" };
    }
    if (state.phase === "vote" && action.targetId === player.id) {
      return { ok: false, error: "You cannot vote for yourself", code: "INVALID_PAYLOAD" };
    }
    return { ok: true };
  },

  handleAction(state, action, context) {
    const player = state.roster.find((entry) => entry.id === action.playerId);
    if (!player) return { state };
    if (state.phase === "vote") {
      return {
        state: {
          ...state,
          dayVotes: { ...state.dayVotes, [player.id]: action.targetId },
        },
      };
    }
    if (player.role === "werewolf") {
      return {
        state: {
          ...state,
          wolfVotes: { ...state.wolfVotes, [player.id]: action.targetId },
        },
      };
    }
    if (player.role === "seer") {
      const target = state.roster.find((entry) => entry.id === action.targetId);
      if (!target) return { state };
      const note: SeerNote = {
        targetId: target.id,
        name: target.name,
        role: target.role,
        round: state.round,
      };
      return {
        state: {
          ...state,
          seerTargetId: action.targetId,
          seerNotes: [
            ...state.seerNotes.filter((entry) => entry.targetId !== target.id),
            note,
          ],
        },
      };
    }
    if (player.role === "doctor") {
      return {
        state: {
          ...state,
          doctorTargetId: action.targetId,
          log: log(state, `The doctor chose to protect someone.`, context.now),
        },
      };
    }
    return { state };
  },

  tick(state, context) {
    const now = context.now;
    if (now < state.phaseEndsAt) return { state };
    if (state.phase === "night") {
      return { state: resolveNight(state, now) };
    }
    if (state.phase === "dawn") {
      return { state: afterNight(state, now) };
    }
    if (state.phase === "discussion") {
      return {
        state: {
          ...state,
          phase: "vote",
          phaseEndsAt: now + VOTE_MS,
          log: log(state, "Vote now. Who is a werewolf?", now),
        },
      };
    }
    if (state.phase === "vote") {
      return { state: resolveVote(state, now) };
    }
    return { state };
  },

  isFinished(state) {
    return state.phase === "finished";
  },

  getDisplayState(state): WolvesDisplayState {
    const revealRoles = state.phase === "finished";
    return {
      phase: state.phase,
      round: state.round,
      phaseEndsAt: state.phaseEndsAt,
      alive: state.roster.map((player) => ({
        id: player.id,
        name: player.name,
        avatar: player.avatar,
        alive: player.alive,
        ...(revealRoles ? { role: player.role } : {}),
      })),
      playerCount: state.roster.length,
      aliveCount: state.roster.filter((player) => player.alive).length,
      lastNight: state.lastNight,
      lastVote: state.lastVote,
      log: state.log.slice(-6),
      winner: state.winner,
      ...(state.phase === "finished" ? { results: resultsOf(state) } : {}),
    };
  },

  getControllerState(state, playerId): WolvesControllerState {
    const player = state.roster.find((entry) => entry.id === playerId);
    const role: WolvesRole = player?.role ?? "villager";
    const targets = player ? targetsFor(state, player) : [];
    const hasActed =
      state.phase === "vote"
        ? Boolean(player && state.dayVotes[player.id])
        : role === "werewolf"
          ? Boolean(player && state.wolfVotes[player.id])
          : role === "seer"
            ? Boolean(state.seerTargetId)
            : role === "doctor"
              ? Boolean(state.doctorTargetId)
              : false;
    const myTargetId =
      state.phase === "vote"
        ? (player && state.dayVotes[player.id]) ?? null
        : role === "werewolf"
          ? (player && state.wolfVotes[player.id]) ?? null
          : role === "seer"
            ? state.seerTargetId
            : role === "doctor"
              ? state.doctorTargetId
              : null;
    return {
      phase: state.phase,
      round: state.round,
      phaseEndsAt: state.phaseEndsAt,
      role,
      roleLabel: ROLE_LABELS[role],
      hint: ROLE_HINTS[role],
      alive: Boolean(player?.alive),
      teammates: state.roster
        .filter((entry) => entry.role === "werewolf" && entry.id !== playerId)
        .map((entry) => ({ id: entry.id, name: entry.name })),
      notes: state.seerNotes,
      targets: targets.map((target) => ({
        id: target.id,
        name: target.name,
        avatar: target.avatar,
      })),
      actionKind:
        state.phase === "vote" ? "vote" : state.phase === "night" && role !== "villager" ? "night" : null,
      hasActed,
      myTargetId,
      lastNight: state.lastNight,
      lastVote: state.lastVote,
      log: state.log.slice(-6),
      winner: state.winner,
      ...(state.phase === "finished" ? { results: resultsOf(state) } : {}),
    };
  },

  getResults(state): GameResults {
    return resultsOf(state);
  },
};
