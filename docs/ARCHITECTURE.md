# Architecture

## Principles

1. **The server is authoritative.** Clients send intents (join, answer, start),
   never scores or outcomes.
2. **One game contract, many runtimes.** The same engine runs on the server for
   multiplayer and on a phone for solo play.
3. **Rooms are transport, games are content.** A game never touches sockets or
   timers; it receives state + action and returns state.
4. **Projections are per device.** A display and a controller receive different
   slices of the same state. A player never receives another player's answers.
5. **Guest first.** Identity is a bearer token. Accounts can be layered on later
   without changing the room protocol.

## Runtime topology

```
phone (Expo)  ─┐
               ├─ Socket.IO ──► Fastify server ──► game engine ──► room state
browser/TV    ─┘               (rooms, sessions,     (per room)
                                rate limits, clock)
browser       ──► REST: /health, /api/games, /api/rooms/:code, /api/brand
```

Everything is a modular monolith. Rooms and sessions live in memory. Postgres
becomes necessary when profiles, history and question editing must survive a
deploy; Redis only when more than one realtime instance needs shared state.

## Packages

- `@tessera/contracts` — zod schemas for every inbound payload, event names,
  response shapes, room/view types, room code rules.
- `@tessera/game-engine` — `GameDefinition`, registry, shuffle and ranking.
- `@tessera/game-trivia` — Trivia Battle engine, question bank, scoring.
- `@tessera/game-guess` — Quick Guess engine and its question bank.
- `@tessera/game-wolves` — Wolves at Dusk roles, night actions, votes and win checks.
- `@tessera/ui` — brand config, tokens (TS + CSS), browser primitives.
- `@tessera/server` — HTTP, sockets, rooms, sessions, clock.
- `@tessera/web` — marketing, library, join, phone controller, TV display.
- `@tessera/mobile` — Expo app: controller, lobby host, QR scan, solo play.

## Room model

```
Room
  code            6 chars, unambiguous alphabet (no 0/O/1/I)
  status          lobby | playing | finished
  creatorId       host player
  participants    Map<playerId, Participant>
  gameId          selected catalog id
  settings        game-specific, validated with the game's zod schema
  min/maxPlayers  taken from the selected game
  game            { gameId, state, startedAt } while running
  createdAt/expiresAt  TTL refreshed on activity (default 2 h)
```

Roles are capabilities, not labels:

- `display` receives the display projection (screens, TV).
- `player` receives its own controller projection and may answer.
- A participant can hold both. Player capacity counts only `player` roles.

Three scenarios from the spec are supported:

1. Laptop creates + displays, phones join as players.
2. Phone creates a room, a laptop joins as a display, other phones play.
3. Phone creates and other phones join, no shared screen.

## Realtime protocol

Client → server (all payloads validated with zod, all replies acked):

| Event | Payload | Rules |
| --- | --- | --- |
| `room:create` | `{name, roles?}` | creates a room and a guest session |
| `room:join` | `{code, name?, roles?}` | rejects full rooms, running games (new players), expired rooms |
| `room:leave` | – | removes the participant |
| `room:setRoles` | `{roles}` | lobby only |
| `room:selectGame` | `{gameId, settings?}` | host only, lobby only, settings schema checked |
| `game:start` | – | host only, lobby only, minimum players |
| `game:answer` | `{round, choiceIndex}` | playing only, unique per round, before deadline |
| `game:action` | `{type, payload?}` | playing only; the selected game validates the action |
| `game:rematch` | – | host only, after the game finished |

Server → client:

- `state` — full personalized `RoomView` (room snapshot, viewer, optional
  display/controller payload, `serverNow`).
- `session:replaced` — the same guest token connected elsewhere.
- `room:closed` — the room expired.
- `toast` — reserved for cross-room notices.

Replies use `{ok:true,data}` or `{ok:false,code,message}` with codes such as
`ROOM_NOT_FOUND`, `ROOM_FULL`, `ROOM_IN_PROGRESS`, `NOT_CREATOR`,
`ALREADY_ANSWERED`, `RATE_LIMITED`.

## Authoritative clock

