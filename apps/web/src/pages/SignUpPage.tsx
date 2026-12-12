import { useMemo, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { Button, Card, Field, Logo } from "@tessera/ui";
import { AppShell } from "../components/AppShell";
import { ApiError, useAuth } from "../lib/auth";

function passwordScore(password: string): number {
  let score = 0;
  if (password.length >= 8) score += 1;
  if (password.length >= 12) score += 1;
  if (/[A-Za-z]/.test(password) && /[0-9]/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;
  return Math.min(score, 4);
}

const strengthLabels = ["Too short", "Weak", "Okay", "Good", "Strong"];

export function SignUpPage() {
  const { signUp, account, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const score = useMemo(() => passwordScore(password), [password]);
  const validPassword = password.length >= 8 && /[A-Za-z]/.test(password) && /[0-9]/.test(password);

  if (!authLoading && account) {
    return <Navigate to="/" replace />;
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!accepted) {
      setError("Accept the Terms of Use to create an account.");
      return;
    }
    if (!validPassword) {
      setError("Use at least 8 characters, including a letter and a number.");
      return;
    }
    setBusy(true);
    try {
      await signUp({ name: name.trim() || undefined, email, password });
      navigate("/", { replace: true });
    } catch (caught) {
      setError(
        caught instanceof ApiError
          ? caught.message
          : "Could not create the account.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppShell>
      <section className="auth-layout container">
        <Card tone="raised" className="auth-card">
          <div className="auth-card-head">
            <span className="ts-badge ts-badge--accent">Free · no card</span>
            <h1>Create your account</h1>
            <p className="muted">
              Save your scores and keep your name across every screen.
            </p>
          </div>

          <form className="auth-form" onSubmit={submit} noValidate>
            <Field label="Display name (optional)" htmlFor="signup-name" hint="Shown to other players. Leave blank for a random name.">
              <input
                id="signup-name"
                className="ts-input"
                value={name}
                onChange={(event) => setName(event.target.value.slice(0, 20))}
                placeholder="Ada"
                autoComplete="nickname"
                maxLength={20}
                autoFocus
              />
            </Field>

            <Field label="Email" htmlFor="signup-email">
              <input
                id="signup-email"
                className="ts-input"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                required
              />
            </Field>

            <Field label="Password" htmlFor="signup-password">
              <span className="password-field">
                <input
                  id="signup-password"
                  className="ts-input"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="At least 8 characters"
                  autoComplete="new-password"
                  aria-describedby="password-strength"
                  required
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </span>
            </Field>

            {password.length > 0 ? (
              <div className="password-meter" id="password-strength">
                <div className="password-meter-track" aria-hidden="true">
                  <span data-score={score} />
                </div>
                <span className="password-meter-label">
                  {strengthLabels[score]} · use a letter and a number
                </span>
              </div>
            ) : null}

            <label className="check-row">
              <input
                type="checkbox"
                checked={accepted}
                onChange={(event) => setAccepted(event.target.checked)}
              />
              <span>
                I agree to the <Link to="/terms">Terms of Use</Link>,{" "}
                <Link to="/privacy">Privacy Policy</Link> and{" "}
                <Link to="/cookies">Cookie &amp; storage policy</Link>, and I am
                at least 13 years old.
              </span>
            </label>

            {error ? (
              <p className="form-error" role="alert">
                {error}
              </p>
            ) : null}

            <Button type="submit" size="lg" block loading={busy}>
              Create account
            </Button>

            <p className="auth-switch">
              Already have an account? <Link to="/signin">Sign in</Link>
            </p>
          </form>
        </Card>

        <aside className="auth-aside">
          <Logo size={36} />
          <h2>Players already know the drill.</h2>
          <div className="auth-stats">
            <div>
              <strong>6</strong>
              <span>character room codes</span>
            </div>
            <div>
              <strong>1</strong>
              <span>phone per controller</span>
            </div>
            <div>
              <strong>0</strong>
              <span>apps to install</span>
            </div>
          </div>
          <ul className="auth-points">
            <li>
              <strong>One account, every device</strong>
              <span>Sign in once and your name, avatar and history follow you.</span>
            </li>
            <li>
              <strong>Host or join in seconds</strong>
              <span>Share a six-character code and play on any phone.</span>
            </li>
            <li>
              <strong>Delete means delete</strong>
              <span>Remove your account and game history in two clicks.</span>
            </li>
          </ul>
          <p className="auth-fineprint auth-fineprint--aside">
            We do not sell data, run ads or use tracking cookies. Read the{" "}
            <Link to="/privacy">plain-English privacy policy</Link>.
          </p>
        </aside>
      </section>
    </AppShell>
  );
}
