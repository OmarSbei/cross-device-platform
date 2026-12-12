import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Badge, Card, Spinner } from "@tessera/ui";
import { AppShell } from "../components/AppShell";
import { ApiError, useAuth } from "../lib/auth";

type State = "working" | "ok" | "error";

export function VerifyEmailPage() {
  const { verifyEmail } = useAuth();
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const [state, setState] = useState<State>(token ? "working" : "error");
  const [message, setMessage] = useState(
    token ? "Confirming your email…" : "This link has no token.",
  );
  const started = useRef(false);

  useEffect(() => {
    if (!token || started.current) return;
    started.current = true;
    verifyEmail(token)
      .then(() => {
        setState("ok");
        setMessage("Your email is confirmed. Scores now save to this account.");
      })
      .catch((caught) => {
        setState("error");
        setMessage(
          caught instanceof ApiError ? caught.message : "This link did not work.",
        );
      });
  }, [token, verifyEmail]);

  return (
    <AppShell>
      <section className="auth-layout auth-layout--solo container">
        <Card tone="raised" className="auth-card verify-card">
          {state === "working" ? (
            <>
              <Spinner size={28} />
              <h1>Confirming your email</h1>
              <p className="muted">{message}</p>
            </>
          ) : null}
          {state === "ok" ? (
            <>
              <Badge tone="success">Email confirmed</Badge>
              <h1>You are verified.</h1>
              <p className="muted">{message}</p>
              <div className="account-actions">
                <Link to="/account" className="ts-btn ts-btn--primary">
                  Open my account
                </Link>
                <Link to="/join" className="text-link">
                  Join a room →
                </Link>
              </div>
            </>
          ) : null}
          {state === "error" ? (
            <>
              <Badge tone="danger">Link problem</Badge>
              <h1>We could not confirm this email.</h1>
              <p className="muted">{message}</p>
              <div className="account-actions">
                <Link to="/account" className="text-link">
                  Open my account and resend →
                </Link>
                <Link to="/signin" className="text-link">
                  Sign in
                </Link>
              </div>
            </>
          ) : null}
        </Card>
      </section>
    </AppShell>
  );
}
