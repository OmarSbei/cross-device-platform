import { randomBytes, randomUUID } from "node:crypto";
import { ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH } from "@tessera/contracts";

export function newPlayerId(): string {
  return `p_${randomUUID().replace(/-/g, "").slice(0, 16)}`;
}

export function newToken(): string {
  return randomBytes(24).toString("hex");
}

/**
 * Six characters from an unambiguous alphabet (no 0/O/1/I), which are easier
 * to read from a TV across a room.
 */
export function newRoomCode(isTaken: (code: string) => boolean): string {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const bytes = randomBytes(ROOM_CODE_LENGTH);
    let code = "";
    for (let i = 0; i < ROOM_CODE_LENGTH; i += 1) {
      const byte = bytes[i] ?? 0;
      code += ROOM_CODE_ALPHABET[byte % ROOM_CODE_ALPHABET.length] ?? "A";
    }
    if (!isTaken(code)) return code;
  }
  throw new Error("Could not allocate a free room code");
}
