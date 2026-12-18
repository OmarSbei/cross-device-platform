import { useEffect, useState } from "react";
import type { WolvesControllerState } from "@tessera/game-wolves";
import { Avatar, Badge, Button, Card } from "@tessera/ui";
import { TimerBar } from "./TimerBar";
import { Leaderboard } from "./Leaderboard";
import { useI18n, type TKey } from "../lib/i18n";

const PHASE_KEY: Record<WolvesControllerState["phase"], TKey> = {
  night: "night",
  dawn: "dawn",
  discussion: "discussion",
  vote: "vote",
  finished: "finished",
};

export function WolvesController({
  state,
  serverOffset,
  onAction,
  playerName,
}: {
  state: WolvesControllerState;
  serverOffset: number;
  onAction: (type: "night" | "vote", targetId: string) => Promise<string | null>;
  playerName: string;
}) {
  const { t } = useI18n();
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    setPending(null);
  }, [state.phase, state.round]);

  const act = async (targetId: string) => {
    if (!state.actionKind || state.hasActed || pending) return;
    setPending(targetId);
    setError(null);
    const failure = await onAction(state.actionKind, targetId);
    if (failure) {
      setError(failure);
      setPending(null);
    }
  };

  if (state.phase === "finished") {
    const won =
      state.winner === "wolves" ? state.role === "werewolf" : state.role !== "werewolf";
    return (
      <Card className="phone-card results-card" tone="raised">
        <Badge tone={won ? "success" : "danger"}>
          {state.winner === "wolves" ? t("wolvesWin") : t("villageWins")}
        </Badge>
        <h1>{won ? t("yourSideWon") : t("yourSideLost")}</h1>
        <p className="muted">
          {t("youWereA")} {state.roleLabel.toLowerCase()}.
          {state.alive ? ` ${t("youSurvived")}` : ` ${t("youEliminated")}`}
        </p>
        {state.results ? (
          <Leaderboard entries={state.results.ranking} highlightId={undefined} />
        ) : null}
      </Card>
    );
  }

  const revealed = state.phase === "dawn";
  const actionLabel = state.actionKind === "vote" ? t("voteToRemove") : t("chooseTarget");
  const roleClass = `wolves-role wolves-role--${state.role}`;

  return (
    <div className="controller">
      <div className="controller-top">
        <div className="controller-player">
          <span className="controller-hello">{t("playingAs")}</span>
          <strong>{playerName}</strong>
        </div>
        <Badge tone={state.alive ? "success" : "danger"}>
          {state.alive ? t("alive") : t("out")}
        </Badge>
      </div>

      <div className={roleClass}>
        <div className="wolves-role-head">
          <span>{t("yourSecretRole")}</span>
          <strong>{state.roleLabel}</strong>
        </div>
        <p>{state.hint}</p>
        {state.teammates.length > 0 ? (
          <p className="wolves-role-pack">
            {t("yourPack")}: {state.teammates.map((mate) => mate.name).join(", ")}
          </p>
        ) : null}
        {state.notes.length > 0 ? (
          <ul className="wolves-notes">
            {state.notes.map((note) => (
              <li key={note.targetId}>
                {note.name}: <strong>{note.role}</strong>
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      <div className="controller-meta">
        <span>
          {t("nightRound")} {state.round} · {t(PHASE_KEY[state.phase])}
        </span>
      </div>

      {state.phase !== "discussion" ? (
        <TimerBar
          endsAt={state.phaseEndsAt}
          durationMs={state.actionKind === "vote" ? 30_000 : 45_000}
          serverOffset={serverOffset}
        />
      ) : null}

      {state.phase === "discussion" ? (
        <Card tone="outline" className="wolves-talk">
          <h2>{t("talkItOut")}</h2>
          <p className="muted">{t("talkDesc")}</p>
        </Card>
      ) : null}

      {state.phase === "dawn" ? (
        <Card tone="outline" className="wolves-talk">
          <h2>{t("dawn")}</h2>
          <p className="muted">
            {state.lastNight?.saved
              ? t("doctorSaved")
              : state.lastNight?.victimName
                ? `${state.lastNight.victimName} ${t("takenInNight")}`
                : t("noOneTaken")}
          </p>
        </Card>
      ) : null}

      {state.actionKind && state.alive ? (
        <section className="wolves-actions">
          <h3>{state.hasActed ? t("choiceLocked") : actionLabel}</h3>
          {state.hasActed ? (
            <p className="controller-status" role="status">
              {t("waitOthers")}
            </p>
          ) : (
            <div className="wolves-targets">
              {state.targets.map((target) => (
                <button
                  key={target.id}
                  type="button"
                  className={`wolves-target${
                    state.myTargetId === target.id ? " is-selected" : ""
                  }`}
                  onClick={() => void act(target.id)}
                  disabled={pending !== null}
                >
                  <Avatar id={target.id} name={target.name} size={34} />
                  <span>{target.name}</span>
                </button>
              ))}
            </div>
          )}
          {error ? <p className="form-error">{error}</p> : null}
        </section>
      ) : null}

      {!state.alive ? (
        <Card tone="outline" className="wolves-talk">
          <h2>{t("youAreOut")}</h2>
          <p className="muted">{t("outDesc")}</p>
        </Card>
      ) : null}

      {state.log.length > 0 ? (
        <div className="wolves-log-wrap">
          <h3>{t("latest")}</h3>
          <ul className="wolves-log">
            {state.log.map((entry) => (
              <li key={`${entry.at}-${entry.text}`}>{entry.text}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <Button variant="ghost" onClick={() => window.location.assign("/")}>
        {t("leave")}
      </Button>
    </div>
  );
}
