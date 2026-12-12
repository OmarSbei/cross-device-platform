import type {
  DeviceRole,
  GamePayload,
  PublicPlayer,
  RoomSnapshot,
  RoomView,
  Viewer,
} from "@tessera/contracts";
import type { AnyGameDefinition } from "@tessera/game-engine";
import type { Participant, Room } from "./roomManager";

export function toPlayer(participant: Participant): PublicPlayer {
  return {
    id: participant.id,
    name: participant.name,
    avatar: participant.avatar,
    connected: participant.connected,
    isCreator: participant.isCreator,
    roles: [...participant.roles],
  };
}

export function toSnapshot(room: Room, playerCount: number): RoomSnapshot {
  const players = [...room.participants.values()]
    .sort((a, b) => a.joinedAt - b.joinedAt)
    .map(toPlayer);
  return {
    code: room.code,
    status: room.status,
    gameId: room.gameId,
    creatorId: room.creatorId,
    createdAt: room.createdAt,
    expiresAt: room.expiresAt,
    players,
    isFull: playerCount >= room.maxPlayers,
    minPlayers: room.minPlayers,
    maxPlayers: room.maxPlayers,
    settings: { ...room.settings },
  };
}

export function toViewer(participant: Participant): Viewer {
  const roles: DeviceRole[] = [...participant.roles].sort();
  return {
    id: participant.id,
    name: participant.name,
    avatar: participant.avatar,
    roles,
    isCreator: participant.isCreator,
  };
}

/**
 * Build the personalized view for one participant. Private projections are
 * added only when the device holds the matching capability, so a display
 * never receives controller state and a phone never receives another
 * player's answers.
 */
export function buildRoomView(
  room: Room,
  participant: Participant,
  game: AnyGameDefinition | undefined,
  playerCount: number,
  now: number,
): RoomView {
  let payload: GamePayload | null = null;
  const runtime = room.game;
  if (runtime && game && runtime.gameId === game.id) {
    payload = { id: game.id };
    if (participant.roles.has("display")) {
      payload.display = game.getDisplayState(runtime.state, {
        roomCode: room.code,
        players: [],
        settings: room.settings,
        now,
        random: Math.random,
      });
    }
    if (participant.roles.has("player")) {
      payload.controller = game.getControllerState(runtime.state, participant.id, {
        roomCode: room.code,
        players: [],
        settings: room.settings,
        now,
        random: Math.random,
      });
    }
  }

  return {
    room: toSnapshot(room, playerCount),
    you: toViewer(participant),
    game: payload,
    serverNow: now,
  };
}
