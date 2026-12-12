import type { GamePlayer, GameResults } from "@tessera/game-engine";

export interface GuessQuestion {
  id: string;
  text: string;
  choices: string[];
  correctIndex: number;
  fact: string;
}

export interface GuessSettings {
  rounds: number;
  seconds: number;
}

export interface GuessAnswer {
  choiceIndex: number;
  submittedAt: number;
  correct: boolean;
  points: number;
}

export type GuessPhase = "question" | "reveal" | "finished";

export interface GuessWinner {
  playerId: string;
  name: string;
  avatar: string;
  submittedAt: number;
}

export interface GuessReveal {
  round: number;
  correctIndex: number;
  fact: string;
  winners: GuessWinner[];
  answers: Array<{
    playerId: string;
    name: string;
    avatar: string;
    choiceIndex: number | null;
    correct: boolean;
    points: number;
  }>;
}

export interface GuessState {
  phase: GuessPhase;
  round: number;
  totalRounds: number;
  seconds: number;
  roundStartedAt: number;
  roundEndsAt: number;
  phaseEndsAt: number;
  questions: GuessQuestion[];
  answers: Record<string, GuessAnswer>;
  scores: Record<string, number>;
  roster: GamePlayer[];
  lastReveal: GuessReveal | null;
  endedAt: number | null;
}

export interface GuessAction {
  type: "answer";
  playerId: string;
  round: number;
  choiceIndex: number;
}

export interface GuessDisplayState {
  phase: GuessPhase;
  round: number;
  totalRounds: number;
  roundStartedAt: number;
  phaseEndsAt: number;
  question: {
    index: number;
    total: number;
    text: string;
    choices: string[];
  } | null;
  answersCount: number;
  playerCount: number;
  /** Only after the countdown ends. */
  correctIndex?: number;
  fact?: string;
  winners?: string[];
  lastReveal?: GuessReveal;
  leaderboard: Array<{
    playerId: string;
    name: string;
    avatar: string;
    score: number;
    rank: number;
  }>;
  results?: GameResults;
}

export interface GuessControllerState {
  phase: GuessPhase;
  round: number;
  totalRounds: number;
  phaseEndsAt: number;
  seconds: number;
  question: {
    index: number;
    total: number;
    text: string;
    choices: string[];
  } | null;
  hasAnswered: boolean;
  myChoice: number | null;
  isCorrect: boolean | null;
  pointsGained: number | null;
  myScore: number;
  rank: number;
  totalPlayers: number;
  correctIndex?: number;
  fact?: string;
  winners?: string[];
  leaderboard: Array<{
    playerId: string;
    name: string;
    avatar: string;
    score: number;
    rank: number;
  }>;
  results?: GameResults;
}
