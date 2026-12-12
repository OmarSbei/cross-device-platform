import { useEffect, useState } from "react";
import type { WolvesControllerState } from "@tessera/game-wolves";
import { Avatar, Badge, Button, Card } from "@tessera/ui";
import { TimerBar } from "./TimerBar";
import { Leaderboard } from "./Leaderboard";

const PHASE_LABEL: Record<WolvesControllerState["phase"], string> = {
  night: "Night",
  dawn: "Dawn",
  discussion: "Discussion",
  vote: "Village vote",
  finished: "Finished",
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
          {state.winner === "wolves" ? "Wolves win" : "Village wins"}
        </Badge>
        <h1>{won ? "Your side won" : "Your side lost"}</h1>
        <p className="muted">
          You were a {state.roleLabel.toLowerCase()}.
          {state.alive ? " You survived." : " You were eliminated."}
        </p>
        {state.results ? (
          <Leaderboard entries={state.results.ranking} highlightId={undefined} />
        ) : null}
      </Card>
    );
  }

  const revealed = state.phase === "dawn";
  const actionLabel =
    state.actionKind === "vote" ? "Vote to remove" : "Choose a target";
  const roleClass = `wolves-role wolves-role--${state.role}`;

  return (
    <div className="controller">
      <div className="controller-top">
        <div className="controller-player">
          <span className="controller-hello">Playing as</span>
          <strong>{playerName}</strong>
        </div>
        <Badge tone={state.alive ? "success" : "danger"}>
          {state.alive ? "Alive" : "Out"}
        </Badge>
      </div>

      <div className={roleClass}>
        <div className="wolves-role-head">
          <span>Your secret role</span>
          <strong>{state.roleLabel}</strong>
        </div>
        <p>{state.hint}</p>
        {state.teammates.length > 0 ? (
          <p className="wolves-role-pack">
            Your pack: {state.teammates.map((mate) => mate.name).join(", ")}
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
          Night {state.round} · {PHASE_LABEL[state.phase]}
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
          <h2>Talk it out</h2>
          <p className="muted">
            Who voted strangely? Who was too quiet? The vote starts when the timer
            ends.
          </p>
        </Card>
      ) : null}

      {state.phase === "dawn" ? (
        <Card tone="outline" className="wolves-talk">
          <h2>Dawn</h2>
          <p className="muted">
            {state.lastNight?.saved
              ? "The doctor saved the target."
              : state.lastNight?.victimName
                ? `${state.lastNight.victimName} was taken in the night.`
                : "No one was taken."}
          </p>
        </Card>
      ) : null}

      {state.actionKind && state.alive ? (
        <section className="wolves-actions">
          <h3>{state.hasActed ? "Choice locked" : actionLabel}</h3>
          {state.hasActed ? (
            <p className="controller-status" role="status">
              Wait for the other devices. You can change nothing until the next
              phase.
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
          <h2>You are out</h2>
          <p className="muted">
            Stay quiet and watch. The game ends when one side wins.
          </p>
        </Card>
      ) : null}

      {state.log.length > 0 ? (
        <div className="wolves-log-wrap">
          <h3>Latest</h3>
          <ul className="wolves-log">
            {state.log.map((entry) => (
              <li key={`${entry.at}-${entry.text}`}>{entry.text}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <Button variant="ghost" onClick={() => window.location.assign("/")}>
        Leave
      </Button>
    </div>
  );
}
