import { triviaGame } from "./engine";
import type { AnyGameDefinition } from "@tessera/game-engine";

export function triviaVariant(
  overrides: Partial<AnyGameDefinition> & { id: string; name: string },
): AnyGameDefinition {
  return { ...triviaGame, ...overrides } as AnyGameDefinition;
}