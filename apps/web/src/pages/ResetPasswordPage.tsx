import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Button, Card, Field } from "@tessera/ui";
import { AppShell } from "../components/AppShell";
import { ApiError, useAuth } from "../lib/auth";

export function ResetPasswordPage() {
  const { resetPassword } = useAuth();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    if (password !== confirm) {
      setError("The two passwords do not match.");
      return;
    }
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
      setError("Use at least 8 characters, including a letter and a number.");
      return;
    }
    setBusy(true);
    try {
      await resetPassword(token, password);
      navigate("/account", { replace: true });
    } catch (caught) {
      setError(
        caught instanceof ApiError ? caught.message : "Could not reset the password.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppShell>
      <section className="auth-layout auth-layout--solo container">
        <Card tone="raised" className="auth-card">
          <div className="auth-card-head">
            <span className="ts-badge ts-badge--accent">Almost done</span>
            <h1>Choose a new password</h1>
            <p className="muted">
              This signs out every other device, then signs you in here.
            </p>
          </div>
          {!token ? (
            <div className="stack">
              <p className="form-error">This link has no reset token.</p>
              <Link to="/forgot-password" className="text-link">
                Request a new link →
              </Link>
            </div>
          ) : (
            <form className="auth-form" onSubmit={submit}>
              <Field label="New password" htmlFor="reset-password">
                <input
                  id="reset-password"
                  className="ts-input"
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="new-password"
                  placeholder="At least 8 characters"
                  required
                  autoFocus
                />
              </Field>
              <Field label="Repeat password" htmlFor="reset-confirm">
                <input
                  id="reset-confirm"
                  className="ts-input"
                  type="password"
                  value={confirm}
                  onChange={(event) => setConfirm(event.target.value)}
                  autoComplete="new-password"
                  required
                />
              </Field>
              {error ? (
                <p className="form-error" role="alert">
                  {error}
                </p>
              ) : null}
              <Button type="submit" size="lg" block loading={busy}>
                Set new password
              </Button>
              <p className="auth-switch">
                <Link to="/signin">Back to sign in</Link>
              </p>
            </form>
          )}
        </Card>
      </section>
    </AppShell>
  );
}
