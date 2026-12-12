# Tessera

**Every screen. One game.**

Tessera is a cross-device gaming platform. A television or laptop shows the
game, every phone becomes a private controller, and a Node server keeps the
state, timers and scores authoritative.

> Tessera is a temporary working brand. Name, tagline and colours are
> configurable (`packages/ui/src/tokens.ts`, `BRAND_*` env vars) so the final
> identity can replace them without layout work.

## What works today

| Area | Status |
| --- | --- |
| pnpm + Turborepo monorepo, strict TypeScript | Done |
| Rooms: create, join, 6-character codes, roles, capacity, expiry | Done |
| Reconnection, duplicate-session protection, presence, room sync | Done |
| Deep links (`tessera://join/CODE`) and QR join URLs | Done |
| Trivia Battle | Done |
| Quick Guess: question on the screen, answers on phones, winners on the screen | Done |
| Wolves at Dusk: social deduction with private roles and night actions | Done |
| Browser: landing, library, solo, join, host lobby, TV display, phone controller | Done |
| Mobile (Expo): home, library, join, QR scan, lobby, controller for all three games, solo trivia | Done |
| Guest sessions (no account needed) | Done |
| Email/password accounts, SQLite persistence, saved scores | Done |
| Email verification, password reset, change password, sign out everywhere | Done |
| Account page: profile, data export, account deletion | Done |
| Terms of Use, Privacy Policy, Cookie & storage policy | Done |
| Installable web app (PWA) and offline solo trivia | Done |
| Cookieless product counts and an error webhook | Done |
| Mobile account screens | Not built (see roadmap) |

The catalog also shows announced games as **coming soon**. They cannot be
started, so no button promises work that does not exist.

## Repository layout

```
apps/
  server/    Fastify + Socket.IO, SQLite accounts, authoritative game loop
  web/       React + Vite, player, TV display, solo and PWA
  mobile/    Expo + React Native controller and solo play
packages/
  contracts/ Socket events, zod payload schemas, shared types
  game-engine/ GameDefinition contract, registry, ranking helpers
  game-trivia/ Trivia Battle engine and question bank
  game-guess/  Quick Guess engine and question bank
  game-wolves/ Wolves at Dusk engine and role assignment
  ui/          Design tokens (JS + CSS) and browser primitives
docs/
  ARCHITECTURE.md
scripts/
  backup-db.mjs
```

## Requirements

- Node.js 22 or newer (developed on 24; `node:sqlite` is required)
- pnpm 10 or newer
- Expo Go on a phone for mobile testing (optional)

## Install

```bash
pnpm install
```

## Run

```bash
pnpm dev:server   # http://localhost:4000, also printed as a LAN URL
pnpm dev:web      # http://127.0.0.1:5173
pnpm dev:mobile   # Expo app, in a second terminal
```

`pnpm dev` runs every dev task through Turborepo.

### Testing on phones in the same Wi-Fi

1. Start the server. It prints `network: http://<lan-ip>:4000`.
2. Open `http://<lan-ip>:5173` on the TV/laptop.
3. On the phone, open the web app or the Expo app. Join with the code or scan
   the QR code on the display.

The display QR code contains the web join URL. The mobile app also accepts
`tessera://join/<code>` links. Set explicit addresses when auto-detection is
wrong:

```bash
# apps/web/.env.local
VITE_SERVER_URL=http://192.168.1.42:4000

# apps/mobile/.env
EXPO_PUBLIC_SERVER_URL=http://192.168.1.42:4000
```

Server settings live in `.env` at the repository root (see `.env.example`):
`PORT`, `HOST`, `CORS_ORIGIN`, `PUBLIC_WEB_URL`, `SUPPORT_EMAIL`,
`BRAND_NAME`, `BRAND_TAGLINE`, `ROOM_TTL_MINUTES`, `DATABASE_PATH`,
`RESEND_API_KEY`, `EMAIL_FROM`, `ERROR_WEBHOOK_URL`, `RESULT_RETENTION_DAYS`.
Support and privacy mail goes to `support.sbei@gmail.com` by default.

## Accounts and email

