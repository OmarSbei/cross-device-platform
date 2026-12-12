import { useEffect, useState } from "react";
import type { GameCatalogEntry, RoomView } from "@tessera/contracts";
import { Badge, Button, Card } from "@tessera/ui";

interface ActionResponse {
  ok: boolean;
  message?: string;
}

interface HostPanelProps {
  view: RoomView;
  games: GameCatalogEntry[] | null;
  catalogLoading: boolean;
  catalogError: string | null;
  onSelectGame: (
    gameId: string,
    settings?: Record<string, unknown>,
  ) => Promise<ActionResponse>;
  onStart: () => Promise<ActionResponse>;
  variant?: "default" | "tv";
}

const ROUND_OPTIONS = [5, 8, 10, 12];
const TIME_OPTIONS = [15, 20, 30];

export function HostPanel({
  view,
  games,
  catalogLoading,
  catalogError,
  onSelectGame,
  onStart,
  variant = "default",
}: HostPanelProps) {
  const [rounds, setRounds] = useState(8);
  const [secondsPerQuestion, setSecondsPerQuestion] = useState(20);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [changing, setChanging] = useState(false);

  const selected = games?.find((game) => game.id === view.room.gameId) ?? null;
  const playerCount = view.room.players.filter((player) =>
    player.roles.includes("player"),
  ).length;
  const playable = (games ?? []).filter((game) => game.playable);

  useEffect(() => {
    setNotice(null);
    const settings = view.room.settings as {
      rounds?: number;
      secondsPerQuestion?: number;
    };
    if (view.room.gameId) {
      setRounds(settings.rounds ?? 8);
      setSecondsPerQuestion(settings.secondsPerQuestion ?? 20);
    }
    // Only resync when the selected game or its stored settings change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view.room.gameId, view.room.settings]);

  const choose = async (game: GameCatalogEntry) => {
    setBusy(true);
    const response = await onSelectGame(game.id, { rounds, secondsPerQuestion });
    setBusy(false);
    if (!response.ok) setNotice(response.message ?? "Could not select that game");
    else setChanging(false);
  };

  const start = async () => {
    setBusy(true);
    // Apply the visible settings, then start with the same values.
    if (selected) {
      const applied = await onSelectGame(selected.id, {
        rounds,
        secondsPerQuestion,
      });
      if (!applied.ok) {
        setBusy(false);
        setNotice(applied.message ?? "Could not apply the game settings");
        return;
      }
    }
    const response = await onStart();
    setBusy(false);
    if (!response.ok) setNotice(response.message ?? "Could not start the game");
  };

  const showPicker = !selected || changing;

  return (
    <Card tone={variant === "tv" ? "raised" : "default"} className="host-panel">
      <div className="host-panel-head">
        <Badge tone="accent">Host controls</Badge>
        <span className="host-panel-players">
          {playerCount} {playerCount === 1 ? "player" : "players"} ready
        </span>
      </div>

      {catalogError ? <p className="form-error">{catalogError}</p> : null}
      {catalogLoading && !games ? <p className="muted">Loading games…</p> : null}

      {showPicker ? (
        <>
          <h3>Choose a game</h3>
          <div className="host-game-grid">
            {playable.map((game) => {
              const tooFew = playerCount < game.minPlayers;
              return (
                <button
                  key={game.id}
                  type="button"
                  className="host-game-option"
                  onClick={() => void choose(game)}
                  disabled={busy}
                  style={{ borderColor: `${game.accent}44` }}
                >
                  <span className="host-game-accent" style={{ background: game.accent }} />
                  <span className="host-game-title">{game.name}</span>
                  <span className="host-game-meta">
                    {game.minPlayers}–{game.maxPlayers} players · {game.estimatedMinutes} min
                  </span>
                  <span className="host-game-tagline">{game.tagline}</span>
                  {tooFew ? (
                    <span className="host-game-note">
                      Needs at least {game.minPlayers}{" "}
                      {game.minPlayers === 1 ? "player" : "players"}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </>
      ) : null}

      {selected && !changing ? (
        <div className="host-game-selected">
          <div>
            <h3>{selected.name}</h3>
            <p className="muted">{selected.tagline}</p>
          </div>
          <Badge tone={playerCount >= selected.minPlayers ? "success" : "warning"}>
            {playerCount >= selected.minPlayers
              ? "Ready to start"
              : `Waiting for ${selected.minPlayers - playerCount} more`}
          </Badge>
          <div className="host-settings">
            <label className="host-setting">
              <span>Rounds</span>
              <select
                className="ts-input"
                value={rounds}
                onChange={(event) => setRounds(Number(event.target.value))}
              >
                {ROUND_OPTIONS.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </label>
            <label className="host-setting">
              <span>Seconds per question</span>
              <select
                className="ts-input"
                value={secondsPerQuestion}
                onChange={(event) => setSecondsPerQuestion(Number(event.target.value))}
              >
                {TIME_OPTIONS.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="host-hint">
            Your settings apply when you press Start. Everyone who is in the room
            can play.
          </p>
          <div className="host-actions">
            <Button
              variant="accent"
              size="lg"
              onClick={() => void start()}
              disabled={busy || playerCount < selected.minPlayers}
            >
              Start {selected.name}
            </Button>
            <Button
              variant="ghost"
              onClick={() => setChanging(true)}
              disabled={busy}
            >
              Change game
            </Button>
          </div>
        </div>
      ) : null}

      {notice ? <p className="form-error">{notice}</p> : null}
    </Card>
  );
}
