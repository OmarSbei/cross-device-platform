import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { Button, Card, Field, Logo } from "@tessera/ui";
import { AppShell } from "../components/AppShell";
import { ApiError, useAuth } from "../lib/auth";

export function SignInPage() {
  const { signIn, account, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!authLoading && account) {
    return <Navigate to="/" replace />;
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await signIn({ email, password });
      navigate("/", { replace: true });
    } catch (caught) {
      setError(
        caught instanceof ApiError ? caught.message : "Could not sign in.",
      );
      setHint(
        caught instanceof ApiError && caught.code === "INVALID_CREDENTIALS"
          ? "If you signed up before a server restart, your account may be gone. Try creating it again or use Forgot password."
          : null,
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
            <span className="ts-badge ts-badge--primary">Welcome back</span>
            <h1>Sign in</h1>
            <p className="muted">
              Your stats, display name and seats follow you to any device.
            </p>
          </div>

          <form className="auth-form" onSubmit={submit} noValidate>
            <Field label="Email" htmlFor="signin-email">
              <input
                id="signin-email"
                className="ts-input"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                autoFocus
                required
              />
            </Field>

            <Field label="Password" htmlFor="signin-password">
              <span className="password-field">
                <input
                  id="signin-password"
                  className="ts-input"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Your password"
                  autoComplete="current-password"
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

            {error ? (
              <p className="form-error" role="alert">
                {error}
              </p>
            ) : null}
            {hint ? <p className="muted auth-hint">{hint}</p> : null}

            <p className="auth-inline-link">
              <Link to="/forgot-password">Forgot your password?</Link>
            </p>

            <Button type="submit" size="lg" block loading={busy}>
              Sign in
            </Button>

            <p className="auth-switch">
              New to Tessera? <Link to="/signup">Create an account</Link>
            </p>
            <p className="auth-fineprint">
              An account is required to use Tessera.
            </p>
          </form>
        </Card>

        <aside className="auth-aside">
          <Logo size={36} />
          <h2>Every screen. One game.</h2>
          <p>
            One account keeps your history together without changing how the
            room works. Hosts still share a code, guests still join in seconds.
          </p>
          <ul className="auth-points">
            <li>
              <strong>Keep your scores</strong>
              <span>Every finished game is saved to your profile.</span>
            </li>
            <li>
              <strong>One name everywhere</strong>
              <span>Your avatar and display name are ready on any device.</span>
            </li>
            <li>
              <strong>Yours to remove</strong>
              <span>Export or delete everything from your account page.</span>
            </li>
          </ul>
          <div className="auth-aside-note">
            <span className="auth-quote-mark">“</span>
            <p>
              The best party games ask for nothing but a room code. An account
              should feel the same way.
            </p>
          </div>
        </aside>
      </section>
    </AppShell>
  );
}
