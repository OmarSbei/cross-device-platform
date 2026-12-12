import type { TriviaDisplayState } from "@tessera/game-trivia";
import { Badge, Card, Logo } from "@tessera/ui";
import { TimerBar } from "./TimerBar";
import { Leaderboard } from "./Leaderboard";
import { useRemaining, secondsLeft } from "../lib/useRemaining";

const LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H"];

export function TvStage({
  state,
  serverOffset,
}: {
  state: TriviaDisplayState;
  serverOffset: number;
}) {
  if (state.phase === "finished") {
    return <TvFinish state={state} />;
  }
  return <TvRound state={state} serverOffset={serverOffset} />;
}

function TvRound({
  state,
  serverOffset,
}: {
  state: TriviaDisplayState;
  serverOffset: number;
}) {
  const question = state.question;
  if (!question) return null;
  const remaining = useRemaining(state.phaseEndsAt, serverOffset);
  const revealed = state.phase === "reveal";
  const answeredRatio =
    state.playerCount > 0 ? state.answersCount / state.playerCount : 0;

  return (
    <div className="tv-stage">
      <header className="tv-top">
        <div className="tv-top-brand">
          <Logo size={34} />
        </div>
        <div className="tv-round">
          <span className="tv-round-index">
            Question {question.index} / {question.total}
          </span>
          <Badge tone={revealed ? "accent" : "neutral"}>
            {revealed ? "Answer" : question.categoryLabel}
          </Badge>
        </div>
        <div className="tv-clock" aria-live="off">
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

        <div className="tv-bottom">
          {revealed && state.correctIndex !== undefined ? (
            <div className="tv-reveal">
              <Badge tone="success">Correct answer: {LETTERS[state.correctIndex]}</Badge>
              {state.explanation ? <p>{state.explanation}</p> : null}
            </div>
          ) : (
            <div className="tv-progress">
              <div className="tv-progress-track">
                <span style={{ width: `${answeredRatio * 100}%` }} />
              </div>
              <span>
                {state.answersCount} of {state.playerCount} answered
              </span>
            </div>
          )}
          {revealed && state.lastRound ? (
            <div className="tv-round-scores">
              {[...state.lastRound.answers]
                .sort((a, b) => b.points - a.points)
                .slice(0, 4)
                .map((answer) => (
                  <span key={answer.playerId} className="tv-round-score">
                    {answer.name}
                    <strong>
                      {answer.points > 0 ? `+${answer.points}` : "0"}
                    </strong>
                  </span>
                ))}
            </div>
          ) : null}
        </div>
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

function TvFinish({ state }: { state: TriviaDisplayState }) {
  const results = state.results;
  const champion = results?.ranking[0];
  const tied = (results?.winnerIds.length ?? 0) > 1;

  return (
    <div className="tv-stage tv-finish">
      <header className="tv-top">
        <Logo size={34} />
        <Badge tone="accent">Final results</Badge>
        <span className="tv-round-index">{state.totalRounds} rounds played</span>
      </header>

      {champion ? (
        <Card className="tv-champion" tone="raised">
          <p className="tv-champion-label">{tied ? "Joint winners" : "Winner"}</p>
          <h1>{tied ? "It's a tie" : champion.name}</h1>
          <p className="tv-champion-score">
            {champion.score.toLocaleString()} points
          </p>
          <div className="tv-champion-medal">1</div>
        </Card>
      ) : null}

      <div className="tv-finish-grid">
        <Card>
          <h2>Final leaderboard</h2>
          <Leaderboard entries={state.leaderboard} limit={12} />
        </Card>
        <Card tone="outline" className="tv-finish-note">
          <h2>Thanks for playing</h2>
          <p>
            The host can start a rematch, or everyone can scan the room code again
            on a new screen.
          </p>
        </Card>
      </div>
    </div>
  );
}
