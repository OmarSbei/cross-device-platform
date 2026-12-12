import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import type { Socket } from "socket.io-client";
import { Avatar } from "@tessera/ui";
import { useAuth } from "../lib/auth";
import { getToken } from "../lib/identity";
import { apiRequest } from "../lib/auth";
import { createRealtimeSocket } from "../lib/socket";
import { CLIENT_EVENTS, SERVER_EVENTS } from "@tessera/contracts";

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

interface SearchResult {
  id: string;
  name: string;
  email: string;
  avatar: string;
}

export function FriendsPage() {
  const { account } = useAuth();
  const token = getToken();
  const [friends, setFriends] = useState<Friend[]>([]);
  const [pending, setPending] = useState<Pending>({ incoming: [], outgoing: [] });
  const [search, setSearch] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [activeFriend, setActiveFriend] = useState<Friend | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [inviteStatus, setInviteStatus] = useState<string | null>(null);
  const chatLogRef = useRef<HTMLDivElement>(null);
  const socketRef = useRef<Socket | null>(null);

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

  useEffect(() => {
    void loadFriends();
    void loadRequests();
  }, [loadFriends, loadRequests]);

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
    }, 250);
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

  // Realtime chat over WebSocket, with a slow REST poll as a fallback.
  useEffect(() => {
    if (!activeFriend || !token) return;
    const socket = createRealtimeSocket("player");
    socketRef.current = socket;
    socket.on(SERVER_EVENTS.chatMessage, (msg: Message) => {
      const involves =
        (msg.senderId === activeFriend.id && msg.recipientId === account?.id) ||
        (msg.senderId === account?.id && msg.recipientId === activeFriend.id);
      if (!involves) return;
      setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
    });
    socket.connect();
    return () => {
      socket.removeAllListeners();
      socket.disconnect();
      socketRef.current = null;
    };
  }, [activeFriend, token, account?.id]);

  // Fallback poll in case the socket drops.
  useEffect(() => {
    if (!activeFriend || !token) return;
    const friendId = activeFriend.id;
    const timer = window.setInterval(() => {
      void (async () => {
        try {
          const r = await apiRequest<{ messages: Message[] }>(`/api/social/messages/${friendId}`, { token });
          setMessages((prev) => {
            const ids = new Set(prev.map((m) => m.id));
            let changed = false;
            const next = [...prev];
            for (const m of r.messages) {
              if (!ids.has(m.id)) {
                next.push(m);
                ids.add(m.id);
                changed = true;
              }
            }
            return changed ? next : prev;
          });
        } catch {
          // ignore
        }
      })();
    }, 10000);
    return () => window.clearInterval(timer);
  }, [activeFriend, token]);

  // Auto-scroll to bottom when messages change.
  useEffect(() => {
    const el = chatLogRef.current;
    if (el) {
      el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    }
  }, [messages]);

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
    const text = draft.trim();
    const socket = socketRef.current;
    setDraft("");
    setLoading(true);
    const sendViaRest = async () => {
      const tempId = -Date.now();
      const optimistic: Message = {
        id: tempId,
        senderId: account?.id ?? "",
        recipientId: activeFriend.id,
        body: text,
        createdAt: Date.now(),
        readAt: null,
      };
      setMessages((prev) => [...prev, optimistic]);
      try {
        await apiRequest("/api/social/messages", {
          method: "POST",
          token,
          body: { friendId: activeFriend.id, body: text },
        });
        const r = await apiRequest<{ messages: Message[] }>(`/api/social/messages/${activeFriend.id}`, { token });
        setMessages(r.messages);
      } catch (e) {
        setMessages((prev) => prev.filter((m) => m.id !== tempId));
        setDraft(text);
        setError(e instanceof Error ? e.message : "Could not send");
      } finally {
        setLoading(false);
      }
    };
    if (socket && socket.connected) {
      socket.emit(
        CLIENT_EVENTS.chatSend,
        { friendId: activeFriend.id, body: text },
        (response: { ok: boolean; data?: { message: Message }; code?: string; message?: string }) => {
          setLoading(false);
          if (response?.ok && response.data?.message) {
            const m = response.data.message;
            setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
          } else {
            // Fall back to REST if the socket send fails.
            void sendViaRest();
          }
        },
      );
      // Safety timeout in case the ack never arrives.
      window.setTimeout(() => {
        setLoading((current) => (current ? false : current));
      }, 5000);
    } else {
      await sendViaRest();
    }
  };

  const inviteToPlay = async (friend: Friend) => {
    if (!token) return;
    setInviteStatus(null);
    try {
      await apiRequest("/api/social/invite", { method: "POST", token, body: { friendId: friend.id } });
      setInviteStatus(`Invite sent to ${friend.name}.`);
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
        try {
          await navigator.clipboard.writeText(text);
          setInviteStatus("Invite copied to clipboard.");
        } catch {
          setInviteStatus("Could not send invite.");
        }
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
        <p className="lead">Find people, add friends, chat, and invite them to play.</p>
        {error ? <p className="error-text">{error}</p> : null}
        {inviteStatus ? <p className="success-text">{inviteStatus}</p> : null}

        <div className="friends-grid">
          <section className="card">
            <h2>Find people</h2>
            <input
              className="input"
              placeholder="Search by name or email"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search users"
            />
            <p className="muted small search-status">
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
                  <li key={u.id} className="user-row fade-in">
                    <Avatar id={u.avatar} name={u.name} size={32} />
                    <div className="user-info">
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
                <li key={r.id} className="user-row fade-in">
                  <Avatar id={r.from.avatar} name={r.from.name} size={32} />
                  <div className="user-info">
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
                <li key={r.id} className="user-row fade-in">
                  <Avatar id={r.to.avatar} name={r.to.name} size={32} />
                  <div className="user-info">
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
                <li key={f.id} className="user-row fade-in">
                  <Avatar id={f.avatar} name={f.name} size={32} />
                  <div className="user-info">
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
              <div className="chat-log" ref={chatLogRef} role="log" aria-live="polite" aria-label="Chat messages">
                {messages.length === 0 ? <p className="muted">No messages yet. Say hi!</p> : null}
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className={`chat-msg ${m.senderId === account.id ? "me" : ""} ${m.id < 0 ? "pending" : "msg-enter"}`}
                  >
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
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void sendMessage();
                    }
                  }}
                  placeholder="Type a message"
                  aria-label="Message"
                />
                <button
                  className="btn btn-primary"
                  disabled={loading || !draft.trim()}
                  aria-busy={loading}
                  onClick={() => void sendMessage()}
                >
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
