import type { FastifyInstance } from "fastify";
import type { Env } from "../env";

async function reportError(
  env: Env,
  error: Error,
  context: Record<string, unknown>,
): Promise<void> {
  if (!env.errorWebhookUrl) return;
  try {
    await fetch(env.errorWebhookUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        service: "tessera-server",
        version: env.version,
        at: new Date().toISOString(),
        message: error.message,
        stack: error.stack?.slice(0, 4000),
        ...context,
      }),
      signal: AbortSignal.timeout(3000),
    });
  } catch {
    // Reporting must never take the server down.
  }
}

/**
 * Response headers for browsers and proxies, plus one place where unexpected
 * errors are logged and reported. CSP stays permissive for the Vite dev server;
 * the static host can add a stricter policy in production.
 */
export function applyHardening(app: FastifyInstance, env: Env): void {
  app.addHook("onSend", async (_request, reply, payload) => {
    reply.header("x-content-type-options", "nosniff");
    reply.header("x-frame-options", "DENY");
    reply.header("referrer-policy", "strict-origin-when-cross-origin");
    reply.header("permissions-policy", "camera=(self), microphone=(), geolocation=()");
    reply.header("cross-origin-opener-policy", "same-origin");
    if (env.publicWebUrl.startsWith("https://")) {
      reply.header(
        "strict-transport-security",
        "max-age=31536000; includeSubDomains",
      );
    }
    return payload;
  });

  app.setErrorHandler((error: Error & { statusCode?: number }, request, reply) => {
    const status = typeof error.statusCode === "number" ? error.statusCode : 500;
    if (status >= 500) {
      request.log.error(error);
      void reportError(env, error, {
        requestId: request.id,
        method: request.method,
        path: request.url,
      });
      return reply
        .code(status)
        .send({ code: "INTERNAL", message: "Something went wrong. Try again." });
    }
    return reply
      .code(status)
      .send({ code: "INVALID_PAYLOAD", message: error.message });
  });
}
