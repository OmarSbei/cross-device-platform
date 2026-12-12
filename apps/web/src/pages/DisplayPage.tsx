import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import type { TriviaDisplayState } from "@tessera/game-trivia";
import type { GuessDisplayState } from "@tessera/game-guess";
import type { WolvesDisplayState } from "@tessera/game-wolves";
import { Badge, Button, Card, Logo, Spinner } from "@tessera/ui";
import { HostPanel } from "../components/HostPanel";
import { PlayerStrip } from "../components/PlayerStrip";
import { QrCode } from "../components/QrCode";
import { RoomCode } from "../components/RoomCode";
import { TvStage } from "../components/TvStage";
import { GuessStage } from "../components/GuessStage";
import { WolvesStage } from "../components/WolvesStage";
import { SiteCredit } from "../components/SiteCredit";
import { shareRoom } from "../lib/share";
import { useRoom } from "../lib/useRoom";
import { useCatalog } from "../lib/useCatalog";
import { joinUrlFor, SERVER_URL } from "../lib/serverUrl";

export function DisplayPage() {
  const { code } = useParams<{ code?: string }>();
  const [params] = useSearchParams();
  const autoGame = params.get("game");
  if (code) return <DisplayRoom code={code.toUpperCase()} autoGame={autoGame} />;
  return <CreateDisplay autoGame={autoGame} />;
}

function CreateDisplay({ autoGame }: { autoGame: string | null }) {
  const navigate = useNavigate();
  const room = useRoom({
    mode: "create",
    roles: ["display"],
    hostName: "Host",
    tokenScope: "display",
  });

  useEffect(() => {
    if (!room.view) return;
    const query = autoGame ? `?game=${encodeURIComponent(autoGame)}` : "";
    navigate(`/display/${room.view.room.code}${query}`, { replace: true });
  }, [room.view, autoGame, navigate]);

  return (
    <div className="tv-shell tv-shell--center">
      <Logo size={40} />
      {room.view ? (
        <p className="tv-boot">Room created. Opening the screen…</p>
      ) : (
        <>
          <Spinner size={30} />
          <h1 className="tv-boot-title">Preparing your screen</h1>
          <p className="tv-boot">
            {room.error
              ? room.error.message
              : "Creating a room and connecting to the server…"}
          </p>
          {room.phase === "error" ? (
            <Card tone="outline" className="tv-boot-error">
              <p>
                The server is not reachable at <strong>{SERVER_URL}</strong>. Start
                it with <code>pnpm dev:server</code> and reload this page.
              </p>
              <Button onClick={() => window.location.reload()}>Try again</Button>
            </Card>
          ) : null}
        </>
      )}
      <Link to="/" className="text-link">
        Back home
      </Link>
    </div>
  );
}

