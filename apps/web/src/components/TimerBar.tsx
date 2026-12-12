import { useRemaining, secondsLeft } from "../lib/useRemaining";

export function TimerBar({
  endsAt,
  durationMs,
  serverOffset,
  tone = "primary",
  showSeconds = true,
}: {
  endsAt: number;
  durationMs: number;
  serverOffset: number;
  tone?: "primary" | "urgent";
  showSeconds?: boolean;
}) {
  const remaining = useRemaining(endsAt, serverOffset);
  const ratio = Math.max(0, Math.min(1, remaining / Math.max(1, durationMs)));
  const seconds = secondsLeft(remaining);
  const urgent = tone === "urgent" || remaining <= 5000;
  return (
    <div className={`timer${urgent ? " timer--urgent" : ""}`}>
      <div className="timer-track">
        <span style={{ width: `${ratio * 100}%` }} />
      </div>
      {showSeconds ? (
        <span className="timer-seconds" aria-label={`${seconds} seconds left`}>
          {seconds}s
        </span>
      ) : null}
    </div>
  );
}
