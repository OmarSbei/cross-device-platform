import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import type { TriviaControllerState } from "@tessera/game-trivia";
import type { GuessControllerState } from "@tessera/game-guess";
import type { WolvesControllerState } from "@tessera/game-wolves";
import type { GameResults } from "@tessera/game-engine";
import { Badge, Button, Card, Logo, Spinner } from "@tessera/ui";
import { PlayerStrip } from "../components/PlayerStrip";
import { HostPanel } from "../components/HostPanel";
import { Leaderboard } from "../components/Leaderboard";
import { TriviaController } from "../components/TriviaController";
import { GuessController } from "../components/GuessController";
import { WolvesController } from "../components/WolvesController";
import { SiteCredit } from "../components/SiteCredit";
import { shareRoom } from "../lib/share";
import { useRoom } from "../lib/useRoom";
import { useCatalog } from "../lib/useCatalog";
import { ordinal } from "../lib/useRemaining";
import { getSavedName, getToken, saveName } from "../lib/identity";
import { SERVER_URL } from "../lib/serverUrl";

export function PlayPage() {
  const { code } = useParams<{ code: string }>();
  if (!code) return <Navigate to="/join" replace />;
  return <PlayRoom code={code.toUpperCase()} />;
}

function PlayRoom({ code }: { code: string }) {
  const [ready, setReady] = useState(
    () => Boolean(getSavedName()) || Boolean(getToken()),
  );
  const [name, setName] = useState(getSavedName());

  if (!ready) {
    return <NameGate code={code} name={name} setName={setName} onReady={() => setReady(true)} />;
  }
  return <PlaySession code={code} />;
}

function NameGate({
  code,
  name,
  setName,
  onReady,
}: {
  code: string;
  name: string;
  setName: (value: string) => void;
  onReady: () => void;
}) {
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (name.trim().length === 0) return;
    saveName(name);
    onReady();
  };

  return (
    <div className="phone-shell">
      <header className="phone-header">
        <Link to="/" className="brand-link">
          <Logo size={26} />
        </Link>
        <span className="phone-room">Room {code}</span>
        <span />
      </header>
      <main className="phone-main">
        <Card className="phone-card" tone="raised">
          <Badge tone="accent">Almost in</Badge>
          <h1>What should we call you?</h1>
          <p className="muted">
            This name shows on the shared screen. You can play as a guest.
          </p>
          <form className="name-form" onSubmit={submit}>
            <input
              className="ts-input"
              value={name}
              onChange={(event) => setName(event.target.value.slice(0, 20))}
              placeholder="Your name"
              maxLength={20}
              autoFocus
              aria-label="Your name"
            />
            <Button type="submit" size="lg" block disabled={name.trim().length === 0}>
              Join room {code}
            </Button>
          </form>
          <p className="muted small">
            Or <Link to="/join">enter another code</Link>.
          </p>
        </Card>
      </main>
    </div>
  );
}

