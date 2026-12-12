import type { WolvesDisplayState } from "@tessera/game-wolves";
import { Avatar, Badge, Card, Logo } from "@tessera/ui";
import { Leaderboard } from "./Leaderboard";
import { useRemaining, secondsLeft } from "../lib/useRemaining";

const PHASE_LABEL: Record<WolvesDisplayState["phase"], string> = {
  night: "Night",
  dawn: "Dawn",
  discussion: "Discussion",
  vote: "Vote",
  finished: "Finished",
};

export function WolvesStage({
  state,
  serverOffset,
}: {
  state: WolvesDisplayState;
  serverOffset: number;
}) {
  const remaining = useRemaining(state.phaseEndsAt, serverOffset);
  const phase = PHASE_LABEL[state.phase];
  const champion = state.results?.ranking[0];

  if (state.phase === "finished") {
    const wolvesWin = state.winner === "wolves";
    const winners = state.alive
      .filter((player) =>
        wolvesWin ? player.role === "werewolf" : player.role !== "werewolf",
      )
      .map((player) => player.name);
    return (
      <div className="tv-stage tv-finish">
        <header className="tv-top">
          <Logo size={34} />
          <Badge tone={wolvesWin ? "danger" : "success"}>
            {wolvesWin ? "Wolves win" : "Village wins"}
          </Badge>
          <span className="tv-round-index">{state.round} nights</span>
        </header>
        <Card className="tv-champion" tone="raised">
          <p className="tv-champion-label">Winning side</p>
          <h1>{wolvesWin ? "The werewolves" : "The village"}</h1>
          <p className="tv-champion-score">
            {winners.length > 0 ? winners.join(" · ") : "Everyone fell"}
          </p>
        </Card>
        <div className="tv-finish-grid">
          <Card>
            <h2>Roles</h2>
            <ul className="wolves-role-list">
              {state.alive.map((player) => (
                <li key={player.id} className={player.alive ? "" : "is-out"}>
                  <span>{player.name}</span>
                  <strong>{player.role ?? "?"}</strong>
                </li>
              ))}
            </ul>
          </Card>
          <Card>
            <h2>Final scores</h2>
            <Leaderboard entries={state.results?.ranking ?? []} limit={12} />
            {champion ? (
              <p className="muted">Top score: {champion.score.toLocaleString()}</p>
            ) : null}
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="tv-stage wolves-stage">
      <header className="tv-top">
        <Logo size={34} />
        <div className="tv-round">
          <span className="tv-round-index">
            Night {state.round} · {phase}
          </span>
          <Badge tone={state.phase === "night" ? "primary" : "accent"}>
            {state.aliveCount} of {state.playerCount} alive
          </Badge>
        </div>
        <div className="tv-clock">
          <strong>{secondsLeft(remaining)}</strong>
        </div>
      </header>

      <main className="wolves-main">
        <section className="wolves-village">
          {state.alive.map((player) => (
            <div
              key={player.id}
              className={`wolves-villager${player.alive ? "" : " is-out"}`}
            >
              <Avatar id={player.id} name={player.name} size={54} />
              <span>{player.name}</span>
              {!player.alive ? <small>Out</small> : null}
            </div>
          ))}
        </section>

        <aside className="wolves-news">
          <h2>
            {state.phase === "night"
              ? "The village sleeps"
              : state.phase === "vote"
                ? "Vote for a suspect"
                : "What happened"}
          </h2>
          {state.lastNight ? (
            <p className={state.lastNight.saved ? "is-saved" : "is-loss"}>
              {state.lastNight.saved
                ? `${state.lastNight.victimName} was saved by the doctor.`
                : state.lastNight.victimName
                  ? `${state.lastNight.victimName} was taken in the night.`
                  : "No one was taken."}
            </p>
          ) : null}
          {state.lastVote ? (
            <p className={state.lastVote.eliminatedId ? "is-loss" : "muted"}>
              {state.lastVote.tied
                ? "The vote was tied. Nobody left."
                : state.lastVote.name
                  ? `${state.lastVote.name} was voted out (${state.lastVote.role}).`
                  : "Nobody was voted out."}
            </p>
          ) : null}
          <ul className="wolves-log">
            {state.log.map((entry) => (
              <li key={`${entry.at}-${entry.text}`}>{entry.text}</li>
            ))}
          </ul>
        </aside>
      </main>
    </div>
  );
}
