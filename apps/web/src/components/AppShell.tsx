import type { ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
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
          <SiteCredit />
        </div>
      </footer>
    </div>
  );
}
