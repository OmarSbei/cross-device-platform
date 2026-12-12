import { describe, expect, it } from "vitest";
import { DAWN_MS, NIGHT_MS, VOTE_MS, wolvesGame } from "./engine";
import type { WolvesState } from "./types";

const players = ["Ada", "Grace", "Linus", "Alan", "Katherine"].map((name, index) => ({
  id: `p${index + 1}`,
  name,
  avatar: "comet",
}));

function context(now: number) {
  return {
    roomCode: "ABC123",
    players,
    settings: { discussionSeconds: 30 },
    now,
    random: () => 0.3,
  };
}

function start(now = 0): WolvesState {
  return wolvesGame.createInitialState(context(now));
}

function roleOf(state: WolvesState, role: string) {
  return state.roster.find((player) => player.role === role)!;
}

describe("wolves at dusk", () => {
  it("assigns one wolf, a seer and a doctor for five players", () => {
    const state = start();
    expect(state.roster.filter((p) => p.role === "werewolf")).toHaveLength(1);
    expect(state.roster.filter((p) => p.role === "seer")).toHaveLength(1);
    expect(state.roster.filter((p) => p.role === "doctor")).toHaveLength(1);
    expect(state.roster.filter((p) => p.role === "villager")).toHaveLength(2);
  });

  it("keeps roles private on the display until the end", () => {
    const state = start();
    const display = wolvesGame.getDisplayState(state, context(0));
    expect(display.alive.every((entry) => entry.role === undefined)).toBe(true);
    const finished = { ...state, phase: "finished" as const, winner: "village" as const };
    const shown = wolvesGame.getDisplayState(finished, context(0));
    expect(shown.alive.some((entry) => entry.role === "werewolf")).toBe(true);
  });

  it("lets the wolf attack and the doctor save the same player", () => {
    const state = start();
    const wolf = roleOf(state, "werewolf");
    const doctor = roleOf(state, "doctor");
    const victim = roleOf(state, "villager");
    const withWolf = wolvesGame.handleAction(
      state,
      { type: "night", playerId: wolf.id, targetId: victim.id },
      context(100),
    ).state;
    const saved = wolvesGame.handleAction(
      withWolf,
      { type: "night", playerId: doctor.id, targetId: victim.id },
      context(200),
    ).state;
    const dawn = wolvesGame.tick!(saved, context(NIGHT_MS)).state;
    expect(dawn.phase).toBe("dawn");
    expect(dawn.lastNight?.saved).toBe(true);
    expect(dawn.roster.find((p) => p.id === victim.id)?.alive).toBe(true);
    const day = wolvesGame.tick!(dawn, context(NIGHT_MS + DAWN_MS)).state;
    expect(day.phase).toBe("discussion");
  });

  it("removes an unprotected victim and refuses invalid targets", () => {
    const state = start();
    const wolf = roleOf(state, "werewolf");
    const otherWolf = state.roster.filter((p) => p.role === "werewolf")[0]!;
    const villager = roleOf(state, "villager");
    expect(
      wolvesGame.validateAction(
        state,
        { type: "night", playerId: villager.id, targetId: wolf.id },
        context(0),
      ).ok,
    ).toBe(false);
    expect(
      wolvesGame.validateAction(
        state,
        { type: "night", playerId: wolf.id, targetId: wolf.id },
        context(0),
      ).ok,
    ).toBe(false);
    expect(otherWolf).toBeTruthy();
    const voted = wolvesGame.handleAction(
      state,
      { type: "night", playerId: wolf.id, targetId: villager.id },
      context(0),
    ).state;
    const dawn = wolvesGame.tick!(voted, context(NIGHT_MS)).state;
    expect(dawn.roster.find((p) => p.id === villager.id)?.alive).toBe(false);
    expect(dawn.lastNight?.saved).toBe(false);
  });

  it("ends the game when the village votes out the last wolf", () => {
    const state = start(0);
    const wolf = roleOf(state, "werewolf");
    const others = state.roster.filter((p) => p.id !== wolf.id);
    const votePhase: WolvesState = {
      ...state,
      phase: "vote",
      phaseEndsAt: 0,
      dayVotes: Object.fromEntries(others.map((p) => [p.id, wolf.id])),
    };
    const next = wolvesGame.tick!(votePhase, context(1000)).state;
    expect(next.phase).toBe("finished");
    expect(next.winner).toBe("village");
    expect(next.lastVote?.name).toBe(wolf.name);
    expect(wolvesGame.isFinished(next)).toBe(true);
    const results = wolvesGame.getResults(next, context(1000));
    expect(results.winnerIds).toHaveLength(4);
  });

  it("uses the shared clock between night and vote", () => {
    const state = start(0);
    const dawn = { ...state, phase: "dawn" as const, phaseEndsAt: 0, lastNight: null };
    const discussion = wolvesGame.tick!(dawn, context(10)).state;
    expect(discussion.phase).toBe("discussion");
    expect(discussion.phaseEndsAt).toBe(10 + 30_000);
    const vote = wolvesGame.tick!(discussion, context(30_010)).state;
    expect(vote.phase).toBe("vote");
    expect(vote.phaseEndsAt).toBe(30_010 + VOTE_MS);
  });
});
