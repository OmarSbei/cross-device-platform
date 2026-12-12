import { useState } from "react";
import { Link } from "react-router-dom";
import { Button, Card, Field } from "@tessera/ui";
import { AppShell } from "../components/AppShell";
import { ApiError, useAuth } from "../lib/auth";

export function ForgotPasswordPage() {
  const { requestPasswordReset } = useAuth();
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      setMessage(await requestPasswordReset(email.trim()));
    } catch (caught) {
      setError(
        caught instanceof ApiError ? caught.message : "Could not send the email.",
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
            <span className="ts-badge ts-badge--primary">Account recovery</span>
            <h1>Reset your password</h1>
            <p className="muted">
              Enter the email on your account. We will send a link that works
              once and expires in one hour.
            </p>
          </div>
          <form className="auth-form" onSubmit={submit}>
            <Field label="Email" htmlFor="forgot-email">
              <input
                id="forgot-email"
                className="ts-input"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                required
                autoFocus
              />
            </Field>
            {message ? (
              <p className="form-success" role="status">
                {message}
              </p>
            ) : null}
            {error ? (
              <p className="form-error" role="alert">
                {error}
              </p>
            ) : null}
            <Button type="submit" size="lg" block loading={busy}>
              Send reset link
            </Button>
            <p className="auth-switch">
              Remembered it? <Link to="/signin">Back to sign in</Link>
            </p>
            <p className="auth-fineprint">
              No email yet? Check the server log when no email provider is
              configured, or contact{" "}
              <a href="mailto:support.sbei@gmail.com">support.sbei@gmail.com</a>.
            </p>
          </form>
        </Card>
      </section>
    </AppShell>
  );
}
