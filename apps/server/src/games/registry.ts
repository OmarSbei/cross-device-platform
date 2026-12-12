import type { GameCatalogEntry } from "@tessera/contracts";
import { createGameRegistry, type AnyGameDefinition } from "@tessera/game-engine";
import { triviaGame } from "@tessera/game-trivia";
import { triviaVariant } from "@tessera/game-trivia/variant";
import { guessGame } from "@tessera/game-guess";
import { wolvesGame } from "@tessera/game-wolves";

/**
 * Games that are announced but not implemented yet. They appear in the
 * library as "coming soon" and cannot be started, so no button lies.
 */
const UPCOMING_META: GameCatalogEntry[] = [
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
    image: "/games/draw-and-guess.jpg",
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
    image: "/games/word-rush.jpg",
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
    image: "/games/who-am-i.jpg",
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
    image: "/games/quick-reaction.jpg",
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
    image: "/games/memory-challenge.jpg",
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
    image: "/games/logic-battle.jpg",
    playable: false,
    tags: ["logic", "puzzle", "solo"],
  },
  {
    id: "charades-showdown",
    name: "Charades Showdown",
    tagline: "Act it out before the clock runs.",
    description:
      "Teams act out words and phrases on their phones while the room guesses. Fast rounds, big laughs.",
    category: "party",
    minPlayers: 4,
    maxPlayers: 12,
    estimatedMinutes: 15,
    modes: ["screen", "mobile"],
    rules: [],
    accent: "#ff8a3d",
    image: "/games/charades-showdown.jpg",
    playable: false,
    tags: ["acting", "teams", "party"],
  },
  {
    id: "pictionary-rush",
    name: "Pictionary Rush",
    tagline: "Draw fast, guess faster.",
    description:
      "One drawer, many guessers, and a shrinking timer. New word every round.",
    category: "drawing",
    minPlayers: 3,
    maxPlayers: 10,
    estimatedMinutes: 12,
    modes: ["screen", "mobile"],
    rules: [],
    accent: "#ff5fa2",
    image: "/games/pictionary-rush.jpg",
    playable: false,
    tags: ["drawing", "fast", "family"],
  },
  {
    id: "codenames-live",
    name: "Codenames Live",
    tagline: "One word. Many guesses.",
    description:
      "Spymasters give single-word clues to guide their team to the right cards on the shared screen.",
    category: "words",
    minPlayers: 4,
    maxPlayers: 10,
    estimatedMinutes: 20,
    modes: ["screen", "mobile"],
    rules: [],
    accent: "#4fd1c5",
    image: "/games/codenames-live.jpg",
    playable: false,
    tags: ["words", "teams", "strategy"],
  },
  {
    id: "spyfall",
    name: "Spyfall",
    tagline: "Find the spy.",
    description:
      "Everyone knows the location except one player. Ask questions and catch the spy before time runs out.",
    category: "party",
    minPlayers: 4,
    maxPlayers: 10,
    estimatedMinutes: 10,
    modes: ["mobile", "screen"],
    rules: [],
    accent: "#a78bfa",
    image: "/games/spyfall.jpg",
    playable: false,
    tags: ["deduction", "social", "party"],
  },
  {
    id: "impostor-hunt",
    name: "Impostor Hunt",
    tagline: "Trust no one.",
    description:
      "Complete quick tasks together while one hidden player tries to blend in. Vote them out.",
    category: "party",
    minPlayers: 4,
    maxPlayers: 12,
    estimatedMinutes: 15,
    modes: ["screen", "mobile"],
    rules: [],
    accent: "#f87171",
    image: "/games/impostor-hunt.jpg",
    playable: false,
    tags: ["social", "deception", "party"],
  },
  {
    id: "survey-showdown",
    name: "Survey Showdown",
    tagline: "Name the top answers.",
    description:
      "Two teams race to name the most popular answers to a survey question. Fast rounds, big laughs.",
    category: "family",
    minPlayers: 2,
    maxPlayers: 10,
    estimatedMinutes: 15,
    modes: ["screen", "mobile"],
    rules: [],
    accent: "#fbbf24",
    image: "/games/survey-showdown.jpg",
    playable: false,
    tags: ["family", "survey", "teams"],
  },
  {
    id: "bingo-night",
    name: "Bingo Night",
    tagline: "Mark, shout, win.",
    description:
      "Classic bingo with a shared screen and personal cards on every phone.",
    category: "casual",
    minPlayers: 2,
    maxPlayers: 20,
    estimatedMinutes: 10,
    modes: ["screen", "mobile"],
    rules: [],
    accent: "#34d399",
    image: "/games/bingo-night.jpg",
    playable: false,
    tags: ["casual", "family", "classic"],
  },
  {
    id: "hangman-duel",
    name: "Hangman Duel",
    tagline: "Guess the word, save the man.",
    description:
      "Two players race to guess the same hidden word. Wrong guesses cost points.",
    category: "words",
    minPlayers: 2,
    maxPlayers: 8,
    estimatedMinutes: 6,
    modes: ["screen", "mobile", "solo"],
    rules: [],
    accent: "#60a5fa",
    image: "/games/hangman-duel.jpg",
    playable: false,
    tags: ["words", "duel", "classic"],
  },
  {
    id: "twenty-questions",
    name: "Twenty Questions",
    tagline: "Ask smart. Guess fast.",
    description:
      "One player thinks of something. Everyone else asks yes-or-no questions to guess it.",
    category: "logic",
    minPlayers: 2,
    maxPlayers: 10,
    estimatedMinutes: 8,
    modes: ["mobile", "screen"],
    rules: [],
    accent: "#818cf8",
    image: "/games/twenty-questions.jpg",
    playable: false,
    tags: ["logic", "deduction", "classic"],
  },
  {
    id: "secret-roles",
    name: "Secret Roles",
    tagline: "Hidden teams. Open votes.",
    description:
      "Players get secret roles and work together or against each other across several rounds.",
    category: "party",
    minPlayers: 5,
    maxPlayers: 10,
    estimatedMinutes: 25,
    modes: ["mobile", "screen"],
    rules: [],
    accent: "#c084fc",
    image: "/games/secret-roles.jpg",
    playable: false,
    tags: ["strategy", "social", "party"],
  },
  {
    id: "color-clash",
    name: "Color Clash",
    tagline: "Match fast, score more.",
    description:
      "A fast color-matching duel. Tap the right color before the timer ends.",
    category: "casual",
    minPlayers: 1,
    maxPlayers: 12,
    estimatedMinutes: 4,
    modes: ["screen", "mobile", "solo"],
    rules: [],
    accent: "#fb7185",
    image: "/games/color-clash.jpg",
    playable: false,
    tags: ["reflex", "casual", "fast"],
  },
];

const { triviaGame: triviaGameRef } = { triviaGame };
const upcomingImplementations: AnyGameDefinition[] = UPCOMING_META.map((entry) => {
  const { playable: _playable, rules: _rules, ...rest } = entry;
  return triviaVariant({
    ...rest,
    rules: triviaGame.rules,
  });
});

const implementations: AnyGameDefinition[] = [
  triviaGame,
  guessGame,
  wolvesGame,
  ...upcomingImplementations,
];

export const gameRegistry = createGameRegistry(implementations);

export const UPCOMING_GAMES: GameCatalogEntry[] = [];

export function catalogWithUpcoming(): GameCatalogEntry[] {
  return gameRegistry.catalog();
}
