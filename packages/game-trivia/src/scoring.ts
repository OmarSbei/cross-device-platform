import type { TriviaDifficulty } from "./types";

export interface ScoringConfig {
  base: number;
  speedBonusMax: number;
  streakBonus: number;
  streakBonusCap: number;
  difficultyMultiplier: Record<TriviaDifficulty, number>;
}

export const DEFAULT_SCORING: ScoringConfig = {
  base: 1000,
  speedBonusMax: 500,
  streakBonus: 100,
  streakBonusCap: 3,
  difficultyMultiplier: { easy: 1, medium: 1.25, hard: 1.5 },
};

export interface PointsInput {
  correct: boolean;
  difficulty: TriviaDifficulty;
  /** 0 (deadline) to 1 (answered instantly). */
  timeRatio: number;
  /** Consecutive correct answers before this one. */
  streak: number;
  config?: ScoringConfig;
}

/**
 * Server-side scoring. Clients never send points, only a choice index.
 */
export function computePoints({
  correct,
  difficulty,
  timeRatio,
  streak,
  config = DEFAULT_SCORING,
}: PointsInput): number {
  if (!correct) return 0;
  const multiplier = config.difficultyMultiplier[difficulty];
  const safeRatio = Math.max(0, Math.min(1, timeRatio));
  const speedBonus = Math.round(config.speedBonusMax * safeRatio * multiplier);
  const streakBonus =
    Math.min(streak, config.streakBonusCap) * config.streakBonus;
  return Math.round(config.base * multiplier) + speedBonus + streakBonus;
}
