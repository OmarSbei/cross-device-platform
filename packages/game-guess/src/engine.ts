import { z } from "zod";
import {
  rankPlayers,
  shuffled,
  type GameContext,
  type GameDefinition,
  type GameResults,
} from "@tessera/game-engine";
import { GUESS_QUESTIONS } from "./questions";
import type {
  GuessAction,
  GuessControllerState,
  GuessDisplayState,
  GuessQuestion,
  GuessReveal,
  GuessSettings,
  GuessState,
} from "./types";

export const GUESS_GAME_ID = "quick-guess";
export const GUESS_REVEAL_MS = 6000;
const DEFAULT_ROUNDS = 6;
const DEFAULT_SECONDS = 12;

export const guessSettingsSchema = z
  .object({
    rounds: z.number().int().min(1).max(12).optional(),
    seconds: z.number().int().min(5).max(30).optional(),
  })
  .default({});

export function guessSettings(settings: Record<string, unknown>): GuessSettings {
  const parsed = guessSettingsSchema.safeParse(settings);
  const value = parsed.success ? parsed.data : {};
  // The shared host panel calls this field secondsPerQuestion.
  const alias = Number(settings.secondsPerQuestion);
  const seconds =
    value.seconds ??
    (Number.isFinite(alias) && alias >= 5 && alias <= 30 ? alias : DEFAULT_SECONDS);
  return {
    rounds: value.rounds ?? DEFAULT_ROUNDS,
    seconds,
  };
}

function pickQuestions(count: number, random: () => number): GuessQuestion[] {
  const picked: GuessQuestion[] = [];
  let pool = shuffled(GUESS_QUESTIONS, random);
  while (picked.length < count) {
    const next = pool.shift();
    if (!next) {
      pool = shuffled(GUESS_QUESTIONS, random);
      continue;
    }
    picked.push(next);
  }
  return picked;
}

