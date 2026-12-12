import { z } from "zod";
import {
  rankPlayers,
  shuffled,
  type GameContext,
  type GameDefinition,
  type GameResults,
} from "@tessera/game-engine";
import { QUESTIONS } from "./questions";
import { computePoints } from "./scoring";
import {
  CATEGORY_LABELS,
  type TriviaAnswerAction,
  type TriviaCategory,
  type TriviaControllerState,
  type TriviaDisplayQuestion,
  type TriviaDisplayState,
  type TriviaQuestion,
  type TriviaRoundAnswer,
  type TriviaRoundResult,
  type TriviaSettings,
  type TriviaState,
} from "./types";

export const TRIVIA_GAME_ID = "trivia-battle";

/** Time the reveal stays on screen before the next question. */
export const REVEAL_MS = 4500;

export const triviaSettingsSchema = z
  .object({
    rounds: z.number().int().min(1).max(20).optional(),
    secondsPerQuestion: z.number().int().min(5).max(60).optional(),
    categories: z
      .array(
        z.enum([
          "general",
          "science",
          "technology",
          "geography",
          "history",
          "sports",
          "entertainment",
          "nature",
          "mathematics",
        ]),
      )
      .optional(),
  })
  .default({});

const DEFAULT_ROUNDS = 8;
const DEFAULT_SECONDS = 20;

export function resolveSettings(settings: Record<string, unknown>): TriviaSettings {
  const parsed = triviaSettingsSchema.safeParse(settings);
  const value = parsed.success ? parsed.data : {};
  return {
    rounds: value.rounds ?? DEFAULT_ROUNDS,
    secondsPerQuestion: value.secondsPerQuestion ?? DEFAULT_SECONDS,
    categories: (value.categories ?? []) as TriviaCategory[],
  };
}

function pickQuestions(
  settings: TriviaSettings,
  random: () => number,
): TriviaQuestion[] {
  const pool = settings.categories.length
    ? QUESTIONS.filter((question) => settings.categories.includes(question.category))
    : QUESTIONS;
  const source = pool.length ? pool : QUESTIONS;
  const picked: TriviaQuestion[] = [];
  let round: TriviaQuestion[] = shuffled(source, random);
  while (picked.length < settings.rounds) {
    const next = round.shift();
    if (!next) {
      round = shuffled(source, random);
      continue;
    }
    picked.push(next);
  }
  return picked;
}

function startRound(state: TriviaState, round: number, now: number): TriviaState {
  const endsAt = now + state.secondsPerQuestion * 1000;
  return {
    ...state,
    phase: "question",
    round,
    roundStartedAt: now,
    roundEndsAt: endsAt,
    phaseEndsAt: endsAt,
    answers: {},
    lastRound: null,
  };
}

function answersForPlayer(
  state: TriviaState,
  question: TriviaQuestion,
): TriviaRoundAnswer[] {
  return state.roster.map((player) => {
    const answer = state.answers[player.id];
    return {
      playerId: player.id,
      name: player.name,
      avatar: player.avatar,
      choiceIndex: answer?.choiceIndex ?? null,
      correct: answer?.correct ?? false,
      points: answer?.points ?? 0,
      score: state.scores[player.id] ?? 0,
      streak: state.streaks[player.id] ?? 0,
    };
  });
}

function finalizeRound(state: TriviaState, now: number): TriviaState {
  const question = state.questions[state.round - 1];
  if (!question) return state;

  const answers = answersForPlayer(state, question);
  const fastest = answers
    .filter((answer) => answer.correct && state.answers[answer.playerId])
    .sort(
      (a, b) =>
        (state.answers[a.playerId]?.submittedAt ?? Infinity) -
        (state.answers[b.playerId]?.submittedAt ?? Infinity),
    )[0];

  const lastRound: TriviaRoundResult = {
    round: state.round,
    correctIndex: question.correctIndex,
    explanation: question.explanation,
    answers,
    fastestPlayerId: fastest?.playerId ?? null,
  };

  return {
    ...state,
    phase: "reveal",
    lastRound,
    phaseEndsAt: now + REVEAL_MS,
  };
}

function finish(state: TriviaState, now: number): TriviaState {
  return {
    ...state,
    phase: "finished",
    phaseEndsAt: now,
    endedAt: now,
  };
}

