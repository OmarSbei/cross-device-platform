import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Spinner,
} from "@tessera/ui";
import { AppShell } from "../components/AppShell";
import { AVATARS } from "@tessera/contracts";
import { ApiError, useAuth } from "../lib/auth";

const GAME_NAMES: Record<string, string> = {
  "trivia-battle": "Trivia Battle",
  "quick-guess": "Quick Guess",
  "wolves-classic": "Wolves at Dusk",
};

function gameName(gameId: string): string {
  return (
    GAME_NAMES[gameId] ??
    gameId.charAt(0).toUpperCase() + gameId.slice(1).replace(/-/g, " ")
  );
}

function formatDate(value: number): string {
  return new Intl.DateTimeFormat(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

export function AccountPage() {
  const {
    account,
    loading,
    updateName,
    updateAvatar,
    signOut,
    signOutEverywhere,
    deleteAccount,
    downloadExport,
    changePassword,
    resendVerification,
    refresh,
  } = useAuth();
  const [name, setName] = useState(account?.name ?? "");
  const [savingName, setSavingName] = useState(false);
  const [profileMessage, setProfileMessage] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteConfirmed, setDeleteConfirmed] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleted, setDeleted] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [verifyMessage, setVerifyMessage] = useState<string | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [sendingVerify, setSendingVerify] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [signingOutAll, setSigningOutAll] = useState(false);
  const [sessionMessage, setSessionMessage] = useState<string | null>(null);
  const [sessionError, setSessionError] = useState<string | null>(null);

  // A direct page load fetches the account after mount, so seed the form once
  // the profile arrives instead of keeping the initial empty string.
  useEffect(() => {
    if (account) setName(account.name);
  }, [account]);

  if (loading) {
    return (
      <AppShell>
        <div className="account-loading container">
          <Spinner size={26} />
          <span>Loading your account…</span>
        </div>
      </AppShell>
    );
  }

  if (!account && deleted) {
    return (
      <AppShell>
        <section className="account container">
          <Card className="account-section account-farewell">
            <Badge tone="success">Account deleted</Badge>
            <h1>You are all clear.</h1>
            <p className="muted">
              Your profile, sign-in sessions and saved scores are gone. Guest
              play still works with any room code.
            </p>
            <div className="account-actions">
              <Link to="/" className="text-link">
                Back to home →
              </Link>
              <Link to="/signup" className="text-link">
                Create a new account
              </Link>
            </div>
          </Card>
        </section>
      </AppShell>
    );
  }

  if (!account) return <Navigate to="/signin" replace />;

  const saveName = async (event: React.FormEvent) => {
    event.preventDefault();
    setProfileError(null);
    setProfileMessage(null);
    if (name.trim().length < 2) {
      setProfileError("Use at least 2 characters.");
      return;
    }
    if (name.trim() === account.name) {
      setProfileMessage("That is already your display name.");
      return;
    }
    setSavingName(true);
    try {
      await updateName(name.trim());
      setProfileMessage("Display name updated.");
    } catch (caught) {
      setProfileError(
        caught instanceof ApiError ? caught.message : "Could not save your name.",
      );
    } finally {
      setSavingName(false);
    }
  };

  const exportData = async () => {
    setExportError(null);
    setExporting(true);
    try {
      await downloadExport();
    } catch (caught) {
      setExportError(
        caught instanceof ApiError ? caught.message : "Could not export your data.",
      );
    } finally {
      setExporting(false);
    }
  };

  const resend = async () => {
    setVerifyError(null);
    setVerifyMessage(null);
    setSendingVerify(true);
    try {
      setVerifyMessage(await resendVerification());
    } catch (caught) {
      setVerifyError(
        caught instanceof ApiError ? caught.message : "Could not send the email.",
      );
    } finally {
      setSendingVerify(false);
    }
  };

  const savePassword = async (event: React.FormEvent) => {
    event.preventDefault();
    setPasswordError(null);
    setPasswordMessage(null);
    if (newPassword !== confirmPassword) {
      setPasswordError("The two new passwords do not match.");
      return;
    }
    if (
      newPassword.length < 8 ||
      !/[A-Za-z]/.test(newPassword) ||
      !/[0-9]/.test(newPassword)
    ) {
      setPasswordError("Use at least 8 characters, including a letter and a number.");
      return;
    }
    setPasswordBusy(true);
    try {
      await changePassword(currentPassword, newPassword);
      setPasswordMessage("Password changed. Other devices were signed out.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (caught) {
      setPasswordError(
        caught instanceof ApiError ? caught.message : "Could not change the password.",
      );
    } finally {
      setPasswordBusy(false);
    }
  };

  const signOutAll = async () => {
    setSessionError(null);
    setSessionMessage(null);
    setSigningOutAll(true);
    try {
      await signOutEverywhere();
    } catch (caught) {
      setSessionError(
        caught instanceof ApiError ? caught.message : "Could not sign out every device.",
      );
      setSigningOutAll(false);
    }
  };

  const removeAccount = async (event: React.FormEvent) => {
    event.preventDefault();
    setDeleteError(null);
    if (!deleteConfirmed) {
      setDeleteError("Tick the box to confirm.");
      return;
    }
    setDeleting(true);
    try {
      await deleteAccount(deletePassword);
      setDeleted(true);
    } catch (caught) {
      setDeleteError(
        caught instanceof ApiError
          ? caught.message
          : "Could not delete the account.",
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <AppShell>
      <div className="account container">
        <div className="account-head">
          <div className="account-identity">
            <Avatar id={account.id} name={account.name} size={64} ring />
            <div>
              <span className="account-eyebrow">Signed in</span>
              <h1>{account.name}</h1>
              <p className="muted">{account.email}</p>
            </div>
          </div>
          <div className="account-head-actions">
            <Badge tone="accent">Member since {formatDate(account.createdAt)}</Badge>
            <Button variant="secondary" size="sm" onClick={() => void signOut()}>
              Sign out
            </Button>
          </div>
        </div>

        {!account.emailVerified ? (
          <Card className="account-verify" tone="outline">
            <div>
              <strong>Confirm your email</strong>
              <p className="muted">
                We sent a link to {account.email}. Confirm it to prove the address
                is yours. You can still play now.
              </p>
              {verifyMessage ? (
                <p className="form-success">{verifyMessage}</p>
              ) : null}
              {verifyError ? <p className="form-error">{verifyError}</p> : null}
            </div>
            <div className="account-actions">
              <Button
                variant="secondary"
                size="sm"
                loading={sendingVerify}
                onClick={() => void resend()}
              >
                Resend verification
              </Button>
              <Button variant="ghost" size="sm" onClick={() => void refresh()}>
                I confirmed it
              </Button>
            </div>
          </Card>
        ) : null}

        <div className="account-stats">
          <Card className="account-stat">
            <span>Games played</span>
            <strong>{account.stats.gamesPlayed}</strong>
          </Card>
          <Card className="account-stat">
            <span>Best score</span>
            <strong>{account.stats.bestScore.toLocaleString()}</strong>
          </Card>
          <Card className="account-stat">
            <span>Total points</span>
            <strong>{account.stats.totalPoints.toLocaleString()}</strong>
          </Card>
          <Card className="account-stat account-stat--note">
            <span>Play now</span>
            <Link to="/join" className="text-link">
              Join a room →
            </Link>
          </Card>
        </div>

        <div className="account-grid">
          <Card className="account-section">
            <div className="account-section-head">
              <h2>Profile</h2>
              <p className="muted">This is how other players see you.</p>
            </div>
            <form className="auth-form" onSubmit={saveName}>
              <Field label="Display name" htmlFor="account-name">
                <input
                  id="account-name"
                  className="ts-input"
                  value={name}
                  onChange={(event) => setName(event.target.value.slice(0, 20))}
                  maxLength={20}
                  autoComplete="nickname"
                />
              </Field>
              {profileError ? <p className="form-error">{profileError}</p> : null}
              {profileMessage ? (
                <p className="form-success">{profileMessage}</p>
              ) : null}
              <div>
                <Button type="submit" loading={savingName} size="sm">
                  Save name
                </Button>
              </div>
            </form>
            <div className="account-avatar-picker">
              <span className="account-avatar-label">Avatar</span>
              <div className="account-avatar-grid">
                {AVATARS.map((avatar) => (
                  <button
                    key={avatar}
                    type="button"
                    className={
                      account.avatar === avatar
                        ? "account-avatar is-active"
                        : "account-avatar"
                    }
                    onClick={() => void updateAvatar(avatar)}
                    aria-label={`Choose ${avatar} avatar`}
                  >
                    {avatar.charAt(0).toUpperCase()}
                  </button>
                ))}
              </div>
            </div>
            <p className="account-hint">
              Changing your name updates future games. Scores already saved stay
              on this account.
            </p>
          </Card>

          <Card className="account-section">
            <div className="account-section-head">
              <h2>Password</h2>
              <p className="muted">
                Changing it signs out every other device. This device stays in.
              </p>
            </div>
            <form className="auth-form" onSubmit={savePassword}>
              <Field label="Current password" htmlFor="account-current-password">
                <input
                  id="account-current-password"
                  className="ts-input"
                  type="password"
                  value={currentPassword}
                  onChange={(event) => setCurrentPassword(event.target.value)}
                  autoComplete="current-password"
                  required
                />
              </Field>
              <Field label="New password" htmlFor="account-new-password">
                <input
                  id="account-new-password"
                  className="ts-input"
                  type="password"
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  autoComplete="new-password"
                  required
                />
              </Field>
              <Field label="Repeat new password" htmlFor="account-confirm-password">
                <input
                  id="account-confirm-password"
                  className="ts-input"
                  type="password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  autoComplete="new-password"
                  required
                />
              </Field>
              {passwordError ? <p className="form-error">{passwordError}</p> : null}
              {passwordMessage ? (
                <p className="form-success">{passwordMessage}</p>
              ) : null}
              <div>
                <Button type="submit" size="sm" loading={passwordBusy}>
                  Change password
                </Button>
              </div>
            </form>
          </Card>

          <Card className="account-section">
            <div className="account-section-head">
              <h2>Sessions</h2>
              <p className="muted">
                Sign out of every phone, laptop and TV that uses this account.
              </p>
            </div>
            <div className="account-actions">
              <Button
                variant="secondary"
                onClick={() => void signOutAll()}
                loading={signingOutAll}
              >
                Sign out everywhere
              </Button>
              <Link to="/forgot-password" className="text-link">
                Reset by email instead
              </Link>
            </div>
            {sessionMessage ? <p className="form-success">{sessionMessage}</p> : null}
            {sessionError ? <p className="form-error">{sessionError}</p> : null}
          </Card>

          <Card className="account-section">
            <div className="account-section-head">
              <h2>Recent games</h2>
              <p className="muted">Your last ten finished games.</p>
            </div>
            {account.stats.recentGames.length === 0 ? (
              <EmptyState
                title="No games yet"
                body="Finish a game while signed in and it appears here."
                action={
                  <Link to="/join" className="text-link">
                    Find a room →
                  </Link>
                }
              />
            ) : (
              <ul className="game-history">
                {account.stats.recentGames.map((game, index) => (
                  <li key={`${game.gameId}-${game.playedAt}-${index}`}>
                    <span className="game-history-dot" aria-hidden="true" />
                    <span className="game-history-name">
                      {gameName(game.gameId)}
                    </span>
                    <span className="game-history-date">
                      {formatDate(game.playedAt)}
                    </span>
                    <strong>{game.score.toLocaleString()}</strong>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="account-section">
            <div className="account-section-head">
              <h2>Your data</h2>
              <p className="muted">
                Take a copy of your profile and game history at any time.
              </p>
            </div>
            <div className="account-actions">
              <Button
                variant="secondary"
                onClick={() => void exportData()}
                loading={exporting}
              >
                Export my data (JSON)
              </Button>
              <Link to="/privacy" className="text-link">
                Privacy policy
              </Link>
              <Link to="/cookies" className="text-link">
                Cookie &amp; storage policy
              </Link>
            </div>
            {exportError ? <p className="form-error">{exportError}</p> : null}
          </Card>

          <Card className="account-section account-danger">
            <div className="account-section-head">
              <h2>Delete account</h2>
              <p className="muted">
                Permanently remove your profile, sign-in sessions and saved
                scores. This cannot be undone.
              </p>
            </div>
            {!deleteOpen ? (
              <div>
                <Button
                  variant="danger"
                  onClick={() => setDeleteOpen(true)}
                >
                  Delete my account
                </Button>
              </div>
            ) : (
              <form className="delete-form" onSubmit={removeAccount}>
                <p className="delete-warning">
                  You will be removed from any open room. Guest play will still
                  work without an account.
                </p>
                <Field label="Confirm your password" htmlFor="delete-password">
                  <input
                    id="delete-password"
                    className="ts-input"
                    type="password"
                    value={deletePassword}
                    onChange={(event) => setDeletePassword(event.target.value)}
                    autoComplete="current-password"
                    required
                  />
                </Field>
                <label className="check-row">
                  <input
                    type="checkbox"
                    checked={deleteConfirmed}
                    onChange={(event) => setDeleteConfirmed(event.target.checked)}
                  />
                  <span>
                    I understand this permanently deletes my account and game
                    history.
                  </span>
                </label>
                {deleteError ? <p className="form-error">{deleteError}</p> : null}
                <div className="delete-actions">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => {
                      setDeleteOpen(false);
                      setDeletePassword("");
                      setDeleteConfirmed(false);
                      setDeleteError(null);
                    }}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" variant="danger" loading={deleting}>
                    Delete forever
                  </Button>
                </div>
              </form>
            )}
          </Card>
        </div>

        <p className="account-legal">
          By using Tessera you agree to the <Link to="/terms">Terms of Use</Link>.
          See how we handle data in the <Link to="/privacy">Privacy Policy</Link>.
        </p>
      </div>
    </AppShell>
  );
}
