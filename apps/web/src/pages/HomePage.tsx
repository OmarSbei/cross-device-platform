import { Link } from "react-router-dom";
import { AppShell } from "../components/AppShell";
import { localizeGame } from "../lib/gameDescriptions";
import { useI18n } from "../lib/i18n";
import { useCatalog } from "../lib/useCatalog";

export function HomePage() {
  const { games } = useCatalog();
  const { lang } = useI18n();
  const playable =
    games?.filter((game) => game.playable).map((game) => localizeGame(game, lang)) ?? [];
  const featured = playable[0];
  const library = playable.slice(1, 7);

  return (
    <AppShell>
      <section className="home-hero container">
        <div className="home-hero-copy">
          <p className="home-eyebrow">Cross-device party games</p>
          <h1>
            Your phone is the controller.
            <br />
            Every screen is the stage.
          </h1>
          <p className="home-lede">
            Open Tessera on a laptop or TV, share the room code, and let every
            phone join in seconds. No app download, no cables, no waiting.
          </p>
          <div className="home-actions">
            <Link to="/display" className="ts-btn ts-btn--primary ts-btn--lg">
              Host a room
            </Link>
            <Link to="/join" className="ts-btn ts-btn--secondary ts-btn--lg">
              Join with a code
            </Link>
            <Link to="/games" className="ts-btn ts-btn--ghost ts-btn--lg">
              Browse games
            </Link>
          </div>
          <p className="home-trust muted small">
            No app download. Free to play. Works on any phone.
          </p>
        </div>

        <aside className="home-hero-panel">
          {featured ? (
            <article className="home-featured">
              {featured.image ? (
                <img
                  className="home-featured-cover"
                  src={featured.image}
                  alt={featured.name}
                  loading="eager"
                />
              ) : null}
              <div className="home-featured-body">
                <span className="home-featured-label">Featured game</span>
                <h2>{featured.name}</h2>
                <p>{featured.tagline}</p>
                <Link
                  to={`/display?game=${featured.id}`}
                  className="ts-btn ts-btn--primary"
                >
                  Play now
                </Link>
              </div>
            </article>
          ) : (
            <div className="home-featured home-featured--empty">
              <span className="home-featured-label">Game library</span>
              <h2>Connect the server to load the catalog.</h2>
              <Link to="/games" className="text-link">
                Open the library →
              </Link>
            </div>
          )}
        </aside>
      </section>

      <section className="home-steps container">
        <header className="home-section-head">
          <h2>How it works</h2>
          <p>Three steps from a code to a full room.</p>
        </header>
        <ol className="home-step-list">
          <li>
            <span className="home-step-number">01</span>
            <h3>Open a screen</h3>
            <p>Put the game on a TV or laptop. The big screen shows the question.</p>
          </li>
          <li>
            <span className="home-step-number">02</span>
            <h3>Share the code</h3>
            <p>Players scan the code or type six characters on their phone.</p>
          </li>
          <li>
            <span className="home-step-number">03</span>
            <h3>Play together</h3>
            <p>Everyone answers on their own phone. Scores update live.</p>
          </li>
        </ol>
      </section>

      <section className="home-library container">
        <header className="home-section-head home-section-head--row">
          <div>
            <h2>Game library</h2>
            <p>Playable games you can start right now.</p>
          </div>
          <Link to="/games" className="text-link">
            View all →
          </Link>
        </header>
        {library.length > 0 ? (
          <div className="home-game-grid">
            {library.map((game) => (
              <Link
                key={game.id}
                to={`/display?game=${game.id}`}
                className="home-game-card"
              >
                {game.image ? (
                  <img src={game.image} alt={game.name} loading="lazy" />
                ) : null}
                <div className="home-game-meta">
                  <h3>{game.name}</h3>
                  <p>{game.tagline}</p>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <p className="muted">Connect the server to load the catalog.</p>
        )}
      </section>
    </AppShell>
  );
}