import type { ErrorCode, ErrorResponse } from "@tessera/contracts";

export class AppError extends Error {
  readonly code: ErrorCode;

  constructor(code: ErrorCode, message: string) {
    super(message);
    this.name = "AppError";
    this.code = code;
  }
}

export function fail(code: ErrorCode, message: string): ErrorResponse {
  return { ok: false, code, message };
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}