function DisplayRoom({ code, autoGame }: { code: string; autoGame: string | null }) {
  const room = useRoom({
    mode: "join",
    code,
    roles: ["display"],
    tokenScope: "display",
  });
  const catalog = useCatalog();
  const [actionError, setActionError] = useState<string | null>(null);
  const [shareNote, setShareNote] = useState<string | null>(null);
  const autoApplied = useRef(false);

  const view = room.view;
  const gameId = view?.room.gameId;
  const rawDisplay = view?.game?.display;
  const isTriviaLike =
    !!gameId && gameId !== "quick-guess" && gameId !== "wolves-classic";
  const display = isTriviaLike
    ? (rawDisplay as TriviaDisplayState | undefined)
    : undefined;
  const guessDisplay =
    gameId === "quick-guess"
      ? (rawDisplay as GuessDisplayState | undefined)
      : undefined;
  const wolvesDisplay =
    gameId === "wolves-classic"
      ? (rawDisplay as WolvesDisplayState | undefined)
      : undefined;
  const serverOffset = view ? view.serverNow - Date.now() : 0;
  const selectedGame =
    catalog.games?.find((game) => game.id === view?.room.gameId) ?? null;

  useEffect(() => {
    if (autoApplied.current) return;
    if (!autoGame || !view) return;
    if (view.room.status !== "lobby" || view.room.gameId) return;
    if (!view.you?.isCreator) return;
    autoApplied.current = true;
    void room.selectGame(autoGame).then((response) => {
      if (!response.ok) setActionError(response.message);
    });
  }, [autoGame, view, room]);

  const handleSelect = async (gameId: string, settings?: Record<string, unknown>) => {
    setActionError(null);
    const response = await room.selectGame(gameId, settings);
    if (!response.ok) setActionError(response.message);
    return response;
  };

  const handleStart = async () => {
    setActionError(null);
    const response = await room.startGame();
    if (!response.ok) setActionError(response.message);
    return response;
  };

  const handleRematch = async () => {
    setActionError(null);
    const response = await room.rematch();
    if (!response.ok) setActionError(response.message);
  };

  return (
    <div className={`tv-shell${view?.room.status === "lobby" ? " tv-shell--lobby" : ""}`}>
      {actionError ? (
        <div className="tv-toast" role="alert">
          {actionError}
          <button type="button" onClick={() => setActionError(null)} aria-label="Dismiss">
            ×
          </button>
        </div>
      ) : null}

      {room.error ? (
        <div className="tv-shell tv-shell--center">
          <Logo size={40} />
          <h1 className="tv-boot-title">This screen could not join</h1>
          <p className="tv-boot">{room.error.message}</p>
          <div className="tv-boot-actions">
            <Link to="/display" className="ts-btn ts-btn--primary">
              Create a new room
            </Link>
            <Link to="/" className="text-link">
              Back home
            </Link>
          </div>
        </div>
      ) : null}

      {!room.error && !view ? (
        <div className="tv-shell tv-shell--center">
          <Spinner size={30} />
          <h1 className="tv-boot-title">Connecting to room {code}</h1>
          <p className="tv-boot">This screen will show the game once it starts.</p>
        </div>
      ) : null}

      {view && view.room.status === "lobby" ? (
        <div className="tv-lobby">
          <section className="tv-join-card">
            <Badge tone="accent">Room open</Badge>
            <h1>Join the room</h1>
            <RoomCode code={code} size="xl" />
            <QrCode value={joinUrlFor(code)} size={200} />
            <p className="tv-join-copy">
              Scan with your phone camera, or open{" "}
              <strong>{typeof window !== "undefined" ? window.location.host : ""}</strong>{" "}
              and enter the code.
            </p>
            <button
              type="button"
              className="ts-btn ts-btn--secondary ts-btn--sm tv-share"
              onClick={() => {
                void shareRoom(code, selectedGame?.name).then((result) => {
                  setShareNote(
                    result === "shared"
                      ? "Invite sent."
                      : result === "copied"
                        ? "Link copied. Paste it in a chat."
                        : "Could not share the link.",
                  );
                });
              }}
            >
              Share invite
            </button>
            <button
              type="button"
              className="ts-btn ts-btn--ghost ts-btn--sm tv-share"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(code);
                  setShareNote("Room code copied.");
                } catch {
                  setShareNote("Could not copy the code.");
                }
              }}
            >
              Copy code
            </button>
            {shareNote ? <p className="tv-join-hint">{shareNote}</p> : null}
            <p className="tv-join-hint">
              {view.room.players.length} connected · up to {view.room.maxPlayers} players
            </p>
          </section>

          <section className="tv-lobby-side">
            <header className="tv-lobby-top">
              <Logo size={30} />
              <span className="tv-lobby-state">
                {view.room.gameId ? "Game selected" : "Waiting for a game"}
              </span>
            </header>

            <HostPanel
              variant="tv"
              view={view}
              games={catalog.games}
              catalogLoading={catalog.loading}
              catalogError={catalog.error}
              onSelectGame={handleSelect}
              onStart={handleStart}
            />

            <Card tone="outline" className="tv-roster">
              <h3>In the room</h3>
              {view.room.players.length > 0 ? (
                <PlayerStrip players={view.room.players} />
              ) : (
                <p className="muted">No devices yet. Open the code on a phone.</p>
              )}
            </Card>

            {selectedGame ? (
              <p className="tv-rules-note">
                {selectedGame.name}: {selectedGame.tagline}
              </p>
            ) : null}
          </section>

          <footer className="tv-footer">
            <Link to="/" className="text-link">
              Exit display
            </Link>
          </footer>
        </div>
      ) : null}

      {view && view.room.status === "playing" && display ? (
        <TvStage state={display} serverOffset={serverOffset} />
      ) : null}

      {view && view.room.status === "playing" && guessDisplay ? (
        <GuessStage state={guessDisplay} serverOffset={serverOffset} />
      ) : null}

      {view && view.room.status === "playing" && wolvesDisplay ? (
        <WolvesStage state={wolvesDisplay} serverOffset={serverOffset} />
      ) : null}

      {view &&
      view.room.status === "playing" &&
      !display &&
      !guessDisplay &&
      !wolvesDisplay ? (
        <div className="tv-shell tv-shell--center">
          <Spinner size={30} />
          <h1 className="tv-boot-title">Starting the game</h1>
        </div>
      ) : null}

      {view && view.room.status === "finished" && (display || guessDisplay || wolvesDisplay) ? (
        <>
          {display ? <TvStage state={display} serverOffset={serverOffset} /> : null}
          {guessDisplay ? (
            <GuessStage state={guessDisplay} serverOffset={serverOffset} />
          ) : null}
          {wolvesDisplay ? (
            <WolvesStage state={wolvesDisplay} serverOffset={serverOffset} />
          ) : null}
          <div className="tv-finish-actions">
            {view.you?.isCreator ? (
              <Button variant="accent" size="lg" onClick={() => void handleRematch()}>
                Rematch
              </Button>
            ) : null}
            <Link to="/" className="ts-btn ts-btn--secondary">
              End session
            </Link>
          </div>
        </>
      ) : null}

      {view ? (
        <div className="tv-corner">
          <span>Room {code}</span>
          <Link to="/" className="tv-corner-link">
            Exit
          </Link>
        </div>
      ) : null}
      <SiteCredit tv />
    </div>
  );
}
