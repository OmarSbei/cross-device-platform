import { describe, expect, it } from "vitest";
import type { GameContext } from "@tessera/game-engine";
import {
  REVEAL_MS,
  TRIVIA_GAME_ID,
  resolveSettings,
  triviaGame,
} from "./engine";
import { QUESTIONS } from "./questions";
import type { TriviaState } from "./types";

const players = [
  { id: "p1", name: "Ada", avatar: "comet" },
  { id: "p2", name: "Grace", avatar: "nova" },
];

function context(overrides: Partial<GameContext> = {}): GameContext {
  return {
    roomCode: "ABC123",
    players,
    settings: { rounds: 3, secondsPerQuestion: 10 },
    now: 1_000_000,
    random: () => 0.42,
    ...overrides,
  };
}

function start(): TriviaState {
  return triviaGame.createInitialState(context());
}

function correctChoice(state: TriviaState): number {
  return state.questions[state.round - 1]?.correctIndex ?? 0;
}

describe("trivia engine", () => {
  it("starts on round 1 with a playable question", () => {
    const state = start();
    expect(state.phase).toBe("question");
    expect(state.round).toBe(1);
    expect(state.totalRounds).toBe(3);
    expect(state.questions).toHaveLength(3);
    expect(state.questions[0]?.choices).toHaveLength(4);
    expect(state.phaseEndsAt).toBe(1_000_000 + 10_000);
  });

  it("keeps the question bank valid", () => {
    const ids = new Set<string>();
    for (const question of QUESTIONS) {
      expect(ids.has(question.id)).toBe(false);
      ids.add(question.id);
      expect(question.choices).toHaveLength(4);
      expect(question.correctIndex).toBeGreaterThanOrEqual(0);
      expect(question.correctIndex).toBeLessThan(question.choices.length);
      expect(question.explanation.length).toBeGreaterThan(0);
    }
  });

  it("scores correct answers with a speed and streak component", () => {
    const state = start();
    const choice = correctChoice(state);
    const result = triviaGame.handleAction(
      state,
      { type: "answer", playerId: "p1", round: 1, choiceIndex: choice },
      context({ now: 1_001_000 }),
    );
    const answer = result.state.answers.p1;
    expect(answer?.correct).toBe(true);
    expect(answer?.points).toBeGreaterThan(1000);
    expect(result.state.scores.p1).toBe(answer?.points);
    expect(result.state.streaks.p1).toBe(1);
  });

  it("gives more points to faster answers", () => {
    const state = start();
    const choice = correctChoice(state);
    const fast = triviaGame.handleAction(
      state,
      { type: "answer", playerId: "p1", round: 1, choiceIndex: choice },
      context({ now: 1_001_000 }),
    );
    const slow = triviaGame.handleAction(
      state,
      { type: "answer", playerId: "p1", round: 1, choiceIndex: choice },
      context({ now: 1_009_000 }),
    );
    expect(fast.state.answers.p1?.points ?? 0).toBeGreaterThan(
      slow.state.answers.p1?.points ?? 0,
    );
  });

  it("rejects a second answer and late answers", () => {
    const state = start();
    const answered = triviaGame.handleAction(
      state,
      { type: "answer", playerId: "p1", round: 1, choiceIndex: 0 },
      context({ now: 1_001_000 }),
    ).state;

    const duplicate = triviaGame.validateAction(
      answered,
      { type: "answer", playerId: "p1", round: 1, choiceIndex: 1 },
      context({ now: 1_002_000 }),
    );
    expect(duplicate.ok).toBe(false);
    expect(duplicate.code).toBe("ALREADY_ANSWERED");

    const late = triviaGame.validateAction(
      state,
      { type: "answer", playerId: "p1", round: 1, choiceIndex: 1 },
      context({ now: 1_011_000 }),
    );
    expect(late.ok).toBe(false);
    expect(late.code).toBe("WRONG_PHASE");
  });

  it("never shows the correct answer during the question phase", () => {
    const state = start();
    const display = triviaGame.getDisplayState(state, context());
    expect(display.correctIndex).toBeUndefined();
    expect(display.explanation).toBeUndefined();
    expect(display.leaderboard).toHaveLength(0);
  });

  it("reveals the answer only after the timer expires", () => {
    const state = start();
    const revealed = triviaGame.tick!(state, context({ now: 1_010_001 })).state;
    expect(revealed.phase).toBe("reveal");
    expect(revealed.phaseEndsAt).toBe(1_010_001 + REVEAL_MS);

    const display = triviaGame.getDisplayState(revealed, context());
    expect(display.correctIndex).toBe(revealed.lastRound?.correctIndex);
    expect(display.explanation).toBeTruthy();
    expect(display.lastRound?.answers).toHaveLength(2);
  });

  it("hides other players' choices from a controller", () => {
    let state = start();
    state = triviaGame.handleAction(
      state,
      { type: "answer", playerId: "p1", round: 1, choiceIndex: 0 },
      context({ now: 1_001_000 }),
    ).state;
    state = triviaGame.handleAction(
      state,
      { type: "answer", playerId: "p2", round: 1, choiceIndex: 3 },
      context({ now: 1_002_000 }),
    ).state;

    const controller = triviaGame.getControllerState(state, "p1", context());
    expect(controller.myChoice).toBe(0);
    expect(JSON.stringify(controller)).not.toContain("p2");
    expect(controller.totalPlayers).toBe(2);
  });

  it("advances rounds and finishes with a ranking", () => {
    let state = start();
    const now = 1_000_000;
    // Round 1
    state = triviaGame.handleAction(
      state,
      {
        type: "answer",
        playerId: "p1",
        round: 1,
        choiceIndex: state.questions[0]?.correctIndex ?? 0,
      },
      context({ now: now + 500 }),
    ).state;
    state = triviaGame.tick!(state, context({ now: now + 10_000 })).state;
    expect(state.phase).toBe("reveal");
    state = triviaGame.tick!(state, context({ now: now + 10_000 + REVEAL_MS })).state;
    expect(state.phase).toBe("question");
    expect(state.round).toBe(2);

    // Round 2 and 3, only p1 answers correctly
    for (let round = 2; round <= 3; round += 1) {
      const startedAt = 1_000_000 + round * 20_000;
      state = triviaGame.handleAction(
        state,
        {
          type: "answer",
          playerId: "p1",
          round,
          choiceIndex: state.questions[round - 1]?.correctIndex ?? 0,
        },
        context({ now: startedAt + 200 }),
      ).state;
      state = triviaGame.tick!(
        state,
        context({ now: startedAt + 10_000 }),
      ).state;
      state = triviaGame.tick!(
        state,
        context({ now: startedAt + 10_000 + REVEAL_MS }),
      ).state;
    }

    expect(state.phase).toBe("finished");
    expect(triviaGame.isFinished(state)).toBe(true);

    const results = triviaGame.getResults(state, context());
    expect(results.ranking[0]?.playerId).toBe("p1");
    expect(results.winnerIds).toEqual(["p1"]);
    expect(results.ranking[1]?.score).toBe(0);

    const display = triviaGame.getDisplayState(state, context());
    expect(display.results?.ranking).toHaveLength(2);
  });

  it("applies room settings and validates them", () => {
    expect(resolveSettings({ rounds: 5, secondsPerQuestion: 15 })).toEqual({
      rounds: 5,
      secondsPerQuestion: 15,
      categories: [],
    });
    expect(resolveSettings({ rounds: 500 }).rounds).toBe(8);
    expect(resolveSettings({ rounds: "nope" }).rounds).toBe(8);
    expect(TRIVIA_GAME_ID).toBe("trivia-battle");
  });

  it("supports a single player solo session", () => {
    const solo = triviaGame.createInitialState(
      context({ players: [players[0]!], settings: {} }),
    );
    const answered = triviaGame.handleAction(
      solo,
      {
        type: "answer",
        playerId: "p1",
        round: 1,
        choiceIndex: solo.questions[0]?.correctIndex ?? 0,
      },
      context({ players: [players[0]!], now: 1_000_500 }),
    ).state;
    const controller = triviaGame.getControllerState(answered, "p1", context());
    expect(controller.hasAnswered).toBe(true);
    expect(controller.totalPlayers).toBe(1);
    expect(controller.myScore).toBeGreaterThan(0);
  });
});
