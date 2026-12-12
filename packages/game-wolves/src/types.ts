import type { GamePlayer, GameResults } from "@tessera/game-engine";

export type WolvesRole = "werewolf" | "seer" | "doctor" | "villager";
export type WolvesPhase = "night" | "dawn" | "discussion" | "vote" | "finished";
export type WolvesTeam = "wolves" | "village";

export const ROLE_LABELS: Record<WolvesRole, string> = {
  werewolf: "Werewolf",
  seer: "Seer",
  doctor: "Doctor",
  villager: "Villager",
};

export const ROLE_HINTS: Record<WolvesRole, string> = {
  werewolf: "Choose one player to attack. Do not let the village find you.",
  seer: "Choose one player to inspect. Only you see the result.",
  doctor: "Choose one player to protect tonight. You may protect yourself.",
  villager: "Sleep. In the morning, find the werewolves.",
};

export interface WolvesPlayer extends GamePlayer {
  role: WolvesRole;
  alive: boolean;
}

export interface WolvesSettings {
  discussionSeconds: number;
}

export interface NightResult {
  victimId: string | null;
  victimName: string | null;
  saved: boolean;
}

export interface VoteResult {
  eliminatedId: string | null;
  name: string | null;
  role: WolvesRole | null;
  tied: boolean;
}

export interface SeerNote {
  targetId: string;
  name: string;
  role: WolvesRole;
  round: number;
}

export interface LogEntry {
  at: number;
  text: string;
}

export interface WolvesState {
  phase: WolvesPhase;
  round: number;
  phaseEndsAt: number;
  roster: WolvesPlayer[];
  wolfVotes: Record<string, string>;
  doctorTargetId: string | null;
  seerTargetId: string | null;
  seerNotes: SeerNote[];
  lastNight: NightResult | null;
  dayVotes: Record<string, string>;
  lastVote: VoteResult | null;
  log: LogEntry[];
  winner: WolvesTeam | null;
  endedAt: number | null;
  settings: WolvesSettings;
}

export interface WolvesAction {
  type: "night" | "vote";
  playerId: string;
  targetId: string;
}

export interface WolvesDisplayState {
  phase: WolvesPhase;
  round: number;
  phaseEndsAt: number;
  alive: Array<{
    id: string;
    name: string;
    avatar: string;
    alive: boolean;
    role?: WolvesRole;
  }>;
  playerCount: number;
  aliveCount: number;
  lastNight: NightResult | null;
  lastVote: VoteResult | null;
  log: LogEntry[];
  winner: WolvesTeam | null;
  results?: GameResults;
}

export interface WolvesControllerState {
  phase: WolvesPhase;
  round: number;
  phaseEndsAt: number;
  role: WolvesRole;
  roleLabel: string;
  hint: string;
  alive: boolean;
  teammates: Array<{ id: string; name: string }>;
  notes: SeerNote[];
  targets: Array<{ id: string; name: string; avatar: string }>;
  actionKind: "night" | "vote" | null;
  hasActed: boolean;
  myTargetId: string | null;
  lastNight: NightResult | null;
  lastVote: VoteResult | null;
  log: LogEntry[];
  winner: WolvesTeam | null;
  results?: GameResults;
}
