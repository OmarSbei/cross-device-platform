import { useEffect, useState } from "react";
import type { TriviaControllerState } from "@tessera/game-trivia";
import { Badge } from "@tessera/ui";
import { TimerBar } from "./TimerBar";
import { Leaderboard } from "./Leaderboard";
import { ordinal } from "../lib/useRemaining";
import { useI18n } from "../lib/i18n";

const LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H"];

export function TriviaController({
  state,
  serverOffset,
  onAnswer,
  playerName,
}: {
  state: TriviaControllerState;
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

  const answer = async (choiceIndex: number) => {
    if (state.hasAnswered || revealed || pending !== null) return;
    setPending(choiceIndex);
    setNotice(null);
    const ok = await onAnswer(choiceIndex);
    if (!ok) {
      setPending(null);
      setNotice(t("answerNotSent"));
    }
  };

  if (!question) {
    return (
      <div className="controller">
        <p className="muted">{t("waitingNextQuestion")}</p>
      </div>
    );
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
        <span>
          {ordinal(state.rank)} {t("of")} {state.totalPlayers}
        </span>
        {state.myStreak > 1 ? (
          <Badge tone="warning">{state.myStreak} {t("streak")}</Badge>
        ) : null}
      </div>

      {!revealed ? (
        <TimerBar
          endsAt={state.phaseEndsAt}
          durationMs={state.secondsPerQuestion * 1000}
          serverOffset={serverOffset}
        />
      ) : null}

      <h1 className="controller-question">{question.text}</h1>
      <p className="controller-category">
        {question.categoryLabel} · {question.difficulty}
      </p>

      <div className="answer-grid" role="group" aria-label={t("answerChoices")}>
        {question.choices.map((choice, index) => {
          const selected = state.myChoice === index;
          const isCorrect = revealed && state.correctIndex === index;
          const isWrongPick = revealed && selected && state.correctIndex !== index;
          const classes = [
            "answer-button",
            selected ? "is-selected" : "",
            isCorrect ? "is-correct" : "",
            isWrongPick ? "is-wrong" : "",
          ]
            .filter(Boolean)
            .join(" ");
          return (
            <button
              key={`${question.index}-${index}`}
              type="button"
              className={classes}
              onClick={() => void answer(index)}
              disabled={state.hasAnswered || revealed || pending !== null}
              aria-pressed={selected}
            >
              <span className="answer-letter">{LETTERS[index] ?? "?"}</span>
              <span className="answer-text">{choice}</span>
              {selected ? <span className="answer-check">✓</span> : null}
            </button>
          );
        })}
      </div>

      {notice ? <p className="form-error">{notice}</p> : null}

      {state.hasAnswered && !revealed ? (
        <p className="controller-status" role="status">
          {t("answerLocked")}
        </p>
      ) : null}

      {!state.hasAnswered && !revealed ? (
        <p className="controller-status muted">{t("tapOne")}</p>
      ) : null}

      {revealed ? (
        <div
          className={`controller-result ${state.isCorrect ? "is-correct" : "is-wrong"}`}
          role="status"
        >
          <div className="controller-result-head">
            <strong>{state.isCorrect ? t("correct") : t("notThisTime")}</strong>
            {state.pointsGained !== null && state.pointsGained > 0 ? (
              <span className="points-pop">+{state.pointsGained.toLocaleString()}</span>
            ) : null}
          </div>
          {state.explanation ? <p>{state.explanation}</p> : null}
          <p className="muted">
            {t("score")} {state.myScore.toLocaleString()} · {ordinal(state.rank)} {t("of")}{" "}
            {state.totalPlayers}
          </p>
        </div>
      ) : null}

      {revealed && state.leaderboard.length > 0 ? (
        <div className="controller-board">
          <h3>{t("standings")}</h3>
          <Leaderboard
            entries={state.leaderboard}
            highlightId={undefined}
            limit={5}
          />
        </div>
      ) : null}
    </div>
  );
}
