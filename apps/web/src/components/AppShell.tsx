import type { ReactNode, FormEvent } from "react";
import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { getToken } from "../lib/identity";
import { SERVER_URL } from "../lib/serverUrl";
import { Avatar, Logo } from "@tessera/ui";
import { useAuth } from "../lib/auth";
import { SiteCredit } from "./SiteCredit";

export function AppShell({
  children,
  wide = false,
}: {
  children: ReactNode;
  wide?: boolean;
}) {
  const location = useLocation();
  const { account, loading } = useAuth();
  const [unread, setUnread] = useState(0);
  const [newsletterEmail, setNewsletterEmail] = useState("");
  const [newsletterStatus, setNewsletterStatus] = useState<string | null>(null);

  useEffect(() => {
    if (!account) {
      setUnread(0);
      return;
    }
    const token = getToken();
    if (!token) return;
    let active = true;
    const load = async () => {
      try {
        const response = await fetch(`${SERVER_URL}/api/social/notifications`, {
          headers: { authorization: `Bearer ${token}` },
        });
        if (!response.ok) return;
        const data = (await response.json()) as { unread: number };
        if (active) setUnread(data.unread);
      } catch {
        // ignore
      }
    };
    void load();
    const timer = window.setInterval(() => void load(), 30000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [account]);

  const subscribe = async (event: FormEvent) => {
    event.preventDefault();
    try {
      const response = await fetch(`${SERVER_URL}/api/newsletter/subscribe`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: newsletterEmail }),
      });
      const data = (await response.json()) as { message?: string };
      setNewsletterStatus(data.message ?? "Subscribed.");
      setNewsletterEmail("");
    } catch {
      setNewsletterStatus("Could not subscribe. Try again.");
    }
  };

  return (
    <div className="app-shell">
      <header className="site-header">
        <div className={`container header-inner${wide ? " header-inner--wide" : ""}`}>
          <Link to="/" className="brand-link" aria-label="Tessera home">
            <Logo />
          </Link>
          <nav className="site-nav" aria-label="Main">
            <Link
              to="/games"
              className={location.pathname.startsWith("/games") ? "is-active" : ""}
            >
              Games
            </Link>
            <Link to="/join">Join a room</Link>
            <Link to="/friends">Friends</Link>
            <Link to="/download">Get app</Link>
            {!loading && account ? (
              <Link
                to="/account"
                className={`nav-account${
                  location.pathname === "/account" ? " is-active" : ""
                }`}
              >
                <Avatar id={account.id} name={account.name} size={26} />
                <span>{account.name}</span>
              </Link>
            ) : (
              <Link
                to="/signin"
                className={`site-nav-signin${
                  location.pathname === "/signin" ? " is-active" : ""
                }`}
              >
                Sign in
              </Link>
            )}
            {account ? (
              <Link to="/friends" className="notif-bell" aria-label="Notifications">
                🔔
                {unread > 0 ? <span className="badge">{unread}</span> : null}
              </Link>
            ) : null}
            <Link to="/display" className="site-nav-cta">
              Host
            </Link>
          </nav>
        </div>
      </header>
      <main className="site-main">{children}</main>
      <footer className="site-footer">
        <div className="container footer-inner">
          <span className="footer-brand">
            <Logo showWordmark={false} size={22} /> Tessera
          </span>
          <span className="footer-note">
            Your phone is the controller. Every screen is the stage.
          </span>
          <nav className="footer-links" aria-label="Legal">
            <Link to="/terms">Terms</Link>
            <Link to="/privacy">Privacy</Link>
            <Link to="/cookies">Cookies</Link>
            <a href="mailto:support.sbei@gmail.com?subject=Report%20a%20problem">
              Report a problem
            </a>
          </nav>
          <form className="newsletter" onSubmit={subscribe}>
            <input
              className="input"
              type="email"
              placeholder="Subscribe to our email"
              value={newsletterEmail}
              onChange={(e) => setNewsletterEmail(e.target.value)}
              required
            />
            <button className="ts-btn ts-btn--primary ts-btn--sm" type="submit">
              Subscribe
            </button>
            {newsletterStatus ? <span className="muted small">{newsletterStatus}</span> : null}
          </form>
          <SiteCredit />
        </div>
      </footer>
    </div>
  );
}