function leaderboardOf(state: TriviaState) {
  return rankPlayers(
    state.roster.map((player) => ({
      id: player.id,
      name: player.name,
      avatar: player.avatar,
      score: state.scores[player.id] ?? 0,
    })),
  ).map((entry) => ({
    playerId: entry.playerId,
    name: entry.name,
    avatar: entry.avatar,
    score: entry.score,
    rank: entry.rank,
  }));
}

function displayQuestion(
  state: TriviaState,
  question: TriviaQuestion,
): TriviaDisplayQuestion {
  return {
    index: state.round,
    total: state.totalRounds,
    text: question.text,
    category: question.category,
    categoryLabel: CATEGORY_LABELS[question.category],
    difficulty: question.difficulty,
    choices: [...question.choices],
    ...(question.imageUrl ? { imageUrl: question.imageUrl } : {}),
  };
}

export const triviaGame: GameDefinition<
  TriviaState,
  TriviaAnswerAction,
  TriviaDisplayState,
  TriviaControllerState
> = {
  id: TRIVIA_GAME_ID,
  name: "Trivia Battle",
  tagline: "Eight questions. One winner.",
  description:
    "A fast multiplayer quiz. Everyone answers on their own phone while the shared screen shows the question, the clock and the live scoreboard.",
  category: "trivia",
  modes: ["screen", "mobile", "solo"],
  minPlayers: 1,
  maxPlayers: 12,
  estimatedMinutes: 6,
  rules: [
    "Each round shows one multiple-choice question on the shared screen.",
    "Pick your answer on your phone before the timer runs out.",
    "Correct answers score points. Faster answers score more.",
    "Three correct answers in a row adds a streak bonus.",
    "The player with the most points after the final round wins.",
  ],
  accent: "#6e5bff",
  image: "/games/trivia-battle.jpg",
  tags: ["quiz", "fast", "family", "competitive"],
  settingsSchema: triviaSettingsSchema,

  createInitialState(context: GameContext): TriviaState {
    const settings = resolveSettings(context.settings);
    const questions = pickQuestions(settings, context.random);
    const now = context.now;
    const first = questions[0];
    if (!first) {
      throw new Error("Trivia requires at least one question");
    }
    const scores: Record<string, number> = {};
    const streaks: Record<string, number> = {};
    for (const player of context.players) {
      scores[player.id] = 0;
      streaks[player.id] = 0;
    }
    const base: TriviaState = {
      phase: "question",
      round: 1,
      totalRounds: settings.rounds,
      secondsPerQuestion: settings.secondsPerQuestion,
      roundStartedAt: now,
      roundEndsAt: now + settings.secondsPerQuestion * 1000,
      phaseEndsAt: now + settings.secondsPerQuestion * 1000,
      questions,
      answers: {},
      scores,
      streaks,
      roster: context.players.map((player) => ({ ...player })),
      lastRound: null,
      endedAt: null,
    };
    return base;
  },

  validateAction(state, action, context) {
    if (state.phase !== "question") {
      return { ok: false, error: "The answer period is closed", code: "WRONG_PHASE" };
    }
    if (action.round !== state.round) {
      return { ok: false, error: "This question has ended", code: "WRONG_PHASE" };
    }
    if (!state.roster.some((player) => player.id === action.playerId)) {
      return { ok: false, error: "You are not in this game", code: "NOT_IN_ROOM" };
    }
    if (state.answers[action.playerId]) {
      return {
        ok: false,
        error: "You already answered this question",
        code: "ALREADY_ANSWERED",
      };
    }
    const question = state.questions[state.round - 1];
    if (!question || action.choiceIndex >= question.choices.length) {
      return { ok: false, error: "Invalid choice", code: "INVALID_PAYLOAD" };
    }
    if (context.now > state.roundEndsAt) {
      return { ok: false, error: "Time is up", code: "WRONG_PHASE" };
    }
    return { ok: true };
  },

  handleAction(state, action, context) {
    const question = state.questions[state.round - 1];
    if (!question) return { state };

    const correct = action.choiceIndex === question.correctIndex;
    const timeRatio =
      (state.roundEndsAt - context.now) /
      (state.secondsPerQuestion * 1000);
    const streak = state.streaks[action.playerId] ?? 0;
    const points = computePoints({
      correct,
      difficulty: question.difficulty,
      timeRatio,
      streak,
    });
    const nextStreak = correct ? streak + 1 : 0;

    return {
      state: {
        ...state,
        answers: {
          ...state.answers,
          [action.playerId]: {
            choiceIndex: action.choiceIndex,
            submittedAt: context.now,
            correct,
            points,
            timeRatio: Math.max(0, Math.min(1, timeRatio)),
          },
        },
        scores: {
          ...state.scores,
          [action.playerId]: (state.scores[action.playerId] ?? 0) + points,
        },
        streaks: { ...state.streaks, [action.playerId]: nextStreak },
      },
      events: [
        {
          type: correct ? "answer:correct" : "answer:wrong",
          payload: { playerId: action.playerId, points },
        },
      ],
    };
  },

  tick(state, context) {
    if (state.phase === "question" && context.now >= state.roundEndsAt) {
      return { state: finalizeRound(state, context.now) };
    }
    if (state.phase === "reveal" && context.now >= state.phaseEndsAt) {
      if (state.round >= state.totalRounds) {
        return { state: finish(state, context.now) };
      }
      return { state: startRound(state, state.round + 1, context.now) };
    }
    return { state };
  },

  isFinished(state) {
    return state.phase === "finished";
  },

  getDisplayState(state): TriviaDisplayState {
    const question = state.questions[state.round - 1] ?? null;
    const reveal = state.phase !== "question";
    const base: TriviaDisplayState = {
      phase: state.phase,
      round: state.round,
      totalRounds: state.totalRounds,
      roundStartedAt: state.roundStartedAt,
      phaseEndsAt: state.phaseEndsAt,
      question: question ? displayQuestion(state, question) : null,
      answersCount: Object.keys(state.answers).length,
      playerCount: state.roster.length,
      leaderboard: reveal ? leaderboardOf(state) : [],
    };
    if (reveal && question) {
      base.correctIndex = question.correctIndex;
      base.explanation = question.explanation;
    }
    if (state.lastRound) {
      base.lastRound = state.lastRound;
    }
    if (state.phase === "finished") {
      base.results = triviaGame.getResults(state, {
        roomCode: "",
        players: state.roster,
        settings: {},
        now: state.endedAt ?? Date.now(),
        random: Math.random,
      });
    }
    return base;
  },

  getControllerState(state, playerId): TriviaControllerState {
    const question = state.questions[state.round - 1] ?? null;
    const answer = state.answers[playerId];
    const reveal = state.phase !== "question";
    const leaderboard = reveal ? leaderboardOf(state) : [];
    const rankEntry = leaderboard.find((entry) => entry.playerId === playerId);
    const roundAnswer = state.lastRound?.answers.find(
      (entry) => entry.playerId === playerId,
    );

    return {
      phase: state.phase,
      round: state.round,
      totalRounds: state.totalRounds,
      phaseEndsAt: state.phaseEndsAt,
      secondsPerQuestion: state.secondsPerQuestion,
      question: question ? displayQuestion(state, question) : null,
      hasAnswered: Boolean(answer),
      myChoice: answer?.choiceIndex ?? null,
      pointsGained: reveal ? (roundAnswer?.points ?? 0) : null,
      isCorrect: reveal ? (roundAnswer?.correct ?? null) : null,
      myScore: state.scores[playerId] ?? 0,
      myStreak: state.streaks[playerId] ?? 0,
      rank: rankEntry?.rank ?? leaderboard.length + 1,
      totalPlayers: state.roster.length,
      leaderboard,
      ...(reveal && question
        ? { correctIndex: question.correctIndex, explanation: question.explanation }
        : {}),
      ...(state.phase === "finished"
        ? { results: triviaGame.getResults(state, {
            roomCode: "",
            players: state.roster,
            settings: {},
            now: state.endedAt ?? Date.now(),
            random: Math.random,
          }) }
        : {}),
    };
  },

  getResults(state): GameResults {
    const ranking = rankPlayers(
      state.roster.map((player) => ({
        id: player.id,
        name: player.name,
        avatar: player.avatar,
        score: state.scores[player.id] ?? 0,
      })),
    );
    const topScore = ranking[0]?.score ?? 0;
    return {
      ranking,
      winnerIds: ranking
        .filter((entry) => entry.score === topScore)
        .map((entry) => entry.playerId),
      endedAt: state.endedAt ?? Date.now(),
    };
  },
};