The server ticks every 200 ms. A game's `tick(state, ctx)` advances timers:

- question → reveal when the deadline passes (server decides, not the phone),
- reveal → next question after 4.5 s,
- last reveal → finished, status becomes `finished`.

The client animates countdowns from `phaseEndsAt` and `serverNow`, but cannot
extend or skip a phase.

## Trivia scoring

Points are computed on the server when an answer arrives:

```
base(difficulty) + speedBonus(remaining ratio, difficulty) + streakBonus
```

Easy/medium/hard multiply the base (1000/1250/1500). Speed adds up to 500 ×
difficulty × remaining ratio. Up to three consecutive correct answers add
100 each. Wrong answers score zero and reset the streak. Scores become visible
only in the reveal projection.

## Privacy of game state

`getDisplayState` is built without `correctIndex` while the question is open.
`getControllerState(state, playerId)` contains only that player's answer,
points and rank. The server builds a separate payload per socket, so the
correct answer never leaves the server before the reveal, and no phone can read
another phone's choice.

## Reconnection and duplicates

- The guest token is stored in `localStorage` (web) or AsyncStorage (mobile).
- On connect, the server restores the session and any room membership, then
  pushes the current view.
- Joining again with the same token keeps the same participant and score.
- One identity belongs to one room at a time. Creating or joining elsewhere
  removes that identity from the previous room, so a guest cannot appear twice.
- Screens keep a separate token from the player session on the same browser, so
  opening a second tab does not take over the TV.
- A new socket for an existing participant replaces the old socket and notifies
  it with `session:replaced`; ghost players cannot accumulate.
- Lobby players who disconnect get a 20 s grace period before removal. The host
  is kept so the room does not vanish during a refresh.
- Rooms expire after the TTL, emit `room:closed`, and are swept every minute.

## Deep links and QR codes

