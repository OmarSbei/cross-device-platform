import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Badge, Button, Card } from "@tessera/ui";
import { triviaGame, type TriviaState } from "@tessera/game-trivia";
import { AppShell } from "../components/AppShell";
import { TimerBar } from "../components/TimerBar";
import { sendMetric } from "../lib/metrics";

const ME = { id: "solo", name: "You", avatar: "comet" };
const LETTERS = ["A", "B", "C", "D", "E", "F"];

function context(now: number) {
  return {
    roomCode: "SOLO",
    players: [ME],
    settings: { rounds: 5, secondsPerQuestion: 15 },
    now,
    random: Math.random,
  };
}

function newGame(): TriviaState {
  return triviaGame.createInitialState(context(Date.now()));
}

export function SoloPage() {
  const [state, setState] = useState<TriviaState>(newGame);
  const [selected, setSelected] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (state.phase === "finished") return;
    const timer = setInterval(() => {
      setState((current) => {
        const next = triviaGame.tick!(current, context(Date.now()));
        return next.state;
      });
    }, 250);
    return () => clearInterval(timer);
  }, [state.phase]);

  const current = useMemo(
    () => triviaGame.getControllerState(state, ME.id, context(Date.now())),
    [state],
  );
  const display = useMemo(
    () => triviaGame.getDisplayState(state, context(Date.now())),
    [state],
  );
  const revealed = state.phase !== "question";

  useEffect(() => {
    setSelected(null);
    setError(null);
    if (state.phase === "finished") sendMetric("solo_finish");
  }, [state.round, state.phase]);

  const answer = useCallback(
    (choice: number) => {
      if (state.phase !== "question" || selected !== null) return;
      const now = Date.now();
      const action = {
        type: "answer" as const,
        playerId: ME.id,
        round: state.round,
        choiceIndex: choice,
      };
      const validation = triviaGame.validateAction(state, action, context(now));
      if (!validation.ok) {
        setError(validation.error ?? "That answer is not allowed.");
        return;
      }
      setSelected(choice);
      setState(triviaGame.handleAction(state, action, context(now)).state);
    },
    [state, selected],
  );

  const question = current.question;

  return (
    <AppShell>
      <section className="solo container">
        <div className="solo-head">
          <div>
            <Badge tone="accent">Offline solo</Badge>
            <h1>Solo trivia</h1>
            <p className="muted">
              Five questions, no room, no account. This page also works without a
              connection after the first visit.
            </p>
          </div>
          <Link to="/games" className="text-link">
            Back to games →
          </Link>
        </div>

        {state.phase === "finished" ? (
          <Card tone="raised" className="solo-card">
            <Badge tone="success">Finished</Badge>
            <h2>
              {current.myScore.toLocaleString()} points
            </h2>
            <p className="muted">
              You answered every round. Play again or take a room code to a
              shared screen.
            </p>
            <div className="solo-actions">
              <Button
                onClick={() => {
                  sendMetric("solo_start");
                  setState(newGame());
                }}
              >
                Play again
              </Button>
              <Link to="/join" className="text-link">
                Join a room →
              </Link>
            </div>
          </Card>
        ) : (
          <Card tone="raised" className="solo-card">
            <div className="solo-meta">
              <span>
                Question {current.round} of {current.totalRounds}
              </span>
              <strong>{current.myScore.toLocaleString()} pts</strong>
            </div>
            {!revealed && question ? (
              <TimerBar
                endsAt={current.phaseEndsAt}
                durationMs={current.secondsPerQuestion * 1000}
                serverOffset={0}
              />
            ) : null}
            <h2 className="solo-question">{question?.text ?? "Preparing…"}</h2>
            <div className="answer-grid">
              {question?.choices.map((choice, index) => {
                const correct = revealed && display.correctIndex === index;
                const wrong = revealed && selected === index && !correct;
                return (
                  <button
                    key={`${current.round}-${index}`}
                    type="button"
                    className={`answer-button${selected === index ? " is-selected" : ""}${
                      correct ? " is-correct" : ""
                    }${wrong ? " is-wrong" : ""}`}
                    onClick={() => answer(index)}
                    disabled={selected !== null || revealed}
                  >
                    <span className="answer-letter">{LETTERS[index] ?? "?"}</span>
                    <span className="answer-text">{choice}</span>
                  </button>
                );
              })}
            </div>
            {error ? <p className="form-error">{error}</p> : null}
            {revealed && display.explanation ? (
              <p className="solo-note" role="status">
                {display.explanation}
              </p>
            ) : null}
          </Card>
        )}
      </section>
    </AppShell>
  );
}
