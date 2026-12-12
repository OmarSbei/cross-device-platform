import { Navigate, useLocation } from "react-router-dom";
import type { ReactNode } from "react";
import { useAuth } from "../lib/auth";
import { getToken } from "../lib/identity";

export function RequireAuth({ children }: { children: ReactNode }) {
  const { account, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="account-loading container">
        <p className="muted">Loading…</p>
      </div>
    );
  }

  // An account must be backed by a real session token. A cached account
  // without a token (or a forged one) is not enough to enter the app.
  if (!account || !getToken()) {
    return <Navigate to="/signin" replace state={{ from: location.pathname }} />;
  }

  return <>{children}</>;
}
