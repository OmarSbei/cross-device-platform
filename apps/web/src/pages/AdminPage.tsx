import { useState } from "react";
import { AppShell } from "../components/AppShell";
import { SERVER_URL } from "../lib/serverUrl";

interface AdminAccount {
  id: string;
  name: string;
  email: string;
  avatar: string;
  createdAt: number;
  emailVerified: boolean;
  lastSignInAt: number | null;
  signInCount: number;
  gamesPlayed: number;
}

export function AdminPage() {
  const [token, setToken] = useState("");
  const [accounts, setAccounts] = useState<AdminAccount[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setError(null);
    setLoading(true);
    try {
      const response = await fetch(`${SERVER_URL}/api/admin/accounts`, {
        headers: { "x-admin-token": token },
      });
      let body: { message?: string } | null = null;
      try {
        body = await response.json();
      } catch {
        body = null;
      }
      if (!response.ok) {
        throw new Error(body?.message ?? "Unauthorized or server error");
      }
      const data = body as { accounts: AdminAccount[] };
      setAccounts(data.accounts);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load accounts");
      setAccounts(null);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AppShell wide>
      <section className="container">
        <h1>Admin</h1>
        <p className="muted">Enter the admin token to view accounts.</p>
        <div className="account-actions" style={{ marginBottom: 16 }}>
          <input
            className="ts-input"
            type="password"
            value={token}
            onChange={(event) => setToken(event.target.value)}
            placeholder="Admin token"
          />
          <button
            type="button"
            className="ts-btn ts-btn--primary ts-btn--sm"
            onClick={() => void load()}
            disabled={loading || token.trim().length === 0}
          >
            {loading ? "Loading…" : "Load accounts"}
          </button>
        </div>
        {error ? <p className="form-error">{error}</p> : null}
        {accounts ? (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Verified</th>
                  <th>Created</th>
                  <th>Sign-ins</th>
                  <th>Last sign-in</th>
                  <th>Games</th>
                </tr>
              </thead>
              <tbody>
                {accounts.map((account) => (
                  <tr key={account.id}>
                    <td>{account.name}</td>
                    <td>{account.email}</td>
                    <td>{account.emailVerified ? "Yes" : "No"}</td>
                    <td>{new Date(account.createdAt).toLocaleDateString()}</td>
                    <td>{account.signInCount}</td>
                    <td>
                      {account.lastSignInAt
                        ? new Date(account.lastSignInAt).toLocaleString()
                        : "Never"}
                    </td>
                    <td>{account.gamesPlayed}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>
    </AppShell>
  );
}