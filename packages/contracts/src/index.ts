/**
 * Shared contracts between the realtime server, the browser app and the
 * mobile app. Everything that crosses the network must be described here.
 */
import { z } from "zod";

export const ROOM_CODE_LENGTH = 6;
export const ROOM_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const ROOM_TTL_MS = 2 * 60 * 60 * 1000;
export const MAX_DISPLAY_NAME_LENGTH = 20;

/* ------------------------------------------------------------------ */
/* Primitives                                                          */
/* ------------------------------------------------------------------ */

export const deviceRoleSchema = z.enum(["display", "player"]);
export type DeviceRole = z.infer<typeof deviceRoleSchema>;

export const displayNameSchema = z
  .string()
  .trim()
  .min(1, "Enter a name")
  .max(MAX_DISPLAY_NAME_LENGTH, "Name is too long");

export const roomCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .length(ROOM_CODE_LENGTH, "Room codes have 6 characters")
  .regex(/^[A-Z0-9]+$/, "Only letters and numbers");

export type RoomStatus = "lobby" | "playing" | "finished";
export type RoomMode = "screen" | "mobile" | "solo";

export type GameCategory =
  | "trivia"
  | "party"
  | "drawing"
  | "words"
  | "logic"
  | "casual"
  | "family"
  | "solo";

export const GAME_CATEGORIES: ReadonlyArray<{ id: GameCategory; label: string }> = [
  { id: "trivia", label: "Trivia" },
  { id: "party", label: "Party" },
  { id: "drawing", label: "Drawing" },
  { id: "words", label: "Words" },
  { id: "logic", label: "Logic" },
  { id: "casual", label: "Casual" },
  { id: "family", label: "Family" },
  { id: "solo", label: "Solo" },
];

/* ------------------------------------------------------------------ */
/* Catalog                                                             */
/* ------------------------------------------------------------------ */

export interface GameCatalogEntry {
  id: string;
  name: string;
  tagline: string;
  description: string;
  category: GameCategory;
  minPlayers: number;
  maxPlayers: number;
  estimatedMinutes: number;
  modes: RoomMode[];
  rules: string[];
  /** Accent color used by the UI for this game. */
  accent: string;
  /** Optional cover image path or URL shown on game cards. */
  image?: string;
  /** False for games that are announced but not yet implemented. */
  playable: boolean;
  tags: string[];
}

/* ------------------------------------------------------------------ */
/* Room snapshot                                                       */
/* ------------------------------------------------------------------ */

export interface PublicPlayer {
  id: string;
  name: string;
  avatar: string;
  connected: boolean;
  isCreator: boolean;
  roles: DeviceRole[];
}

export interface RoomSnapshot {
  code: string;
  status: RoomStatus;
  gameId: string | null;
  creatorId: string;
  createdAt: number;
  expiresAt: number;
  players: PublicPlayer[];
  isFull: boolean;
  minPlayers: number;
  maxPlayers: number;
  /** Public game settings for the selected game (rounds, timers, filters). */
  settings: Record<string, unknown>;
}

export interface Viewer {
  id: string;
  name: string;
  avatar: string;
  roles: DeviceRole[];
  isCreator: boolean;
}

/**
 * Game state projection. `display` is only present for display devices and
 * `controller` only for the player that owns the projection.
 */
export interface GamePayload {
  id: string;
  display?: unknown;
  controller?: unknown;
}

export interface RoomView {
  room: RoomSnapshot;
  you: Viewer | null;
  game: GamePayload | null;
  serverNow: number;
}

/* ------------------------------------------------------------------ */
/* Errors                                                              */
/* ------------------------------------------------------------------ */

export const errorCodes = [
  "INVALID_PAYLOAD",
  "INVALID_CREDENTIALS",
  "EMAIL_IN_USE",
  "UNAUTHORIZED",
  "ACCOUNT_NOT_FOUND",
  "LEGAL_NOT_ACCEPTED",
  "WEAK_PASSWORD",
  "TOO_MANY_ATTEMPTS",
  "ROOM_NOT_FOUND",
  "ROOM_EXPIRED",
  "ROOM_FULL",
  "ROOM_IN_PROGRESS",
  "ROOM_NOT_JOINABLE",
  "NOT_CREATOR",
  "NOT_IN_ROOM",
  "GAME_NOT_FOUND",
  "GAME_NOT_PLAYABLE",
  "NOT_ENOUGH_PLAYERS",
  "ALREADY_STARTED",
  "WRONG_PHASE",
  "ALREADY_ANSWERED",
  "RATE_LIMITED",
  "SESSION_EXPIRED",
  "TOKEN_INVALID",
  "TOKEN_EXPIRED",
  "ALREADY_VERIFIED",
  "ACCOUNT_LOCKED",
  "NAME_NOT_ALLOWED",
  "INTERNAL",
] as const;

export type ErrorCode = (typeof errorCodes)[number];

export interface OkResponse<T = Record<string, never>> {
  ok: true;
  data: T;
}

export interface ErrorResponse {
  ok: false;
  code: ErrorCode;
  message: string;
}

export type Response<T = Record<string, never>> = OkResponse<T> | ErrorResponse;
export type Ack<T = Record<string, never>> = (response: Response<T>) => void;

/* ------------------------------------------------------------------ */
/* Socket events                                                       */
/* ------------------------------------------------------------------ */

export const CLIENT_EVENTS = {
  roomCreate: "room:create",
  roomJoin: "room:join",
  roomLeave: "room:leave",
  roomSetRoles: "room:setRoles",
  roomSelectGame: "room:selectGame",
  gameStart: "game:start",
  gameAnswer: "game:answer",
  gameAction: "game:action",
  gameRematch: "game:rematch",
  chatSend: "chat:send",
} as const;

