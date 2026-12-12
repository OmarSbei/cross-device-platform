import type { GuessDisplayState } from "@tessera/game-guess";
import { Badge, Card, Logo } from "@tessera/ui";
import { TimerBar } from "./TimerBar";
import { Leaderboard } from "./Leaderboard";
import { useRemaining, secondsLeft } from "../lib/useRemaining";

const LETTERS = ["A", "B", "C", "D", "E", "F"];

export function GuessStage({
  state,
  serverOffset,
}: {
  state: GuessDisplayState;
  serverOffset: number;
}) {
  const question = state.question;
  const remaining = useRemaining(state.phaseEndsAt, serverOffset);
  const revealed = state.phase !== "question";
  const winners = state.winners ?? [];
  const champion = state.results?.ranking[0];

  if (state.phase === "finished") {
    return (
      <div className="tv-stage tv-finish">
        <header className="tv-top">
          <Logo size={34} />
          <Badge tone="accent">Final results</Badge>
          <span className="tv-round-index">{state.totalRounds} rounds</span>
        </header>
        {champion ? (
          <Card className="tv-champion" tone="raised">
            <p className="tv-champion-label">
              {(state.results?.winnerIds.length ?? 0) > 1 ? "Joint winners" : "Winner"}
            </p>
            <h1>{champion.name}</h1>
            <p className="tv-champion-score">
              {champion.score.toLocaleString()} points
            </p>
          </Card>
        ) : null}
        <Card>
          <h2>Final leaderboard</h2>
          <Leaderboard entries={state.leaderboard} limit={12} />
        </Card>
      </div>
    );
  }

  if (!question) return null;

  return (
    <div className="tv-stage">
      <header className="tv-top">
        <Logo size={34} />
        <div className="tv-round">
          <span className="tv-round-index">
            Question {question.index} / {question.total}
          </span>
          <Badge tone={revealed ? "success" : "neutral"}>
            {revealed ? "Answer" : "Quick Guess"}
          </Badge>
        </div>
        <div className="tv-clock">
          {revealed ? "Next" : ""}
          <strong>{secondsLeft(remaining)}</strong>
        </div>
      </header>

      {!revealed ? (
        <TimerBar
          endsAt={state.phaseEndsAt}
          durationMs={Math.max(1, state.phaseEndsAt - state.roundStartedAt)}
          serverOffset={serverOffset}
          showSeconds={false}
        />
      ) : null}

      <main className="tv-question-area">
        <h1 className="tv-question">{question.text}</h1>
        <div className="tv-answers">
          {question.choices.map((choice, index) => {
            const correct = revealed && state.correctIndex === index;
            return (
              <div
                key={`${question.index}-${index}`}
                className={`tv-answer${correct ? " is-correct" : ""}`}
              >
                <span className="tv-answer-letter">{LETTERS[index] ?? "?"}</span>
                <span>{choice}</span>
              </div>
            );
          })}
        </div>

        {revealed ? (
          <div className="tv-winner-panel" aria-live="polite">
            <span className="tv-winner-kicker">
              {winners.length === 1 ? "Winner" : winners.length > 1 ? "Winners" : "Nobody"}
            </span>
            <h2 className="tv-winner-names">
              {winners.length > 0 ? winners.join(" · ") : "No correct answers"}
            </h2>
            {state.fact ? <p className="tv-winner-fact">{state.fact}</p> : null}
          </div>
        ) : (
          <div className="tv-progress">
            <div className="tv-progress-track">
              <span
                style={{
                  width: `${
                    state.playerCount > 0
                      ? (state.answersCount / state.playerCount) * 100
                      : 0
                  }%`,
                }}
              />
            </div>
            <span>
              {state.answersCount} of {state.playerCount} answered
            </span>
          </div>
        )}
      </main>

      {revealed && state.leaderboard.length > 0 ? (
        <aside className="tv-standings">
          <h2>Standings</h2>
          <Leaderboard entries={state.leaderboard} limit={5} />
        </aside>
      ) : null}
    </div>
  );
}
