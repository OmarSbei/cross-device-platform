import { useEffect, useState } from "react";
import { Badge, Button, Field } from "@tessera/ui";
import { ApiError, apiRequest, useAuth } from "../lib/auth";

export const SUPPORT_EMAIL = "support.sbei@gmail.com";

type Mode = "choose" | "new_game" | "idea";

interface RecommendationResponse {
  ok: boolean;
  delivered?: boolean;
  message?: string;
}

interface FormValues {
  name: string;
  email: string;
  game: string;
  gameName: string;
  description: string;
  message: string;
}

function mailtoFor(mode: Mode, input: FormValues): string {
  const isNewGame = mode === "new_game";
  const subject = isNewGame
    ? `New game idea: ${input.gameName || "Untitled"}`
    : `Game recommendation: ${input.game || "General idea"}`;
  const body = isNewGame
    ? [
        `New game: ${input.gameName}`,
        `From: ${input.name || "Anonymous player"}`,
        ...(input.email ? [`Reply to: ${input.email}`] : []),
        "",
        input.description,
      ].join("\n")
    : [
        `Game: ${input.game || "General idea"}`,
        `From: ${input.name || "Anonymous player"}`,
        ...(input.email ? [`Reply to: ${input.email}`] : []),
        "",
        input.message,
      ].join("\n");
  return `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function RecommendationDialog({
  open,
  onClose,
  games,
}: {
  open: boolean;
  onClose: () => void;
  games: string[];
}) {
  const { account } = useAuth();
  const [mode, setMode] = useState<Mode>("choose");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [game, setGame] = useState("");
  const [gameName, setGameName] = useState("");
  const [description, setDescription] = useState("");
  const [message, setMessage] = useState("");
  const [website, setWebsite] = useState("");
  const [imported, setImported] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RecommendationResponse | null>(null);

  useEffect(() => {
    if (!open) return;
    setMode("choose");
    setName("");
    setEmail("");
    setGame("");
    setGameName("");
    setDescription("");
    setMessage("");
    setWebsite("");
    setImported(false);
    setError(null);
    setResult(null);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const values: FormValues = {
    name,
    email,
    game,
    gameName,
    description,
    message,
  };
  const mailto = mailtoFor(mode, values);

  const importAccount = () => {
    if (!account) return;
    setName(account.name);
    setEmail(account.email);
    setImported(true);
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setResult(null);
    setBusy(true);
    const isNewGame = mode === "new_game";
    try {
      const response = await apiRequest<RecommendationResponse>(
        "/api/recommendations",
        {
          method: "POST",
          body: {
            kind: isNewGame ? "new_game" : "idea",
            ...(name.trim() ? { name: name.trim() } : {}),
            ...(email.trim() ? { email: email.trim() } : {}),
            ...(isNewGame
              ? {
                  gameName: gameName.trim(),
                  description: description.trim(),
                }
              : { ...(game ? { game } : {}), message: message.trim() }),
            website,
          },
        },
      );
      setResult(response);
      // No email provider is set on the server. Open the player's email app
      // so the message can still reach support.
      if (response.delivered === false) {
        window.location.href = mailto;
      }
    } catch (caught) {
      setError(
        caught instanceof ApiError
          ? caught.message
          : "Could not send the recommendation. Try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  const detailsFieldset = (
    <div className="reco-details">
      <div className="reco-section-head">
        <span className="reco-section-title">Your information</span>
        {account ? (
          <button
            type="button"
            className="ts-btn ts-btn--secondary ts-btn--sm"
            onClick={importAccount}
          >
            Import from my account
          </button>
        ) : null}
      </div>
      {account && imported ? (
        <p className="reco-import-note" role="status">
          Details imported from your account. You can edit them below.
        </p>
      ) : null}
      <div className="reco-row">
        <Field label="Your name (optional)" htmlFor="reco-name">
          <input
            id="reco-name"
            className="ts-input"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setImported(false);
            }}
            maxLength={40}
            autoComplete="name"
            placeholder="Alex"
          />
        </Field>
        <Field
          label="Your email (optional)"
          htmlFor="reco-email"
          hint={account ? "Import it from your account, or type another one." : "Only if you want a reply."}
        >
          <input
            id="reco-email"
            className="ts-input"
            type="email"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              setImported(false);
            }}
            maxLength={200}
            autoComplete="email"
            placeholder="you@example.com"
          />
        </Field>
      </div>
    </div>
  );

  return (
    <div
      className="reco-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="reco-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="reco-title"
      >
        <button
          type="button"
          className="reco-close"
          onClick={onClose}
          aria-label="Close"
        >
          ×
        </button>

        {mode === "choose" && !result ? (
          <>
            <Badge tone="accent">Ideas welcome</Badge>
            <h2 id="reco-title">Add Your Recommendations</h2>
            <p className="muted">
              Choose what you want to send. Every message goes to{" "}
              {SUPPORT_EMAIL}.
            </p>
            <div className="reco-options">
              <button
                type="button"
                className="reco-option reco-option--primary"
                onClick={() => setMode("new_game")}
              >
                <strong>Recommend A New Game</strong>
                <span>
                  Name a new game and describe how it works, who plays and how
                  the phones are used.
                </span>
              </button>
              <button
                type="button"
                className="reco-option"
                onClick={() => setMode("idea")}
              >
                <strong>Suggest an improvement</strong>
                <span>Send an idea for a game that is already in the library.</span>
              </button>
            </div>
          </>
        ) : null}

        {mode !== "choose" ? (
          <>
            {!result ? (
              <button
                type="button"
                className="reco-back"
                onClick={() => {
                  setMode("choose");
                  setError(null);
                }}
              >
                ← Back
              </button>
            ) : null}
            <Badge tone="accent">
              {mode === "new_game" ? "New game idea" : "Your idea"}
            </Badge>
            <h2 id="reco-title">
              {mode === "new_game"
                ? "Recommend A New Game"
                : "Share an idea"}
            </h2>
            <p className="muted">
              {mode === "new_game"
                ? "Tell us the name of your game and how it works. Your message goes to " +
                  SUPPORT_EMAIL +
                  "."
                : `Which game should change, and how? Your message goes to ${SUPPORT_EMAIL}.`}
            </p>

            {result ? (
              <div className="reco-done" role="status">
                <p className="form-success">
                  {result.message ?? "Thank you. Your recommendation was sent."}
                </p>
                {result.delivered === false ? (
                  <>
                    <p className="muted">
                      This server has no email provider, so your email app should
                      open. Send the message to {SUPPORT_EMAIL}. If it does not
                      open, use the link below.
                    </p>
                    <a
                      className="ts-btn ts-btn--secondary ts-btn--sm"
                      href={mailto}
                    >
                      Open my email app
                    </a>
                  </>
                ) : null}
                <Button type="button" onClick={onClose}>
                  Close
                </Button>
              </div>
            ) : (
              <form className="reco-form" onSubmit={submit}>
                {mode === "new_game" ? (
                  <>
                    {detailsFieldset}
                    <Field label="New game name" htmlFor="reco-gamename">
                      <input
                        id="reco-gamename"
                        className="ts-input"
                        value={gameName}
                        onChange={(event) => setGameName(event.target.value)}
                        minLength={2}
                        maxLength={60}
                        required
                        placeholder="Example: Draw & Guess"
                      />
                    </Field>
                    <Field
                      label="Describe the new game"
                      htmlFor="reco-description"
                      hint="Include the rules, the number of players and how the phones and the big screen work together."
                    >
                      <textarea
                        id="reco-description"
                        className="ts-input reco-textarea"
                        value={description}
                        onChange={(event) => setDescription(event.target.value)}
                        minLength={20}
                        maxLength={3000}
                        rows={7}
                        required
                        placeholder="Example: One player draws a word on their phone. The drawing appears on the big screen. The other players type their guesses on their phones. The first correct guess wins the round."
                      />
                    </Field>
                  </>
                ) : (
                  <>
                    {detailsFieldset}
                    <Field label="Which game?" htmlFor="reco-game">
                      <select
                        id="reco-game"
                        className="ts-input"
                        value={game}
                        onChange={(event) => setGame(event.target.value)}
                      >
                        <option value="">General idea</option>
                        {games.map((title) => (
                          <option key={title} value={title}>
                            {title}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label="Your recommendation" htmlFor="reco-message">
                      <textarea
                        id="reco-message"
                        className="ts-input reco-textarea"
                        value={message}
                        onChange={(event) => setMessage(event.target.value)}
                        minLength={10}
                        maxLength={2000}
                        rows={5}
                        required
                        placeholder="Example: Add a team mode where two phones work together."
                      />
                    </Field>
                  </>
                )}
                <div className="reco-honeypot" aria-hidden="true">
                  <label htmlFor="reco-website">Website</label>
                  <input
                    id="reco-website"
                    tabIndex={-1}
                    autoComplete="off"
                    value={website}
                    onChange={(event) => setWebsite(event.target.value)}
                  />
                </div>
                {error ? (
                  <p className="form-error" role="alert">
                    {error}
                  </p>
                ) : null}
                <div className="reco-actions">
                  <Button type="submit" loading={busy}>
                    Send recommendation
                  </Button>
                  <a className="text-link" href={mailto}>
                    Or email {SUPPORT_EMAIL}
                  </a>
                </div>
              </form>
            )}
          </>
        ) : null}
      </div>
    </div>
  );
}
