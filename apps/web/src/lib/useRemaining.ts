import { useEffect, useState } from "react";

/**
 * Smooth countdown between authoritative state updates. The server decides
 * when a phase ends; the client only animates the remaining time.
 */
export function useRemaining(endsAt: number, serverOffset: number): number {
  const compute = () => Math.max(0, endsAt - (Date.now() + serverOffset));
  const [remaining, setRemaining] = useState(compute);

  useEffect(() => {
    setRemaining(compute());
    const timer = setInterval(() => setRemaining(compute()), 100);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endsAt, serverOffset]);

  return remaining;
}

export function secondsLeft(ms: number): number {
  return Math.ceil(ms / 1000);
}

export function ordinal(rank: number): string {
  const suffix =
    rank % 10 === 1 && rank % 100 !== 11
      ? "st"
      : rank % 10 === 2 && rank % 100 !== 12
        ? "nd"
        : rank % 10 === 3 && rank % 100 !== 13
          ? "rd"
          : "th";
  return `${rank}${suffix}`;
}
