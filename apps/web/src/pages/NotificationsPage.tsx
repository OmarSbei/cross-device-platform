import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { getToken } from "../lib/identity";
import { apiRequest } from "../lib/auth";

interface Notification {
  id: number;
  type: string;
  title: string;
  body: string | null;
  data: Record<string, unknown> | null;
  createdAt: number;
  readAt: number | null;
}

export function NotificationsPage() {
  const { account } = useAuth();
  const token = getToken();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    try {
      const r = await apiRequest<{ notifications: Notification[]; unread: number }>(
        "/api/social/notifications",
        { token },
      );
      setNotifications(r.notifications);
      setUnread(r.unread);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load notifications");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const timer = window.setInterval(() => void load(), 10000);
    return () => window.clearInterval(timer);
  }, [load]);

  const markRead = async (id: number) => {
    if (!token) return;
    try {
      await apiRequest("/api/social/notifications/read", {
        method: "POST",
        token,
        body: { id },
      });
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, readAt: Date.now() } : n)),
      );
      setUnread((u) => Math.max(0, u - 1));
    } catch {
      // ignore
    }
  };

  const markAllRead = async () => {
    if (!token) return;
    try {
      await apiRequest("/api/social/notifications/read", {
        method: "POST",
        token,
        body: { all: true },
      });
      const now = Date.now();
      setNotifications((prev) => prev.map((n) => ({ ...n, readAt: n.readAt ?? now })));
      setUnread(0);
    } catch {
      // ignore
    }
  };

  if (!account) {
    return (
      <div className="page">
        <div className="container">
          <h1>Notifications</h1>
          <p className="lead">Sign in to see your notifications.</p>
          <Link to="/signin" className="btn btn-primary">
            Sign in
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      <div className="container">
        <div className="notif-page-head">
          <h1>Notifications</h1>
          {unread > 0 ? <span className="badge">{unread} unread</span> : null}
        </div>
        <p className="lead">Friend requests, messages, and play invites.</p>
        {error ? <p className="error-text">{error}</p> : null}
        {notifications.length > 0 ? (
          <div className="notif-toolbar">
            <button className="btn btn-ghost btn-sm" onClick={() => void markAllRead()}>
              Mark all read
            </button>
          </div>
        ) : null}
        {loading ? <p className="muted">Loading…</p> : null}
        {!loading && notifications.length === 0 ? (
          <div className="empty-state">
            <p className="muted">No notifications yet.</p>
            <p className="muted small">Add friends and invite them to play to see updates here.</p>
          </div>
        ) : null}
        <ul className="notif-list">
          {notifications.map((n) => (
            <li
              key={n.id}
              className={`notif ${n.readAt ? "read" : "unread"} notif-enter`}
            >
              <div className="notif-body">
                <strong>{n.title}</strong>
                {n.body ? <span className="notif-text">{n.body}</span> : null}
                <time className="muted small">{new Date(n.createdAt).toLocaleString()}</time>
              </div>
              <div className="notif-actions">
                {n.type === "play_invite" && n.data && typeof n.data.link === "string" ? (
                  <Link
                    to={n.data.link as string}
                    className="btn btn-primary btn-sm"
                    onClick={() => void markRead(n.id)}
                  >
                    Join
                  </Link>
                ) : null}
                {!n.readAt ? (
                  <button className="btn btn-ghost btn-sm" onClick={() => void markRead(n.id)}>
                    Mark read
                  </button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
