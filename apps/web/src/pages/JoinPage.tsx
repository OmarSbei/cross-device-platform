import { useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Badge, Button, Card, Field } from "@tessera/ui";
import { AppShell } from "../components/AppShell";
import {
  getSavedName,
  recentCodes,
  rememberCode,
  saveName,
} from "../lib/identity";

type JoinRole = "player" | "display";

export function JoinPage() {
  const params = useParams<{ code?: string }>();
  const navigate = useNavigate();
  const [code, setCode] = useState((params.code ?? "").toUpperCase());
  const [name, setName] = useState(getSavedName());
  const [role, setRole] = useState<JoinRole>("player");
  const [error, setError] = useState<string | null>(null);
  const recents = recentCodes();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const normalized = code.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
    if (normalized.length !== 6) {
      setError("Room codes have exactly 6 characters.");
      return;
    }
    if (role === "player" && name.trim().length === 0) {
      setError("Enter a name so other players can see you.");
      return;
    }
    if (name.trim().length > 0) saveName(name);
    rememberCode(normalized);
    navigate(
      role === "player" ? `/play/${normalized}` : `/display/${normalized}`,
    );
  };

  return (
    <AppShell>
      <section className="join-layout container">
        <Card className="join-card" tone="raised">
          <Badge tone="accent">Join a room</Badge>
          <h1>Pick up a controller</h1>
          <p className="muted">
            Type the code shown on the shared screen, or scan its QR code instead.
          </p>

          <form onSubmit={submit} className="join-form">
            <Field label="Room code" hint="Six letters or numbers">
              <input
                className="ts-input ts-input--code"
                value={code}
                onChange={(event) =>
                  setCode(
                    event.target.value
                      .replace(/[^A-Za-z0-9]/g, "")
                      .toUpperCase()
                      .slice(0, 6),
                  )
                }
                placeholder="7KQ4PD"
                autoFocus
                inputMode="text"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                aria-label="Room code"
              />
            </Field>

            <div className="role-toggle" role="radiogroup" aria-label="Join as">
              <button
                type="button"
                className={role === "player" ? "is-active" : ""}
                onClick={() => setRole("player")}
                role="radio"
                aria-checked={role === "player"}
              >
                <strong>Player</strong>
                <span>Use this phone as a controller</span>
              </button>
              <button
                type="button"
                className={role === "display" ? "is-active" : ""}
                onClick={() => setRole("display")}
                role="radio"
                aria-checked={role === "display"}
              >
                <strong>Screen</strong>
                <span>Show the game on this device</span>
              </button>
            </div>

            <Field label="Your name">
              <input
                className="ts-input"
                value={name}
                onChange={(event) => setName(event.target.value.slice(0, 20))}
                placeholder="Alex"
                autoComplete="nickname"
                maxLength={20}
              />
            </Field>

            {error ? <p className="form-error">{error}</p> : null}

            <Button type="submit" size="lg" block>
              Join room
            </Button>
          </form>

          {recents.length > 0 ? (
            <div className="recent-rooms">
              <span>Recent rooms</span>
              <div className="recent-chips">
                {recents.map((recent) => (
                  <button
                    key={recent}
                    type="button"
                    className="recent-chip"
                    onClick={() => setCode(recent)}
                  >
                    {recent}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <p className="join-help">
            No room yet? <Link to="/display">Host one on this screen</Link>.
          </p>
        </Card>

        <aside className="join-aside">
          <h2>Good to know</h2>
          <ul className="check-list">
            <li>No account needed. Type a name and join with the room code.</li>
            <li>The shared screen shows the game. Your phone shows only your controls.</li>
            <li>If your phone sleeps, its score is kept when it reconnects.</li>
            <li>Rooms expire after two hours of inactivity.</li>
          </ul>
        </aside>
      </section>
    </AppShell>
  );
}