function PlaySession({ code }: { code: string }) {
  const navigate = useNavigate();
  const room = useRoom({ mode: "join", code, roles: ["player"] });
  const catalog = useCatalog();
  const [actionError, setActionError] = useState<string | null>(null);
  const view = room.view;
  const gameId = view?.room.gameId;
  const rawController = view?.game?.controller;
  const isTriviaLike =
    !!gameId && gameId !== "quick-guess" && gameId !== "wolves-classic";
  const triviaController = isTriviaLike
    ? (rawController as TriviaControllerState | undefined)
    : undefined;
  const guessController =
    gameId === "quick-guess"
      ? (rawController as GuessControllerState | undefined)
      : undefined;
  const wolvesController =
    gameId === "wolves-classic"
      ? (rawController as WolvesControllerState | undefined)
      : undefined;
  const controller = triviaController ?? guessController ?? wolvesController;
  const serverOffset = useMemo(
    () => (view ? view.serverNow - Date.now() : 0),
    [view],
  );

  useEffect(() => {
    if (room.toast) setActionError(room.toast.message);
  }, [room.toast]);

  const answer = async (choiceIndex: number): Promise<boolean> => {
    if (!controller || !("round" in controller)) return false;
    setActionError(null);
    const response = await room.answer(controller.round, choiceIndex);
    if (!response.ok) {
      setActionError(response.message);
      return false;
    }
    return true;
  };

  const wolvesAction = async (
    type: "night" | "vote",
    targetId: string,
  ): Promise<string | null> => {
    const response = await room.action(type, { targetId });
    if (!response.ok) {
      setActionError(response.message);
      return response.message;
    }
    return null;
  };

  const rematch = async () => {
    setActionError(null);
    const response = await room.rematch();
    if (!response.ok) setActionError(response.message);
  };

  const leave = async () => {
    await room.leave();
    navigate("/");
  };

  const selectedGame =
    catalog.games?.find((game) => game.id === view?.room.gameId) ?? null;
  const finished = view?.room.status === "finished";
  const playing = view?.room.status === "playing";
  const myRank =
    controller?.results?.ranking.find((entry) => entry.playerId === view?.you?.id)?.rank ?? 1;

  return (
    <div className="phone-shell">
      <header className="phone-header">
        <Link to="/" className="brand-link" aria-label="Tessera home">
          <Logo size={26} />
        </Link>
        <span className="phone-room">Room {code}</span>
        <span
          className={`conn-dot conn-dot--${room.phase}`}
          title={room.phase === "joined" ? "Connected" : room.phase}
          aria-label={`Connection: ${room.phase}`}
        />
      </header>

      <main className="phone-main">
        {room.phase === "reconnecting" ? (
          <div className="reconnect-banner" role="status">
            Connection lost. Reconnecting…
          </div>
        ) : null}

        {actionError ? (
          <div className="inline-error" role="alert">
            <span>{actionError}</span>
            <button type="button" onClick={() => setActionError(null)} aria-label="Dismiss">
              ×
            </button>
          </div>
        ) : null}

        {room.error ? (
          <Card className="phone-card" tone="raised">
            <Badge tone="danger">{room.error.code.replace(/_/g, " ")}</Badge>
            <h1>Can&apos;t join this room</h1>
            <p className="muted">{room.error.message}</p>
            <div className="stack">
              <Button variant="secondary" onClick={() => navigate("/join")}>
                Try another code
              </Button>
              <Button variant="ghost" onClick={() => navigate("/")}>
                Back home
              </Button>
            </div>
          </Card>
        ) : null}

        {!room.error && !view ? (
          <div className="phone-loading">
            <Spinner size={28} />
            <p>Joining room {code}…</p>
            {room.phase === "error" ? (
              <p className="muted small">Check that the server runs at {SERVER_URL}.</p>
            ) : null}
          </div>
        ) : null}

        {view && !finished && !playing ? (
          <Card className="phone-card lobby-card" tone="raised">
            <Badge tone="accent">Lobby</Badge>
            <h1>You&apos;re in.</h1>
            <p className="muted">Keep this page open. The host starts the game.</p>

            <div className="lobby-code-line">
              <span>Room</span>
              <strong>{code}</strong>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                void shareRoom(code, selectedGame?.name);
              }}
            >
              Share invite
            </Button>

            <section>
              <h3>In the room ({view.room.players.length})</h3>
              <PlayerStrip players={view.room.players} />
            </section>

            {selectedGame ? (
              <section className="game-intro">
                <div className="game-intro-head">
                  <h3>{selectedGame.name}</h3>
                  <Badge tone="primary">{selectedGame.estimatedMinutes} min</Badge>
                </div>
                <p className="muted">{selectedGame.tagline}</p>
                <ol className="rules-list">
                  {selectedGame.rules.map((rule) => (
                    <li key={rule}>{rule}</li>
                  ))}
                </ol>
              </section>
            ) : null}

            {view.you?.isCreator ? (
              <HostPanel
                view={view}
                games={catalog.games}
                catalogLoading={catalog.loading}
                catalogError={catalog.error}
                onSelectGame={room.selectGame}
                onStart={room.startGame}
              />
            ) : (
              <p className="waiting-note">
                {selectedGame
                  ? "Waiting for the host to start…"
                  : "Waiting for the host to choose a game…"}
              </p>
            )}

            <Button variant="ghost" onClick={() => void leave()}>
              Leave room
            </Button>
          </Card>
        ) : null}

        {view && playing && triviaController ? (
          <TriviaController
            state={triviaController}
            serverOffset={serverOffset}
            onAnswer={answer}
            playerName={view.you?.name ?? "Player"}
          />
        ) : null}

        {view && playing && guessController ? (
          <GuessController
            state={guessController}
            serverOffset={serverOffset}
            onAnswer={answer}
            playerName={view.you?.name ?? "Player"}
          />
        ) : null}

        {view && playing && wolvesController ? (
          <WolvesController
            state={wolvesController}
            serverOffset={serverOffset}
            onAction={wolvesAction}
            playerName={view.you?.name ?? "Player"}
          />
        ) : null}

        {view && finished && wolvesController ? (
          <WolvesController
            state={wolvesController}
            serverOffset={serverOffset}
            onAction={wolvesAction}
            playerName={view.you?.name ?? "Player"}
          />
        ) : null}

        {view && finished && !wolvesController && controller ? (
          <Card className="phone-card results-card" tone="raised">
            <Badge tone="accent">Final results</Badge>
            <h1>
              {myRank === 1 ? "You win!" : `You finished ${ordinal(myRank)}`}
            </h1>
            <p className="big-score">
              {((controller as { myScore?: number }).myScore ?? 0).toLocaleString()}
              <span> points</span>
            </p>
            <Leaderboard
              entries={
                ((controller as { leaderboard?: GameResults["ranking"] })
                  .leaderboard ?? []) as GameResults["ranking"]
              }
              highlightId={view.you?.id}
            />
            {view.you?.isCreator ? (
              <Button size="lg" block onClick={() => void rematch()}>
                Start a rematch
              </Button>
            ) : (
              <p className="muted">The host can start a rematch.</p>
            )}
            <Button variant="ghost" onClick={() => void leave()}>
              Leave room
            </Button>
          </Card>
        ) : null}

        {view && playing && !controller ? (
          <div className="phone-loading">
            <Spinner size={26} />
            <p>Starting the game…</p>
          </div>
        ) : null}
      </main>
      <SiteCredit />
    </div>
  );
}
