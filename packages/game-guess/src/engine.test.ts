import { describe, expect, it } from "vitest";
import { GUESS_GAME_ID, GUESS_REVEAL_MS, guessGame } from "./engine";
import type { GuessState } from "./types";

const players = [
  { id: "p1", name: "Ada", avatar: "comet" },
  { id: "p2", name: "Grace", avatar: "luna" },
  { id: "p3", name: "Linus", avatar: "nova" },
];

function context(now: number) {
  return {
    roomCode: "ABC123",
    players,
    settings: { rounds: 2, seconds: 10 },
    now,
    random: () => 0.1,
  };
}

function start(now = 1000): GuessState {
  return guessGame.createInitialState(context(now));
}

describe("quick guess", () => {
  it("starts with a question and hides the answer", () => {
    const state = start();
    expect(state.phase).toBe("question");
    const display = guessGame.getDisplayState(state, context(1000));
    expect(display.correctIndex).toBeUndefined();
    expect(display.question?.text).toBeTruthy();
    expect(display.winners).toBeUndefined();
  });

  it("scores faster correct answers higher", () => {
    const state = start(0);
    const question = state.questions[0]!;
    const fast = guessGame.handleAction(
      state,
      { type: "answer", playerId: "p1", round: 1, choiceIndex: question.correctIndex },
      context(0),
    ).state;
    const slow = guessGame.handleAction(
      fast,
      { type: "answer", playerId: "p2", round: 1, choiceIndex: question.correctIndex },
      context(9000),
    ).state;
    expect(slow.scores.p1).toBeGreaterThan(slow.scores.p2 ?? 0);
  });

  it("rejects a second answer and answers after the deadline", () => {
    const state = start(0);
    const question = state.questions[0]!;
    const once = guessGame.handleAction(
      state,
      { type: "answer", playerId: "p1", round: 1, choiceIndex: question.correctIndex },
      context(10),
    ).state;
    expect(
      guessGame.validateAction(
        once,
        { type: "answer", playerId: "p1", round: 1, choiceIndex: 0 },
        context(20),
      ).ok,
    ).toBe(false);
    expect(
      guessGame.validateAction(
        state,
        { type: "answer", playerId: "p2", round: 1, choiceIndex: 0 },
        context(11_000),
      ).ok,
    ).toBe(false);
  });

  it("reveals the winners and then finishes", () => {
    const state = start(0);
    const question = state.questions[0]!;
    const answered = guessGame.handleAction(
      state,
      { type: "answer", playerId: "p1", round: 1, choiceIndex: question.correctIndex },
      context(100),
    ).state;
    const revealed = guessGame.tick!(answered, context(10_000)).state;
    expect(revealed.phase).toBe("reveal");
    const display = guessGame.getDisplayState(revealed, context(10_000));
    expect(display.correctIndex).toBe(question.correctIndex);
    expect(display.winners).toEqual(["Ada"]);
    const oneRound = guessGame.createInitialState({
      ...context(0),
      settings: { rounds: 1, seconds: 10 },
    });
    const q = oneRound.questions[0]!;
    const played = guessGame.handleAction(
      oneRound,
      { type: "answer", playerId: "p1", round: 1, choiceIndex: q.correctIndex },
      context(100),
    ).state;
    const shown = guessGame.tick!(played, context(10_000)).state;
    const done = guessGame.tick!(shown, context(10_000 + GUESS_REVEAL_MS)).state;
    expect(done.phase).toBe("finished");
    expect(done.endedAt).toBe(10_000 + GUESS_REVEAL_MS);
  });

  it("exposes the game contract", () => {
    expect(guessGame.id).toBe(GUESS_GAME_ID);
    expect(guessGame.minPlayers).toBe(2);
    expect(guessGame.maxPlayers).toBe(12);
  });
});
