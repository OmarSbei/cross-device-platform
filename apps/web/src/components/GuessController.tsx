import { useEffect, useState } from "react";
import type { GuessControllerState } from "@tessera/game-guess";
import { Badge } from "@tessera/ui";
import { TimerBar } from "./TimerBar";
import { Leaderboard } from "./Leaderboard";
import { useI18n } from "../lib/i18n";

const LETTERS = ["A", "B", "C", "D", "E", "F"];

export function GuessController({
  state,
  serverOffset,
  onAnswer,
  playerName,
}: {
  state: GuessControllerState;
  serverOffset: number;
  onAnswer: (choiceIndex: number) => Promise<boolean>;
  playerName: string;
}) {
  const { t } = useI18n();
  const [pending, setPending] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const question = state.question;
  const revealed = state.phase !== "question";

  useEffect(() => {
    setPending(null);
    setNotice(null);
  }, [state.round]);

  useEffect(() => {
    if (state.hasAnswered) setPending(null);
  }, [state.hasAnswered]);

  const answer = async (choice: number) => {
    if (state.hasAnswered || revealed || pending !== null) return;
    setPending(choice);
    const ok = await onAnswer(choice);
    if (!ok) {
      setPending(null);
      setNotice(t("answerNotSent"));
    }
  };

  if (!question) {
    return <p className="muted">{t("waitingNextQuestion")}</p>;
  }

  return (
    <div className="controller">
      <div className="controller-top">
        <div className="controller-player">
          <span className="controller-hello">{t("playingAs")}</span>
          <strong>{playerName}</strong>
        </div>
        <div className="controller-score">
          <strong>{state.myScore.toLocaleString()}</strong>
          <span>{t("points")}</span>
        </div>
      </div>

      <div className="controller-meta">
        <span>
          {t("questionOf")} {state.round} {t("of")} {state.totalRounds}
        </span>
        <Badge tone="primary">{t("quickGuess")}</Badge>
      </div>

      {!revealed ? (
        <TimerBar
          endsAt={state.phaseEndsAt}
          durationMs={state.seconds * 1000}
          serverOffset={serverOffset}
        />
      ) : null}

      <h1 className="controller-question">{question.text}</h1>

      <div className="answer-grid" role="group" aria-label={t("answerChoices")}>
        {question.choices.map((choice, index) => {
          const selected = state.myChoice === index;
          const correct = revealed && state.correctIndex === index;
          const wrong = revealed && selected && !correct;
          return (
            <button
              key={`${question.index}-${index}`}
              type="button"
              className={`answer-button${selected ? " is-selected" : ""}${
                correct ? " is-correct" : ""
              }${wrong ? " is-wrong" : ""}`}
              onClick={() => void answer(index)}
              disabled={state.hasAnswered || revealed || pending !== null}
              aria-pressed={selected}
            >
              <span className="answer-letter">{LETTERS[index] ?? "?"}</span>
              <span className="answer-text">{choice}</span>
            </button>
          );
        })}
      </div>

      {notice ? <p className="form-error">{notice}</p> : null}

      {state.hasAnswered && !revealed ? (
        <p className="controller-status" role="status">
          {t("answerLockedWinners")}
        </p>
      ) : null}

      {revealed ? (
        <div
          className={`controller-result ${state.isCorrect ? "is-correct" : "is-wrong"}`}
          role="status"
        >
          <div className="controller-result-head">
            <strong>
              {state.isCorrect
                ? t("youAreWinner")
                : state.myChoice === null
                  ? t("noAnswer")
                  : t("notThisTime")}
            </strong>
            {state.pointsGained ? (
              <span className="points-pop">+{state.pointsGained}</span>
            ) : null}
          </div>
          {state.fact ? <p>{state.fact}</p> : null}
          {state.winners && state.winners.length > 0 ? (
            <p className="muted">{t("winners")}: {state.winners.join(", ")}</p>
          ) : null}
        </div>
      ) : null}

      {revealed && state.leaderboard.length > 0 ? (
        <div className="controller-board">
          <h3>{t("standings")}</h3>
          <Leaderboard entries={state.leaderboard} limit={5} />
        </div>
      ) : null}
    </div>
  );
}
