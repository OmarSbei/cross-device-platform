import type { GameCatalogEntry } from "@tessera/contracts";
import { createGameRegistry, type AnyGameDefinition } from "@tessera/game-engine";
import { triviaGame } from "@tessera/game-trivia";
import { guessGame } from "@tessera/game-guess";
import { wolvesGame } from "@tessera/game-wolves";

/**
 * Games that are announced but not implemented yet. They appear in the
 * library as "coming soon" and cannot be started, so no button lies.
 */
export const UPCOMING_GAMES: GameCatalogEntry[] = [
  {
    id: "draw-and-guess",
    name: "Draw & Guess",
    tagline: "Sketch it. Shout it.",
    description:
      "One player draws on their phone while the drawing appears on the shared screen and everyone else guesses.",
    category: "drawing",
    minPlayers: 3,
    maxPlayers: 10,
    estimatedMinutes: 12,
    modes: ["screen", "mobile"],
    rules: [],
    accent: "#ff7a5c",
    playable: false,
    tags: ["drawing", "team", "party"],
  },
  {
    id: "word-rush",
    name: "Word Rush",
    tagline: "Think fast, type faster.",
    description:
      "The screen shows a category. Players race to submit as many valid words as possible before the clock ends.",
    category: "words",
    minPlayers: 2,
    maxPlayers: 12,
    estimatedMinutes: 8,
    modes: ["screen", "mobile"],
    rules: [],
    accent: "#57c6ff",
    playable: false,
    tags: ["words", "fast", "competitive"],
  },
  {
    id: "who-am-i",
    name: "Who Am I?",
    tagline: "Ask. Guess. Win.",
    description:
      "Each phone holds a secret identity. Ask yes-or-no questions and work out who you are.",
    category: "party",
    minPlayers: 2,
    maxPlayers: 8,
    estimatedMinutes: 10,
    modes: ["mobile", "screen"],
    rules: [],
    accent: "#ffc857",
    playable: false,
    tags: ["deduction", "party"],
  },
  {
    id: "quick-reaction",
    name: "Quick Reaction",
    tagline: "Tap when the light turns.",
    description:
      "A reflex battle for up to twelve phones. Early taps fail, fast taps win.",
    category: "casual",
    minPlayers: 2,
    maxPlayers: 12,
    estimatedMinutes: 3,
    modes: ["screen", "mobile"],
    rules: [],
    accent: "#3ddc97",
    playable: false,
    tags: ["reflex", "fast", "party"],
  },
  {
    id: "memory-challenge",
    name: "Memory Challenge",
    tagline: "Hold the pattern.",
    description:
      "Watch the pattern on the big screen, then repeat it on your phone. Sequences grow every round.",
    category: "family",
    minPlayers: 1,
    maxPlayers: 8,
    estimatedMinutes: 5,
    modes: ["screen", "mobile", "solo"],
    rules: [],
    accent: "#c9f95b",
    playable: false,
    tags: ["memory", "family", "solo"],
  },
  {
    id: "logic-battle",
    name: "Logic Battle",
    tagline: "Speed meets deduction.",
    description:
      "Head-to-head logic puzzles with a shared clock and a live scoreboard.",
    category: "logic",
    minPlayers: 1,
    maxPlayers: 10,
    estimatedMinutes: 9,
    modes: ["screen", "mobile", "solo"],
    rules: [],
    accent: "#6e5bff",
    playable: false,
    tags: ["logic", "puzzle", "solo"],
  },
];

const implementations: AnyGameDefinition[] = [triviaGame, guessGame, wolvesGame];

export const gameRegistry = createGameRegistry(implementations);

export function catalogWithUpcoming(): GameCatalogEntry[] {
  return [...gameRegistry.catalog(), ...UPCOMING_GAMES];
}
