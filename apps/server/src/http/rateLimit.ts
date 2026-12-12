/**
 * Small fixed-window limiter for authentication attempts. It lives in memory
 * because a single realtime node is the current deployment unit.
 */
export class AttemptLimiter {
  private readonly attempts = new Map<string, { count: number; resetAt: number }>();

  constructor(
    private readonly max: number,
    private readonly windowMs: number,
    private readonly now: () => number = Date.now,
  ) {}

  /** Returns true when the attempt is allowed. */
  take(key: string): boolean {
    const now = this.now();
    const current = this.attempts.get(key);
    if (!current || current.resetAt <= now) {
      this.attempts.set(key, { count: 1, resetAt: now + this.windowMs });
      return true;
    }
    current.count += 1;
    return current.count <= this.max;
  }

  clear(key: string): void {
    this.attempts.delete(key);
  }
}
