import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Avatar } from "@tessera/ui";
import { useAuth } from "../lib/auth";
import { getToken } from "../lib/identity";
import { apiRequest } from "../lib/auth";

interface Friend {
  id: string;
  name: string;
  email: string;
  avatar: string;
  since: number;
}

interface Pending {
  incoming: Array<{ id: number; from: { id: string; name: string; email: string; avatar: string }; createdAt: number }>;
  outgoing: Array<{ id: number; to: { id: string; name: string; email: string; avatar: string }; createdAt: number }>;
}

interface Message {
  id: number;
  senderId: string;
  recipientId: string;
  body: string;
  createdAt: number;
  readAt: number | null;
}

interface Notification {
  id: number;
  type: string;
  title: string;
  body: string | null;
  data: Record<string, unknown> | null;
  createdAt: number;
  readAt: number | null;
}

interface SearchResult {
  id: string;
  name: string;
  email: string;
  avatar: string;
}

export function FriendsPage() {
  const { account } = useAuth();
  const [friends, setFriends] = useState<Friend[]>([]);
  const [pending, setPending] = useState<Pending>({ incoming: [], outgoing: [] });
  const [search, setSearch] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [activeFriend, setActiveFriend] = useState<Friend | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unread, setUnread] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [inviteStatus, setInviteStatus] = useState<string | null>(null);

  const token = getToken();

  const loadFriends = useCallback(async () => {
    if (!token) return;
    try {
      const r = await apiRequest<{ friends: Friend[] }>("/api/social/friends", { token });
      setFriends(r.friends);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load friends");
    }
  }, [token]);

  const loadRequests = useCallback(async () => {
    if (!token) return;
    try {
      const r = await apiRequest<Pending>("/api/social/requests", { token });
      setPending(r);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load requests");
    }
  }, [token]);

  const loadNotifications = useCallback(async () => {
    if (!token) return;
    try {
      const r = await apiRequest<{ notifications: Notification[]; unread: number }>(
        "/api/social/notifications",
        { token },
      );
      setNotifications(r.notifications);
      setUnread(r.unread);
    } catch {
      // ignore
    }
  }, [token]);

  useEffect(() => {
    void loadFriends();
    void loadRequests();
    void loadNotifications();
  }, [loadFriends, loadRequests, loadNotifications]);

  useEffect(() => {
    const q = search.trim();
    if (q.length < 2) {
      setResults([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    const t = setTimeout(() => {
      void (async () => {
        if (!token) return;
        try {
          const r = await apiRequest<{ users: SearchResult[] }>(
            `/api/social/users?q=${encodeURIComponent(q)}`,
            { token },
          );
          setResults(r.users);
        } catch {
          setResults([]);
        } finally {
          setSearching(false);
        }
      })();
    }, 300);
    return () => clearTimeout(t);
  }, [search, token]);

  const loadMessages = useCallback(
    async (friend: Friend) => {
      if (!token) return;
      setActiveFriend(friend);
      try {
        const r = await apiRequest<{ messages: Message[] }>(`/api/social/messages/${friend.id}`, { token });
        setMessages(r.messages);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not load messages");
      }
    },
    [token],
  );

  useEffect(() => {
    if (!activeFriend || !token) return;
    const timer = window.setInterval(() => {
      void (async () => {
        try {
          const r = await apiRequest<{ messages: Message[] }>(`/api/social/messages/${activeFriend.id}`, { token });
          setMessages(r.messages);
        } catch {
          // ignore
        }
      })();
    }, 3000);
    return () => window.clearInterval(timer);
  }, [activeFriend, token]);

  const friendIds = new Set(friends.map((f) => f.id));
  const pendingOutIds = new Set(pending.outgoing.map((r) => r.to.id));
  const pendingInIds = new Set(pending.incoming.map((r) => r.from.id));

  const statusFor = (id: string): "friend" | "pending_out" | "pending_in" | "none" => {
    if (friendIds.has(id)) return "friend";
    if (pendingOutIds.has(id)) return "pending_out";
    if (pendingInIds.has(id)) return "pending_in";
    return "none";
  };

  const sendFriendRequest = async (friendId: string) => {
    if (!token) return;
    try {
      await apiRequest("/api/social/friends/request", { method: "POST", token, body: { friendId } });
      await loadRequests();
      await loadFriends();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not send request");
    }
  };

  const accept = async (friendId: string) => {
    if (!token) return;
    try {
      await apiRequest("/api/social/friends/accept", { method: "POST", token, body: { friendId } });
      await loadFriends();
      await loadRequests();
      await loadNotifications();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not accept");
    }
  };

  const remove = async (friendId: string) => {
    if (!token) return;
    try {
      await apiRequest("/api/social/friends/remove", { method: "POST", token, body: { friendId } });
      await loadFriends();
      await loadRequests();
      if (activeFriend?.id === friendId) {
        setActiveFriend(null);
        setMessages([]);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not remove");
    }
  };

  const sendMessage = async () => {
    if (!token || !activeFriend || !draft.trim()) return;
    setLoading(true);
    try {
      await apiRequest("/api/social/messages", {
        method: "POST",
        token,
        body: { friendId: activeFriend.id, body: draft.trim() },
      });
      setDraft("");
      await loadMessages(activeFriend);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not send");
    } finally {
      setLoading(false);
    }
  };

  const markRead = async (id: number) => {
    if (!token) return;
    try {
      await apiRequest("/api/social/notifications/read", { method: "POST", token, body: { id } });
      await loadNotifications();
    } catch {
      // ignore
    }
  };

  const markAllRead = async () => {
    if (!token) return;
    try {
      await apiRequest("/api/social/notifications/read", { method: "POST", token, body: { all: true } });
      await loadNotifications();
    } catch {
      // ignore
    }
  };

  const inviteToPlay = async (friend: Friend) => {
    if (!token) return;
    setInviteStatus(null);
    try {
      await apiRequest("/api/social/invite", { method: "POST", token, body: { friendId: friend.id } });
      setInviteStatus(`Invite sent to ${friend.name}.`);
      await loadNotifications();
    } catch (e) {
      const url = `${window.location.origin}/join`;
      const text = `Hey ${friend.name}, join me on Tessera! Open ${url}`;
      if (navigator.share) {
        try {
          await navigator.share({ title: "Tessera invite", text, url });
        } catch {
          // user cancelled
        }
      } else {
        await navigator.clipboard.writeText(text);
        setInviteStatus("Invite copied to clipboard.");
      }
      if (e instanceof Error) setError(null);
    }
  };

  if (!account) {
    return (
      <div className="page">
        <div className="container">
          <h1>Friends</h1>
          <p className="lead">Sign in to add friends, chat, and get invites.</p>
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
        <h1>Friends</h1>
        <p className="lead">Add people, chat, and invite them to play.</p>
        {error ? <p className="error-text">{error}</p> : null}
        {inviteStatus ? <p className="success-text">{inviteStatus}</p> : null}

        <div className="friends-grid">
          <section className="card">
            <h2>Notifications ({unread})</h2>
            {notifications.length > 0 ? (
              <button className="btn btn-ghost btn-sm" onClick={() => void markAllRead()}>
                Mark all read
              </button>
            ) : null}
            {notifications.length === 0 ? (
              <p className="muted">No notifications yet.</p>
            ) : (
              <ul className="notif-list">
                {notifications.map((n) => (
                  <li key={n.id} className={n.readAt ? "notif read" : "notif"}>
                    <strong>{n.title}</strong>
                    {n.body ? <span>{n.body}</span> : null}
                    {n.type === "play_invite" && n.data && typeof n.data.link === "string" ? (
                      <Link to={n.data.link as string} className="btn btn-primary btn-sm">
                        Join
                      </Link>
                    ) : null}
                    {!n.readAt ? (
                      <button className="btn btn-ghost btn-sm" onClick={() => void markRead(n.id)}>
                        Mark read
                      </button>
                    ) : null}
                    <time className="muted small">{new Date(n.createdAt).toLocaleString()}</time>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card">
            <h2>Find people</h2>
            <input
              className="input"
              placeholder="Search by name or email"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <p className="muted small">
              {search.trim().length < 2
                ? "Type at least 2 characters to search."
                : searching
                  ? "Searching…"
                  : results.length === 0
                    ? "No people found."
                    : `${results.length} result${results.length === 1 ? "" : "s"}.`}
            </p>
            <ul className="user-list">
              {results.map((u) => {
                const status = statusFor(u.id);
                return (
                  <li key={u.id}>
                    <Avatar id={u.avatar} name={u.name} size={32} />
                    <div>
                      <strong>{u.name}</strong>
                      <span className="muted">{u.email}</span>
                    </div>
                    {status === "friend" ? (
                      <span className="muted small">Friends</span>
                    ) : status === "pending_out" ? (
                      <span className="muted small">Pending</span>
                    ) : status === "pending_in" ? (
                      <button className="btn btn-primary btn-sm" onClick={() => void accept(u.id)}>
                        Accept
                      </button>
                    ) : (
                      <button className="btn btn-primary btn-sm" onClick={() => void sendFriendRequest(u.id)}>
                        Add friend
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="card">
            <h2>Pending requests</h2>
            <h3>Incoming</h3>
            {pending.incoming.length === 0 ? <p className="muted">None.</p> : null}
            <ul className="user-list">
              {pending.incoming.map((r) => (
                <li key={r.id}>
                  <Avatar id={r.from.avatar} name={r.from.name} size={32} />
                  <div>
                    <strong>{r.from.name}</strong>
                    <span className="muted">{r.from.email}</span>
                  </div>
                  <button className="btn btn-primary btn-sm" onClick={() => void accept(r.from.id)}>
                    Accept
                  </button>
                  <button className="btn btn-ghost btn-sm" onClick={() => void remove(r.from.id)}>
                    Decline
                  </button>
                </li>
              ))}
            </ul>
            <h3>Outgoing</h3>
            {pending.outgoing.length === 0 ? <p className="muted">None.</p> : null}
            <ul className="user-list">
              {pending.outgoing.map((r) => (
                <li key={r.id}>
                  <Avatar id={r.to.avatar} name={r.to.name} size={32} />
                  <div>
                    <strong>{r.to.name}</strong>
                    <span className="muted">Pending</span>
                  </div>
                  <button className="btn btn-ghost btn-sm" onClick={() => void remove(r.to.id)}>
                    Cancel
                  </button>
                </li>
              ))}
            </ul>
          </section>

          <section className="card">
            <h2>Your friends ({friends.length})</h2>
            {friends.length === 0 ? <p className="muted">No friends yet. Search above to add people.</p> : null}
            <ul className="user-list">
              {friends.map((f) => (
                <li key={f.id}>
                  <Avatar id={f.avatar} name={f.name} size={32} />
                  <div>
                    <strong>{f.name}</strong>
                    <span className="muted">{f.email}</span>
                  </div>
                  <button className="btn btn-secondary btn-sm" onClick={() => void loadMessages(f)}>
                    Chat
                  </button>
                  <button className="btn btn-ghost btn-sm" onClick={() => void inviteToPlay(f)}>
                    Invite
                  </button>
                  <button className="btn btn-ghost btn-sm" onClick={() => void remove(f.id)}>
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          </section>

          {activeFriend ? (
            <section className="card chat-card">
              <h2>Chat with {activeFriend.name}</h2>
              <div className="chat-log">
                {messages.length === 0 ? <p className="muted">No messages yet. Say hi!</p> : null}
                {messages.map((m) => (
                  <div key={m.id} className={m.senderId === account.id ? "chat-msg me" : "chat-msg"}>
                    <span>{m.body}</span>
                    <time>{new Date(m.createdAt).toLocaleTimeString()}</time>
                  </div>
                ))}
              </div>
              <div className="chat-input">
                <input
                  className="input"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void sendMessage();
                  }}
                  placeholder="Type a message"
                />
                <button className="btn btn-primary" disabled={loading || !draft.trim()} onClick={() => void sendMessage()}>
                  Send
                </button>
              </div>
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
}