Web links use `/join/<code>`. The mobile app registers the `tessera` scheme and
React Navigation maps `tessera://join/<code>` (and Expo's development URL) to
the join flow. A phone that opens a link without a saved name asks for one.
The display's QR code contains the web join URL, so any camera app can scan it.

## Accounts and legal

SQLite (`node:sqlite`, no native dependency) holds the tables behind
`apps/server/src/auth/accounts.ts`. `PRAGMA user_version` tracks schema changes
and adds new columns to an existing database without dropping accounts.

- `users` — id, unique lowercase email, display name, derived avatar, scrypt
  password hash with per-user salt, creation time, accepted terms version and
  `email_verified_at`.
- `sessions` — SHA-256 hash of a random 32-byte token, user id, expiry (30 days).
  The raw token exists only on the client and in the login response.
- `email_tokens` — SHA-256 hash of a one-use token, user id, kind (`verify` or
  `reset`), expiry and use time. Verification lives 24 hours, reset 1 hour.
- `auth_failures` — a per-email failure count and lock time. Eight failures lock
  the email for 15 minutes; a successful sign-in clears it.
- `results` — one row per finished game for a signed-in player.
- `metrics` — event name, day and count. No identifier is stored.

HTTP routes under `/api/auth`: `signup`, `signin`, `signout`, `signout-all`,
`me`, `profile` (PATCH), `change-password`, `forgot-password`,
`reset-password`, `verify-email`, `resend-verification`, `export` (JSON
download) and `delete`. Requests are limited to 20 per IP per 10 minutes, and
the limit clears after a successful sign-in. Invalid credentials always return
the same message, so the API does not reveal which emails exist.

Email is sent through Resend when `RESEND_API_KEY` is set. Otherwise the server
prints the message and its link to the log. Mail failure never fails an account
request; it is logged instead.

A password reset and "sign out everywhere" revoke every session and disconnect
sockets for that account (a password change keeps the current session). Account
deletion also removes the player from any room and broadcasts the new room
state.

On a Socket.IO connection the server checks the handshake token against
`sessions` first, then the in-memory guest store. A signed-in identity uses the
account id as its player id, so reconnects, room restoration and result saving
all work without a separate mapping. When a game finishes, the realtime loop
writes each signed-in player's score; guest results stay in memory.

Account deletion verifies the password, deletes the user (cascading sessions,
results and email tokens), removes the player from any room, broadcasts the new
room state, and disconnects sockets that used the account. The web account page
offers JSON export and deletion; the legal pages live at `/terms`, `/privacy`
and `/cookies`.

## New games

Both new games use the same `GameDefinition` contract and the generic
`game:action` event. They never see a socket.

**Quick Guess** has `question` (12 s), `reveal` (6 s) and `finished` phases.
Answers are private until the reveal. The display projection adds
`correctIndex`, `fact` and the names of every correct player, which the TV shows
as the winner. Score is 1000 plus up to 500 for speed.

**Wolves at Dusk** assigns one wolf for 5–7 players, two for 8–9 and three for
10–12, plus a seer and a doctor. Phases are `night` (45 s), `dawn` (6 s),
`discussion` (default 60 s) and `vote` (30 s). The display never receives a
role during play; the controller sees only its own role, the seer's notes and
its pack. The game ends when no wolves remain (village win) or wolves match the
remaining players (wolves win).

## Security

- Every inbound payload is parsed by zod before use.
- Room-scoped authorization: actions read the room from the socket session, not
  from the client payload.
- Host-only actions are checked server-side.
- Answers are choice indices, validated against the current round and deadline.
- A simple per-socket token bucket limits actions to 40 per 10 seconds, and an
  address is limited to 30 join attempts per minute.
- Sign-in has a per-IP limit plus a per-email lock after eight failures, so
  password guessing is expensive without leaking which email exists.
- Display names pass a small blocklist before they are stored or shown.
- Responses carry `nosniff`, frame denial, a referrer policy, a permissions
  policy and HSTS when the public URL is HTTPS.
- CORS origins are configurable; secrets belong in env files, never in the web
  or mobile bundles.
- Room codes are random from a 32-character alphabet; expiry bounds the window
  for guessing.

Passwords are hashed with scrypt (N=16384, r=8, p=1) and compared in constant
time. Session and email tokens are random bytes, stored only as SHA-256 hashes,
single-purpose and revocable. Account deletion, data export, password reset and
sign out everywhere are self-service.

Not yet implemented: OAuth, MFA, persistent audit logs, a shared rate-limit
store across multiple instances, and email delivery monitoring. SQLite is
single-node; move to Postgres before running more than one server instance.

## Operations

- `scripts/backup-db.mjs` runs `VACUUM INTO` for a consistent snapshot without
  stopping the server. Run it before each deploy.
- On start and once a day the server deletes expired sessions, expired email
  links and results older than `RESULT_RETENTION_DAYS` (default 365).
- `/health` reports uptime, rooms, version and email transport. `/api/metrics`
  returns the last 30 days of aggregate counts.
- Unexpected errors are logged with the request id. If `ERROR_WEBHOOK_URL` is
  set, a compact JSON report is posted there with a three second timeout.
- The web build registers a service worker in production. It caches the shell
  and static assets, never `/api` or `/socket.io`, and falls back to
  `index.html` for navigation, so `/solo` works offline.
- The server exposes `/j/:code`, an HTML page with Open Graph tags that
  redirects to the web join screen. Share buttons use it so chat apps show a
  real preview.

## Testing

- `packages/game-trivia/src/engine.test.ts` — scoring, answer privacy, timing
  transitions, round progression, solo sessions, question bank integrity.
- `apps/server/src/rooms/roomManager.test.ts` — codes, reconnect identity,
  roles, capacity, expiry.
- `apps/server/src/app.test.ts` — real Socket.IO clients against an ephemeral
  server: create, join, unauthorized start, start, answer, duplicate answer,
  late join rejection, reconnect with token, unknown room and invalid payloads.
- `apps/server/src/auth.test.ts` — sign-up, duplicate email, weak password,
  terms acceptance, generic sign-in errors, profile update, export, socket
  identity with an account token, and password-confirmed deletion.

## Next steps

1. Mobile account screens and OAuth.
2. Deployment: one container for the server, static hosting for web and PWA,
   HTTPS and explicit CORS origins, plus Postgres before scaling out.
3. More games and a moderation/report flow for public rooms.
