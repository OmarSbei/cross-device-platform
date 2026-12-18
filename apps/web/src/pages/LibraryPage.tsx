import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import type { GameCategory } from "@tessera/contracts";
import { GAME_CATEGORIES } from "@tessera/contracts";
import { Badge, Card, EmptyState } from "@tessera/ui";
import { AppShell } from "../components/AppShell";
import { RecommendationDialog } from "../components/RecommendationDialog";
import { localizeGame } from "../lib/gameDescriptions";
import { useI18n } from "../lib/i18n";
import { useCatalog } from "../lib/useCatalog";

export function LibraryPage() {
  const { games, loading, error, reload } = useCatalog();
  const { lang } = useI18n();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<GameCategory | "all">("all");
  const [recoOpen, setRecoOpen] = useState(false);

  const filtered = useMemo(() => {
    const list = (games ?? []).map((game) => localizeGame(game, lang));
    const search = query.trim().toLowerCase();
    return list.filter((game) => {
      const matchesCategory = category === "all" || game.category === category;
      const matchesSearch =
        search.length === 0 ||
        game.name.toLowerCase().includes(search) ||
        game.description.toLowerCase().includes(search) ||
        game.tags.some((tag) => tag.includes(search));
      return matchesCategory && matchesSearch;
    });
  }, [games, query, category, lang]);

  return (
    <AppShell wide>
      <section className="container library">
        <div className="library-head">
          <div>
            <Badge tone="primary">Game library</Badge>
            <h1>Find something for the room</h1>
            <p className="muted">
              Trivia Battle, Quick Guess and Wolves at Dusk are live. The rest of
              the roadmap is visible so you know what comes next.
            </p>
          </div>
          <div className="library-head-actions">
            <button
              type="button"
              className="ts-btn ts-btn--accent ts-btn--sm"
              onClick={() => setRecoOpen(true)}
            >
              Add Your Recommendations
            </button>
            <Link to="/solo" className="ts-btn ts-btn--secondary ts-btn--sm">
              Play solo
            </Link>
            <input
              className="ts-input"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search games"
              aria-label="Search games"
            />
          </div>
        </div>

        <div className="filter-row" role="group" aria-label="Filter by category">
          <button
            type="button"
            className={category === "all" ? "filter-chip is-active" : "filter-chip"}
            onClick={() => setCategory("all")}
          >
            All
          </button>
          {GAME_CATEGORIES.map((entry) => {
            const hasGames = (games ?? []).some((game) => game.category === entry.id);
            return (
              <button
                key={entry.id}
                type="button"
                className={
                  category === entry.id ? "filter-chip is-active" : "filter-chip"
                }
                onClick={() => setCategory(entry.id)}
                disabled={!hasGames && !loading}
              >
                {entry.label}
              </button>
            );
          })}
        </div>

        {error ? (
          <Card tone="outline" className="library-error">
            <p>{error}</p>
            <button type="button" className="ts-btn ts-btn--secondary ts-btn--sm" onClick={reload}>
              Try again
            </button>
          </Card>
        ) : null}

        {loading && !games ? (
          <p className="muted library-loading">Loading the catalog…</p>
        ) : null}

        {!loading && filtered.length === 0 && !error ? (
          <EmptyState
            title="No games match"
            body="Try another search or category."
            action={
              <button
                type="button"
                className="ts-btn ts-btn--secondary ts-btn--sm"
                onClick={() => {
                  setQuery("");
                  setCategory("all");
                }}
              >
                Clear filters
              </button>
            }
          />
        ) : null}

        <div className="game-grid">
          {filtered.map((game) => (
            <Card
              key={game.id}
              className={`game-card${game.playable ? "" : " is-soon"}`}
            >
              <span className="game-accent" style={{ background: game.accent }} />
              {game.image ? (
                <img
                  className="game-cover"
                  src={game.image}
                  alt={game.name}
                  loading="lazy"
                />
              ) : null}
              <div className="game-card-head">
                <Badge tone={game.playable ? "success" : "neutral"}>
                  {game.playable ? "Playable now" : "Coming soon"}
                </Badge>
                <span className="game-duration">{game.estimatedMinutes} min</span>
              </div>
              <h3>{game.name}</h3>
              <p className="game-tagline">{game.tagline}</p>
              <p className="game-desc">{game.description}</p>
              <div className="game-meta">
                <span>
                  {game.minPlayers === game.maxPlayers
                    ? `${game.minPlayers} players`
                    : `${game.minPlayers}–${game.maxPlayers} players`}
                </span>
                <span className="game-modes">
                  {game.modes
                    .filter((mode) => mode !== "solo")
                    .map((mode) => (mode === "screen" ? "Screen" : "Phones"))
                    .join(" + ")}
                </span>
              </div>
              {game.playable ? (
                <div className="game-card-actions">
                  <Link
                    to={`/display?game=${game.id}`}
                    className="ts-btn ts-btn--primary ts-btn--sm"
                  >
                    Host this game
                  </Link>
                  {game.id === "trivia-battle" ? (
                    <Link to="/solo" className="text-link">
                      Play solo →
                    </Link>
                  ) : null}
                </div>
              ) : (
                <span className="game-soon-note">Not available yet</span>
              )}
            </Card>
          ))}
        </div>
      </section>
      <RecommendationDialog
        open={recoOpen}
        onClose={() => setRecoOpen(false)}
        games={(games ?? [])
          .filter((game) => game.playable)
          .map((game) => game.name)}
      />
    </AppShell>
  );
}
