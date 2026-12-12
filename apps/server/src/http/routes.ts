import type { FastifyInstance } from "fastify";
import type {
  BrandResponse,
  HealthResponse,
  RoomLookupResponse,
} from "@tessera/contracts";
import type { AccountStore } from "../auth/accounts";
import type { Env } from "../env";
import type { RoomManager } from "../rooms/roomManager";
import { catalogWithUpcoming } from "../games/registry";

export interface RouteDeps {
  rooms: RoomManager;
  env: Env;
  startedAt: number;
  accounts: AccountStore;
  emailTransport: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function registerRoutes(app: FastifyInstance, deps: RouteDeps): void {
  app.get("/health", async (): Promise<HealthResponse & { email: string }> => ({
    ok: true,
    uptimeSeconds: Math.round((Date.now() - deps.startedAt) / 1000),
    rooms: deps.rooms.count(),
    version: deps.env.version,
    email: deps.emailTransport,
  }));

  app.get("/api/brand", async (): Promise<BrandResponse> => ({
    name: deps.env.brandName,
    tagline: deps.env.brandTagline,
  }));

  app.get("/api/games", async () => catalogWithUpcoming());

  app.get("/api/rooms/:code", async (request): Promise<RoomLookupResponse> => {
    const code = (request.params as { code: string }).code.toUpperCase();
    const room = deps.rooms.get(code);
    if (!room) return { found: false };
    return {
      found: true,
      room: {
        code: room.code,
        status: room.status,
        gameId: room.gameId,
        playerCount: deps.rooms.playerCount(room),
        maxPlayers: room.maxPlayers,
      },
    };
  });

  // Aggregate, cookieless product numbers. No identifiers are stored.
  app.get("/api/metrics", async () => {
    const summary = await deps.accounts.metricsSummary(30);
    return {
      ...summary,
      roomsOpen: deps.rooms.count(),
      accounts: await deps.accounts.countAccounts(),
    };
  });

  app.post("/api/metrics/event", async (request, reply) => {
    const names = new Set([
      "page_view",
      "share_click",
      "install_prompt",
      "solo_start",
      "solo_finish",
    ]);
    const body = (request.body ?? {}) as { name?: unknown };
    if (typeof body.name !== "string" || !names.has(body.name)) {
      return reply.code(400).send({ ok: false });
    }
    void deps.accounts.recordMetric(body.name).catch(() => {});
    return reply.code(202).send({ ok: true });
  });

  /**
   * Shareable room link with Open Graph tags. Chat apps read this page; a
   * browser goes straight to the web join screen.
   */
  app.get("/j/:code", async (request, reply) => {
    const code = String((request.params as { code: string }).code)
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "")
      .slice(0, 6);
    const target = `${deps.env.publicWebUrl}/join/${code}`;
    const title = `${deps.env.brandName} · Join room ${code}`;
    const description = "Scan or tap to join the game. Your phone is the controller.";
    const image = `${deps.env.publicWebUrl}/og-cover.jpg`;
    const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<meta name="description" content="${escapeHtml(description)}">
<meta property="og:type" content="website">
<meta property="og:title" content="${escapeHtml(title)}">
<meta property="og:description" content="${escapeHtml(description)}">
<meta property="og:image" content="${escapeHtml(image)}">
<meta property="og:url" content="${escapeHtml(target)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${escapeHtml(title)}">
<meta name="twitter:description" content="${escapeHtml(description)}">
<meta name="twitter:image" content="${escapeHtml(image)}">
<link rel="canonical" href="${escapeHtml(target)}">
<meta http-equiv="refresh" content="0;url=${escapeHtml(target)}">
<style>body{background:#07080d;color:#f4f5fb;font-family:system-ui,sans-serif;display:grid;place-items:center;height:100vh;margin:0}a{color:#c9f95b}</style>
</head>
<body>
<main>
<h1>Join room ${escapeHtml(code)}</h1>
<p>Opening the controller…</p>
<p><a href="${escapeHtml(target)}">Tap here if nothing happens</a></p>
</main>
<script>location.replace(${JSON.stringify(target)});</script>
</body>
</html>`;
    return reply
      .header("content-type", "text/html; charset=utf-8")
      .header("cache-control", "public, max-age=60")
      .send(html);
  });
}