export const SERVER_EVENTS = {
  state: "state",
  toast: "toast",
  sessionReplaced: "session:replaced",
  roomClosed: "room:closed",
  chatMessage: "chat:message",
} as const;

/* ------------------------------------------------------------------ */
/* Socket payload schemas                                              */
/* ------------------------------------------------------------------ */

export const createRoomSchema = z.object({
  name: displayNameSchema,
  /** What the creating device wants to do in the room. */
  roles: z.array(deviceRoleSchema).min(1).max(2).optional(),
});

export const joinRoomSchema = z.object({
  code: roomCodeSchema,
  name: displayNameSchema.optional(),
  roles: z.array(deviceRoleSchema).min(1).max(2).optional(),
});

export const setRolesSchema = z.object({
  roles: z.array(deviceRoleSchema).min(1).max(2),
});

export const selectGameSchema = z.object({
  gameId: z.string().min(1).max(64),
  settings: z.record(z.unknown()).optional(),
});

export const startGameSchema = z.object({}).strict();

export const answerSchema = z.object({
  round: z.number().int().min(1).max(100),
  choiceIndex: z.number().int().min(0).max(7),
});

export const rematchSchema = z.object({}).strict();

/** One generic action for games whose rules are not a multiple-choice answer. */
export const gameActionSchema = z.object({
  type: z.string().min(1).max(40),
  payload: z.record(z.unknown()).optional(),
});

export type GameActionInput = z.infer<typeof gameActionSchema>;

export type CreateRoomInput = z.infer<typeof createRoomSchema>;
export type JoinRoomInput = z.infer<typeof joinRoomSchema>;
export type SetRolesInput = z.infer<typeof setRolesSchema>;
export type SelectGameInput = z.infer<typeof selectGameSchema>;
export type AnswerInput = z.infer<typeof answerSchema>;

export interface ToastPayload {
  tone: "info" | "success" | "warning" | "error";
  message: string;
}

/** Successful create/join response. */
export interface RoomActionData {
  room: RoomView;
  token: string;
  code: string;
}

/* ------------------------------------------------------------------ */
/* REST                                                                 */
/* ------------------------------------------------------------------ */

export interface HealthResponse {
  ok: boolean;
  uptimeSeconds: number;
  rooms: number;
  version: string;
}

export interface RoomLookupResponse {
  found: boolean;
  room?: {
    code: string;
    status: RoomStatus;
    gameId: string | null;
    playerCount: number;
    maxPlayers: number;
  };
}

export interface BrandResponse {
  name: string;
  tagline: string;
}

/* ------------------------------------------------------------------ */
/* Accounts                                                            */
/* ------------------------------------------------------------------ */

export const TERMS_VERSION = "2026-12-12";

export const passwordSchema = z
  .string()
  .min(8, "Use at least 8 characters")
  .max(200, "Password is too long")
  .refine((value) => /[A-Za-z]/.test(value) && /[0-9]/.test(value), {
    message: "Include at least one letter and one number",
  });

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, "Email is too long")
  .email("Enter a valid email address");

export const signUpSchema = z.object({
  name: displayNameSchema.optional(),
  email: emailSchema,
  password: passwordSchema,
  acceptTerms: z.literal(true, {
    errorMap: () => ({ message: "Accept the Terms of Use to create an account" }),
  }),
  ageConfirmed: z.literal(true, {
    errorMap: () => ({ message: "Confirm that you are at least 13 years old" }),
  }),
});

export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Enter your password").max(200),
});

export const updateProfileSchema = z.object({
  name: displayNameSchema,
});

export const deleteAccountSchema = z.object({
  password: z.string().min(1, "Enter your password").max(200),
  confirm: z.literal(true, {
    errorMap: () => ({ message: "Confirm that you want to delete the account" }),
  }),
});

export const forgotPasswordSchema = z.object({ email: emailSchema });

export const resetPasswordSchema = z.object({
  token: z.string().min(20, "This reset link is not valid").max(200),
  password: passwordSchema,
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Enter your current password").max(200),
  newPassword: passwordSchema,
});

export const verifyEmailSchema = z.object({
  token: z.string().min(20, "This link is not valid").max(200),
});

export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

export type SignUpInput = z.infer<typeof signUpSchema>;
export type SignInInput = z.infer<typeof signInSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type DeleteAccountInput = z.infer<typeof deleteAccountSchema>;

export interface AccountGameSummary {
  gameId: string;
  score: number;
  playedAt: number;
}

export interface AccountStats {
  gamesPlayed: number;
  bestScore: number;
  totalPoints: number;
  recentGames: AccountGameSummary[];
}

export interface AccountProfile {
  id: string;
  name: string;
  email: string;
  avatar: string;
  createdAt: number;
  termsVersion: string;
  emailVerified: boolean;
  stats: AccountStats;
}

export interface AuthResponse {
  token: string;
  expiresAt: number;
  account: AccountProfile;
}

export interface AccountExport {
  exportedAt: number;
  account: AccountProfile;
  termsVersion: string;
  recentGames: AccountGameSummary[];
}

export interface ApiErrorBody {
  code: ErrorCode;
  message: string;
}

/* ------------------------------------------------------------------ */
/* Avatars                                                             */
/* ------------------------------------------------------------------ */

export const AVATARS = [
  "comet",
  "lumen",
  "nova",
  "pixel",
  "prism",
  "orbit",
  "bloom",
  "drift",
  "echo",
  "flare",
  "glow",
  "mint",
] as const;

export type AvatarId = (typeof AVATARS)[number];

/** Deterministic avatar pick, so a reconnect keeps the same look. */
export function avatarFor(seed: string): AvatarId {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) % 100000;
  }
  return AVATARS[hash % AVATARS.length] ?? "comet";
}
