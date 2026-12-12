import type { DeviceRole, RoomStatus } from "@tessera/contracts";
import { newRoomCode } from "../util/ids";

export interface Participant {
  id: string;
  name: string;
  avatar: string;
  isCreator: boolean;
  connected: boolean;
  roles: Set<DeviceRole>;
  socketIds: Set<string>;
  joinedAt: number;
}

export interface GameRuntime {
  gameId: string;
  state: unknown;
  startedAt: number;
}

export interface Room {
  code: string;
  status: RoomStatus;
  creatorId: string;
  createdAt: number;
  expiresAt: number;
  gameId: string | null;
  settings: Record<string, unknown>;
  minPlayers: number;
  maxPlayers: number;
  participants: Map<string, Participant>;
  game: GameRuntime | null;
}

export interface JoinInput {
  playerId: string;
  name: string;
  avatar: string;
  roles: DeviceRole[];
  now?: number;
}

export interface RoomManagerOptions {
  ttlMs: number;
  now?: () => number;
}

export function channelFor(code: string): string {
  return `room:${code}`;
}

export function roomChannel(room: Room): string {
  return channelFor(room.code);
}

export class RoomManager {
  private readonly rooms = new Map<string, Room>();
  private readonly now: () => number;

  constructor(private readonly options: RoomManagerOptions) {
    this.now = options.now ?? Date.now;
  }

  private clock(): number {
    return this.now();
  }

  create(
    input: Omit<JoinInput, "now">,
  ): { room: Room; participant: Participant } {
    const code = newRoomCode((candidate) => this.rooms.has(candidate));
    const now = this.clock();
    const participant: Participant = {
      id: input.playerId,
      name: input.name,
      avatar: input.avatar,
      isCreator: true,
      connected: true,
      roles: new Set(input.roles),
      socketIds: new Set(),
      joinedAt: now,
    };
    const room: Room = {
      code,
      status: "lobby",
      creatorId: input.playerId,
      createdAt: now,
      expiresAt: now + this.options.ttlMs,
      gameId: null,
      settings: {},
      minPlayers: 1,
      maxPlayers: 12,
      participants: new Map([[participant.id, participant]]),
      game: null,
    };
    this.rooms.set(code, room);
    return { room, participant };
  }

  get(code: string): Room | undefined {
    return this.rooms.get(code.toUpperCase());
  }

  join(room: Room, input: JoinInput): Participant {
    const existing = room.participants.get(input.playerId);
    if (existing) {
      existing.name = input.name;
      existing.avatar = input.avatar;
      existing.connected = true;
      for (const role of input.roles) existing.roles.add(role);
      return existing;
    }
    const participant: Participant = {
      id: input.playerId,
      name: input.name,
      avatar: input.avatar,
      isCreator: input.playerId === room.creatorId,
      connected: true,
      roles: new Set(input.roles),
      socketIds: new Set(),
      joinedAt: input.now ?? this.clock(),
    };
    room.participants.set(participant.id, participant);
    this.touch(room);
    return participant;
  }

  leave(room: Room, playerId: string): void {
    room.participants.delete(playerId);
    this.touch(room);
    if (room.participants.size === 0) {
      this.rooms.delete(room.code);
    }
  }

  remove(room: Room): void {
    this.rooms.delete(room.code);
  }

  touch(room: Room): void {
    room.expiresAt = this.clock() + this.options.ttlMs;
  }

  bindSocket(participant: Participant, socketId: string): void {
    participant.connected = true;
    participant.socketIds.add(socketId);
  }

  unbindSocket(participant: Participant, socketId: string): void {
    participant.socketIds.delete(socketId);
    if (participant.socketIds.size === 0) {
      participant.connected = false;
    }
  }

  playerCount(room: Room): number {
    let count = 0;
    for (const participant of room.participants.values()) {
      if (participant.roles.has("player")) count += 1;
    }
    return count;
  }

  connectedDevices(room: Room): number {
    let count = 0;
    for (const participant of room.participants.values()) {
      count += participant.socketIds.size;
    }
    return count;
  }

  activeRooms(): Room[] {
    return [...this.rooms.values()];
  }

  /** Remove rooms whose lifetime expired. Returns the removed rooms. */
  sweep(): Room[] {
    const now = this.clock();
    const expired: Room[] = [];
    for (const room of this.rooms.values()) {
      if (room.expiresAt <= now) {
        expired.push(room);
        this.rooms.delete(room.code);
      }
    }
    return expired;
  }

  count(): number {
    return this.rooms.size;
  }

  clear(): void {
    this.rooms.clear();
  }
}