function leaderboardOf(state: GuessState) {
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

function revealRound(state: GuessState, now: number): GuessState {
  const question = state.questions[state.round - 1];
  if (!question) return state;
  const answers = state.roster.map((player) => {
    const answer = state.answers[player.id];
    return {
      playerId: player.id,
      name: player.name,
      avatar: player.avatar,
      choiceIndex: answer?.choiceIndex ?? null,
      correct: answer?.correct ?? false,
      points: answer?.points ?? 0,
    };
  });
  const winners = state.roster
    .filter((player) => state.answers[player.id]?.correct)
    .map((player) => ({
      playerId: player.id,
      name: player.name,
      avatar: player.avatar,
      submittedAt: state.answers[player.id]?.submittedAt ?? now,
    }))
    .sort((a, b) => a.submittedAt - b.submittedAt);
  const lastReveal: GuessReveal = {
    round: state.round,
    correctIndex: question.correctIndex,
    fact: question.fact,
    winners,
    answers,
  };
  return {
    ...state,
    phase: "reveal",
    lastReveal,
    phaseEndsAt: now + GUESS_REVEAL_MS,
  };
}

function startRound(state: GuessState, round: number, now: number): GuessState {
  const endsAt = now + state.seconds * 1000;
  return {
    ...state,
    phase: "question",
    round,
    roundStartedAt: now,
    roundEndsAt: endsAt,
    phaseEndsAt: endsAt,
    answers: {},
    lastReveal: null,
  };
}

function displayQuestion(state: GuessState, question: GuessQuestion) {
  return {
    index: state.round,
    total: state.totalRounds,
    text: question.text,
    choices: [...question.choices],
  };
}

function resultsOf(state: GuessState): GameResults {
  const ranking = rankPlayers(
    state.roster.map((player) => ({
      id: player.id,
      name: player.name,
      avatar: player.avatar,
      score: state.scores[player.id] ?? 0,
    })),
  );
  const top = ranking[0]?.score ?? 0;
  return {
    ranking,
    winnerIds: ranking
      .filter((entry) => entry.score === top)
      .map((entry) => entry.playerId),
    endedAt: state.endedAt ?? Date.now(),
  };
}

export const guessGame: GameDefinition<
  GuessState,
  GuessAction,
  GuessDisplayState,
  GuessControllerState
> = {
  id: GUESS_GAME_ID,
  name: "Quick Guess",
  tagline: "Eyes on the screen. Answers on your phone.",
  description:
    "The question stays on the shared screen. Everyone answers quietly on their phone. When the countdown ends, the correct players see their name on the big screen as the winner.",
  category: "trivia",
  modes: ["screen", "mobile"],
  minPlayers: 2,
  maxPlayers: 12,
  estimatedMinutes: 4,
  rules: [
    "The shared screen shows the question and four answers.",
    "Pick your answer on your own phone before the countdown ends.",
    "The correct answer and the winners appear on the big screen.",
    "Faster correct answers score more points.",
    "The player with the most points after the last round wins.",
  ],
  accent: "#57c6ff",
  image: "/games/quick-guess.jpg",
  tags: ["quiz", "fast", "party"],
  settingsSchema: guessSettingsSchema,

  createInitialState(context: GameContext): GuessState {
    const settings = guessSettings(context.settings);
    const now = context.now;
    return {
      phase: "question",
      round: 1,
      totalRounds: settings.rounds,
      seconds: settings.seconds,
      roundStartedAt: now,
      roundEndsAt: now + settings.seconds * 1000,
      phaseEndsAt: now + settings.seconds * 1000,
      questions: pickQuestions(settings.rounds, context.random),
      answers: {},
      scores: Object.fromEntries(context.players.map((player) => [player.id, 0])),
      roster: context.players.map((player) => ({ ...player })),
      lastReveal: null,
      endedAt: null,
    };
  },

  validateAction(state, action, context) {
    if (state.phase !== "question") {
      return { ok: false, error: "The countdown ended", code: "WRONG_PHASE" };
    }
    if (action.round !== state.round) {
      return { ok: false, error: "That round ended", code: "WRONG_PHASE" };
    }
    if (!state.roster.some((player) => player.id === action.playerId)) {
      return { ok: false, error: "You are not in this game", code: "NOT_IN_ROOM" };
    }
    if (state.answers[action.playerId]) {
      return { ok: false, error: "You already answered", code: "ALREADY_ANSWERED" };
    }
    const question = state.questions[state.round - 1];
    if (!question || action.choiceIndex < 0 || action.choiceIndex >= question.choices.length) {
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
    const ratio = Math.max(
      0,
      Math.min(1, (state.roundEndsAt - context.now) / (state.seconds * 1000)),
    );
    const points = correct ? 1000 + Math.round(500 * ratio) : 0;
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
          },
        },
        scores: {
          ...state.scores,
          [action.playerId]: (state.scores[action.playerId] ?? 0) + points,
        },
      },
    };
  },

  tick(state, context) {
    if (state.phase === "question" && context.now >= state.roundEndsAt) {
      return { state: revealRound(state, context.now) };
    }
    if (state.phase === "reveal" && context.now >= state.phaseEndsAt) {
      if (state.round >= state.totalRounds) {
        return {
          state: {
            ...state,
            phase: "finished",
            phaseEndsAt: context.now,
            endedAt: context.now,
          },
        };
      }
      return { state: startRound(state, state.round + 1, context.now) };
    }
    return { state };
  },

  isFinished(state) {
    return state.phase === "finished";
  },

  getDisplayState(state): GuessDisplayState {
    const question = state.questions[state.round - 1] ?? null;
    const revealed = state.phase !== "question";
    const base: GuessDisplayState = {
      phase: state.phase,
      round: state.round,
      totalRounds: state.totalRounds,
      roundStartedAt: state.roundStartedAt,
      phaseEndsAt: state.phaseEndsAt,
      question: question ? displayQuestion(state, question) : null,
      answersCount: Object.keys(state.answers).length,
      playerCount: state.roster.length,
      leaderboard: revealed ? leaderboardOf(state) : [],
    };
    if (revealed && question) {
      base.correctIndex = question.correctIndex;
      base.fact = question.fact;
    }
    if (state.lastReveal) {
      base.lastReveal = state.lastReveal;
      base.winners = state.lastReveal.winners.map((entry) => entry.name);
    }
    if (state.phase === "finished") base.results = resultsOf(state);
    return base;
  },

  getControllerState(state, playerId): GuessControllerState {
    const question = state.questions[state.round - 1] ?? null;
    const answer = state.answers[playerId];
    const revealed = state.phase !== "question";
    const board = revealed ? leaderboardOf(state) : [];
    const rank = board.find((entry) => entry.playerId === playerId)?.rank ?? board.length + 1;
    const revealAnswer = state.lastReveal?.answers.find(
      (entry) => entry.playerId === playerId,
    );
    return {
      phase: state.phase,
      round: state.round,
      totalRounds: state.totalRounds,
      phaseEndsAt: state.phaseEndsAt,
      seconds: state.seconds,
      question: question ? displayQuestion(state, question) : null,
      hasAnswered: Boolean(answer),
      myChoice: answer?.choiceIndex ?? null,
      isCorrect: revealed ? (revealAnswer?.correct ?? false) : null,
      pointsGained: revealed ? (revealAnswer?.points ?? 0) : null,
      myScore: state.scores[playerId] ?? 0,
      rank,
      totalPlayers: state.roster.length,
      leaderboard: board,
      ...(revealed && question
        ? {
            correctIndex: question.correctIndex,
            fact: question.fact,
            winners: state.lastReveal?.winners.map((entry) => entry.name) ?? [],
          }
        : {}),
      ...(state.phase === "finished" ? { results: resultsOf(state) } : {}),
    };
  },

  getResults(state): GameResults {
    return resultsOf(state);
  },
};
