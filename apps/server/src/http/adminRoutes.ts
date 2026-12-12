import type { FastifyInstance } from "fastify";
import type { AccountStore } from "../auth/accounts";

export interface AdminRouteDeps {
  accounts: AccountStore;
  adminToken: string | null;
}

export function registerAdminRoutes(
  app: FastifyInstance,
  deps: AdminRouteDeps,
): void {
  function requireAdmin(request: { headers: Record<string, unknown> }): boolean {
    if (!deps.adminToken) return false;
    const header = request.headers["x-admin-token"];
    const value = Array.isArray(header) ? header[0] : header;
    return typeof value === "string" && value === deps.adminToken;
  }

  app.get("/api/admin/accounts", async (request, reply) => {
    if (!deps.adminToken) {
      return reply
        .code(503)
        .send({ ok: false, message: "Admin token not configured" });
    }
    if (!requireAdmin(request)) {
      return reply.code(401).send({ ok: false, message: "Unauthorized" });
    }
    const accounts = await deps.accounts.listAccounts();
    return reply.send({ accounts });
  });

  app.get("/api/admin/metrics", async (request, reply) => {
    if (!deps.adminToken) {
      return reply
        .code(503)
        .send({ ok: false, message: "Admin token not configured" });
    }
    if (!requireAdmin(request)) {
      return reply.code(401).send({ ok: false, message: "Unauthorized" });
    }
    return reply.send(await deps.accounts.metricsSummary());
  });
}