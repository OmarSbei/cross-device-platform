import type { GamePlayer, GameResults } from "@tessera/game-engine";

export type TriviaCategory =
  | "general"
  | "science"
  | "technology"
  | "geography"
  | "history"
  | "sports"
  | "entertainment"
  | "nature"
  | "mathematics";

export type TriviaDifficulty = "easy" | "medium" | "hard";

export interface TriviaQuestion {
  id: string;
  text: string;
  category: TriviaCategory;
  difficulty: TriviaDifficulty;
  choices: string[];
  correctIndex: number;
  explanation: string;
  imageUrl?: string;
}

export const CATEGORY_LABELS: Record<TriviaCategory, string> = {
  general: "General knowledge",
  science: "Science",
  technology: "Technology",
  geography: "Geography",
  history: "History",
  sports: "Sports",
  entertainment: "Entertainment",
  nature: "Nature",
  mathematics: "Mathematics",
};

export const DIFFICULTY_LABELS: Record<TriviaDifficulty, string> = {
  easy: "Easy",
  medium: "Medium",
  hard: "Hard",
};

export interface TriviaSettings {
  rounds: number;
  secondsPerQuestion: number;
  categories: TriviaCategory[];
}

export interface TriviaAnswerRecord {
  choiceIndex: number;
  submittedAt: number;
  correct: boolean;
  points: number;
  timeRatio: number;
}

export interface TriviaRoundAnswer {
  playerId: string;
  name: string;
  avatar: string;
  choiceIndex: number | null;
  correct: boolean;
  points: number;
  score: number;
  streak: number;
}

export interface TriviaRoundResult {
  round: number;
  correctIndex: number;
  explanation: string;
  answers: TriviaRoundAnswer[];
  fastestPlayerId: string | null;
}

export type TriviaPhase = "question" | "reveal" | "finished";

export interface TriviaState {
  phase: TriviaPhase;
  round: number;
  totalRounds: number;
  secondsPerQuestion: number;
  roundStartedAt: number;
  roundEndsAt: number;
  phaseEndsAt: number;
  questions: TriviaQuestion[];
  answers: Record<string, TriviaAnswerRecord>;
  scores: Record<string, number>;
  streaks: Record<string, number>;
  roster: GamePlayer[];
  lastRound: TriviaRoundResult | null;
  endedAt: number | null;
}

export interface TriviaAnswerAction {
  type: "answer";
  playerId: string;
  round: number;
  choiceIndex: number;
}

/* -------------------------- projections --------------------------- */

export interface TriviaDisplayQuestion {
  index: number;
  total: number;
  text: string;
  category: TriviaCategory;
  categoryLabel: string;
  difficulty: TriviaDifficulty;
  choices: string[];
  imageUrl?: string;
}

export interface TriviaDisplayState {
  phase: TriviaPhase;
  round: number;
  totalRounds: number;
  roundStartedAt: number;
  phaseEndsAt: number;
  question: TriviaDisplayQuestion | null;
  answersCount: number;
  playerCount: number;
  /** Only present after the answer period closes. */
  correctIndex?: number;
  explanation?: string;
  lastRound?: TriviaRoundResult;
  leaderboard: Array<{
    playerId: string;
    name: string;
    avatar: string;
    score: number;
    rank: number;
  }>;
  results?: GameResults;
}

export interface TriviaControllerState {
  phase: TriviaPhase;
  round: number;
  totalRounds: number;
  phaseEndsAt: number;
  secondsPerQuestion: number;
  question: TriviaDisplayQuestion | null;
  hasAnswered: boolean;
  myChoice: number | null;
  pointsGained: number | null;
  isCorrect: boolean | null;
  myScore: number;
  myStreak: number;
  rank: number;
  totalPlayers: number;
  correctIndex?: number;
  explanation?: string;
  leaderboard: Array<{
    playerId: string;
    name: string;
    avatar: string;
    score: number;
    rank: number;
  }>;
  results?: GameResults;
}
