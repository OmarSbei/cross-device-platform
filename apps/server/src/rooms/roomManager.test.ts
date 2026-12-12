import { describe, expect, it } from "vitest";
import { RoomManager } from "./roomManager";

function makeManager(start = 1_000_000) {
  let now = start;
  const manager = new RoomManager({
    ttlMs: 60_000,
    now: () => now,
  });
  return {
    manager,
    advance: (ms: number) => {
      now += ms;
    },
  };
}

const creator = {
  playerId: "p1",
  name: "Host",
  avatar: "comet",
  roles: ["display", "player"] as const,
};

describe("RoomManager", () => {
  it("creates rooms with six character codes and a creator", () => {
    const { manager } = makeManager();
    const { room, participant } = manager.create({
      ...creator,
      roles: [...creator.roles],
    });
    expect(room.code).toHaveLength(6);
    expect(room.code).toMatch(/^[A-Z0-9]{6}$/);
    expect(room.creatorId).toBe("p1");
    expect(participant.isCreator).toBe(true);
    expect(manager.playerCount(room)).toBe(1);
  });

  it("allocates unique codes", () => {
    const { manager } = makeManager();
    const codes = new Set<string>();
    for (let i = 0; i < 200; i += 1) {
      const { room } = manager.create({
        playerId: `p${i}`,
        name: `Player ${i}`,
        avatar: "nova",
        roles: ["player"],
      });
      codes.add(room.code);
    }
    expect(codes.size).toBe(200);
  });

  it("reconnects a participant instead of duplicating them", () => {
    const { manager } = makeManager();
    const { room } = manager.create({ ...creator, roles: [...creator.roles] });
    manager.join(room, {
      playerId: "p1",
      name: "Host",
      avatar: "comet",
      roles: ["player"],
    });
    expect(room.participants.size).toBe(1);
    expect(room.participants.get("p1")?.roles.has("display")).toBe(true);
    expect(room.participants.get("p1")?.roles.has("player")).toBe(true);
  });

  it("counts only playing devices toward the player limit", () => {
    const { manager } = makeManager();
    const { room } = manager.create({ ...creator, roles: ["display"] });
    manager.join(room, {
      playerId: "tv2",
      name: "Second screen",
      avatar: "nova",
      roles: ["display"],
    });
    expect(manager.playerCount(room)).toBe(0);
    expect(room.participants.size).toBe(2);
    manager.join(room, {
      playerId: "p2",
      name: "Bea",
      avatar: "nova",
      roles: ["player"],
    });
    expect(manager.playerCount(room)).toBe(1);
  });

  it("drops disconnected devices but keeps identities", () => {
    const { manager } = makeManager();
    const { room, participant } = manager.create({
      ...creator,
      roles: [...creator.roles],
    });
    manager.bindSocket(participant, "socket-1");
    expect(participant.connected).toBe(true);
    manager.unbindSocket(participant, "socket-1");
    expect(participant.connected).toBe(false);
    expect(room.participants.has("p1")).toBe(true);
  });

  it("extends the expiry on activity and sweeps expired rooms", () => {
    const { manager, advance } = makeManager();
    const { room } = manager.create({ ...creator, roles: [...creator.roles] });
    const firstExpiry = room.expiresAt;
    advance(30_000);
    manager.touch(room);
    expect(room.expiresAt).toBeGreaterThan(firstExpiry);

    advance(61_000);
    const removed = manager.sweep();
    expect(removed.map((r) => r.code)).toContain(room.code);
    expect(manager.get(room.code)).toBeUndefined();
  });

  it("removes the room when the last participant leaves", () => {
    const { manager } = makeManager();
    const { room } = manager.create({ ...creator, roles: [...creator.roles] });
    manager.leave(room, "p1");
    expect(manager.count()).toBe(0);
  });
});
