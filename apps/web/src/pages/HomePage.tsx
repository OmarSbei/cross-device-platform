import { Link } from "react-router-dom";
import { Badge, Card } from "@tessera/ui";
import { AppShell } from "../components/AppShell";
import { useCatalog } from "../lib/useCatalog";

export function HomePage() {
  const { games } = useCatalog();
  const playable = games?.filter((game) => game.playable) ?? [];
  const upcoming = games?.filter((game) => !game.playable).slice(0, 3) ?? [];
  const featured = playable[0];

  return (
    <AppShell>
      <section className="hero container">
        <div className="hero-copy">
          <Badge tone="accent">Cross-device play</Badge>
          <h1>
            Your phone is the controller.
            <span>Every screen is the stage.</span>
          </h1>
          <p className="hero-lede">
            Open Tessera on a laptop or TV. Scan the code with your phone. Play
            together in seconds — no app install, no account, no cables.
          </p>
          <div className="hero-actions">
            <Link to="/display" className="ts-btn ts-btn--primary ts-btn--lg">
              Host a room
            </Link>
            <Link to="/join" className="ts-btn ts-btn--secondary ts-btn--lg">
              Join with a code
            </Link>
          </div>
          <dl className="hero-stats">
            <div>
              <dt>6</dt>
              <dd>character room code</dd>
            </div>
            <div>
              <dt>12</dt>
              <dd>phones per room</dd>
            </div>
            <div>
              <dt>0</dt>
              <dd>accounts required</dd>
            </div>
          </dl>
        </div>

        <div className="hero-visual" aria-hidden="true">
          <div className="tv-mock">
            <div className="tv-mock-bar">
              <span className="tv-mock-dot" />
              <span>LIVE · Room 7KQ4PD</span>
            </div>
            <p className="tv-mock-question">Which planet has the most confirmed moons?</p>
            <div className="tv-mock-answers">
              <span>
                <b>A</b> Jupiter
              </span>
              <span>
                <b>B</b> Saturn
              </span>
              <span>
                <b>C</b> Uranus
              </span>
              <span>
                <b>D</b> Neptune
              </span>
            </div>
            <div className="tv-mock-timer">
              <span style={{ width: "62%" }} />
            </div>
          </div>
          <div className="phone-mock">
            <div className="phone-mock-notch" />
            <span className="phone-mock-meta">Question 3 / 8</span>
            <div className="phone-mock-points">
              2,450 <small>points</small>
            </div>
            <div className="phone-mock-btn is-picked">A · Jupiter</div>
            <div className="phone-mock-btn is-correct">B · Saturn</div>
            <div className="phone-mock-btn">C · Uranus</div>
            <div className="phone-mock-btn">D · Neptune</div>
            <span className="phone-mock-note">Tap to answer</span>
          </div>
        </div>
      </section>

      <section className="container modes" id="how">
        <div className="section-head">
          <h2>Three ways to play</h2>
          <p>Same platform, different rooms. Pick the setup that fits the moment.</p>
        </div>
        <div className="mode-grid">
          <Card className="mode-card">
            <span className="mode-number">01</span>
            <h3>Connect to a screen</h3>
            <p>
              Put the game on a TV or laptop. Every phone becomes a personal
              controller with its own answers.
            </p>
            <Link to="/display" className="text-link">
              Set up a screen →
            </Link>
          </Card>
          <Card className="mode-card">
            <span className="mode-number">02</span>
            <h3>Play with friends</h3>
            <p>
              Create a room from any device and share the six character code.
              The shared screen is optional.
            </p>
            <Link to="/join" className="text-link">
              Join a room →
            </Link>
          </Card>
          <Card className="mode-card">
            <span className="mode-number">03</span>
            <h3>Play solo</h3>
            <p>
              Solo trivia runs offline in your browser or on your phone. No room,
              no waiting, your own pace.
            </p>
            <Link to="/solo" className="text-link">
              Play solo →
            </Link>
          </Card>
        </div>
      </section>

      <section className="container featured">
        <div className="section-head section-head--row">
          <div>
            <h2>Featured game</h2>
            <p>Built for a room full of people and one big screen.</p>
          </div>
          <Link to="/games" className="text-link">
            All games →
          </Link>
        </div>
        <div className="featured-grid">
          {featured ? (
            <Card className="featured-card" tone="raised">
              {featured.image ? (
                <img
                  className="featured-cover"
                  src={featured.image}
                  alt={featured.name}
                  loading="lazy"
                />
              ) : null}
              <span className="featured-glow" style={{ background: featured.accent }} />
              <Badge tone="accent">Playable now</Badge>
              <h3>{featured.name}</h3>
              <p className="featured-tagline">{featured.tagline}</p>
              <p>{featured.description}</p>
              <div className="featured-meta">
                <span>{featured.minPlayers}–{featured.maxPlayers} players</span>
                <span>{featured.estimatedMinutes} min</span>
                <span>Screen + phones</span>
              </div>
              <Link
                to={`/display?game=${featured.id}`}
                className="ts-btn ts-btn--primary"
              >
                Start {featured.name}
              </Link>
            </Card>
          ) : (
            <Card tone="outline" className="featured-card">
              <h3>Game library</h3>
              <p className="muted">
                Connect the server to load the catalog.
              </p>
              <Link to="/games" className="text-link">
                Open the library →
              </Link>
            </Card>
          )}

          <div className="upcoming-list">
            {upcoming.map((game) => (
              <Card key={game.id} className="upcoming-card" tone="outline">
                <span
                  className="upcoming-dot"
                  style={{ background: game.accent }}
                />
                <div>
                  <h4>{game.name}</h4>
                  <p>{game.tagline}</p>
                </div>
                <Badge tone="neutral">Soon</Badge>
              </Card>
            ))}
            <Link to="/games" className="text-link upcoming-more">
              See the full roadmap →
            </Link>
          </div>
        </div>
      </section>
    </AppShell>
  );
}