Accounts are optional: guests still join with a room code and a name. A
signed-in player keeps their display name and finished-game scores.

- `/signup`, `/signin` and `/account` are the browser account surfaces.
- Sign-up sends a confirmation link. `/verify-email?token=...` confirms it.
- `/forgot-password` sends a one-use reset link that expires in one hour.
  `/reset-password?token=...` sets a new password and signs out every device.
- `/account` supports renaming, changing the password, signing out every
  device, JSON export and password-confirmed deletion.
- Repeated failed sign-ins lock an email for 15 minutes. Answers stay generic,
  so the API does not reveal which emails exist.
- `/terms`, `/privacy` and `/cookies` are linked from the footer and the sign-up
  form. The storage notice explains that the app sets no cookies.

Email delivery uses [Resend](https://resend.com). Put `RESEND_API_KEY` and a
verified `EMAIL_FROM` in the root `.env` (the server reads it on start). Without
a key the server prints each message, including the link, to its log, so local
testing needs no provider. For a first live test, use `onboarding@resend.dev` as
the sender and send to the email address on your Resend account.

The game library has an **Add Your Recommendations** button. It opens a short
form and sends the idea to `support.sbei@gmail.com`. Without an email provider
the form opens the player's email app instead.

Mobile account screens are not built yet; guest play and solo trivia work as
before.

## Games

**Trivia Battle** — eight questions, speed scoring, streaks, reveal after each
round.

**Quick Guess** — the question and countdown stay on the shared screen. Every
phone shows the same choices. When the countdown ends, the correct players'
names appear as the winner, then the next round starts.

**Wolves at Dusk** — an original werewolf-style social deduction game (not a
copy of any existing app). Phones hold the secret roles. The shared screen
shows the village, the night result and the vote. The village wins when every
wolf is gone; the wolves win when they match the rest.

## Web app extras

- **Installable PWA**: `manifest.webmanifest` plus a small service worker.
- **Offline solo**: `/solo` runs five trivia questions in the browser. After the
  first visit the service worker serves the app without a network.
- **Share invites**: the display and lobby have a Share button. It uses the Web
  Share API, then the clipboard. Shared links open `/j/<code>` on the server,
  which carries an Open Graph image and redirects to the join page.
- **Product counts**: `/api/metrics` returns aggregate counts for the last 30
  days. The server stores only event names and days, with no cookies or IDs.

## Operations

```bash
pnpm backup       # consistent SQLite snapshot in backups/
pnpm typecheck
pnpm test
pnpm build
```

- Schema changes run through `PRAGMA user_version` when the server opens the
  database, so existing accounts survive an upgrade.
- Expired sessions, expired email links and game results older than
  `RESULT_RETENTION_DAYS` (default 365) are removed at start and once a day.
- `GET /health` reports uptime, room count, version and the email transport.
- Set `ERROR_WEBHOOK_URL` to receive JSON reports for unexpected server errors.
- Back up the database before a deploy. SQLite is single-node; move to Postgres
  before running more than one server instance.
- On Render, mount a persistent disk at `/data` and set
  `DATABASE_PATH=/data/tessera.db`. Without it, accounts and scores are lost
  when the service restarts or redeploys.

## Checks

```bash
pnpm typecheck    # every workspace, strict TypeScript
pnpm test         # engine tests + server integration tests
pnpm build        # server bundle + web production build
```

## How a game runs

1. A browser opens `/display` and creates a room (display role).
2. The TV shows a 6-character code and a QR code. Phones join as players.
3. The host picks a game and starts it.
4. The server selects content, starts the timer and pushes a private projection
   to each device.
5. Phones send only an action. The server validates it, updates state and never
   leaks the answer or another player's choice.
6. The display shows each reveal. At the end the host can start a rematch.
   Scores from the final leaderboard are saved for signed-in accounts.

## Roadmap

- Phase 5: mobile account screens, OAuth.
- Phase 6: Draw & Guess, Word Rush, Who Am I?, reaction and memory games.
- Phase 7: public deployment, Postgres, monitoring, cross-browser and device
  testing.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the protocol, room
lifecycle and the security model.
