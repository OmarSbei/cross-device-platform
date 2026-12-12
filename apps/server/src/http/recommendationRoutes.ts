import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { htmlFor, type Mailer } from "../email/mailer";
import { AttemptLimiter } from "./rateLimit";

const recommendationSchema = z
  .object({
    kind: z.enum(["new_game", "idea"]).default("idea"),
    name: z.string().trim().min(2).max(40).optional(),
    email: z.string().trim().email().max(200).optional(),
    game: z.string().trim().max(60).optional(),
    gameName: z.string().trim().max(60).optional(),
    description: z.string().trim().max(3000).optional(),
    message: z.string().trim().max(2000).optional(),
    // Hidden field for bots. A real form leaves it empty.
    website: z.string().max(0).optional(),
  })
  .superRefine((value, ctx) => {
    if (value.kind === "new_game") {
      if (!value.gameName || value.gameName.length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["gameName"],
          message: "Enter the name of the new game.",
        });
      }
      if (!value.description || value.description.length < 20) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["description"],
          message: "Describe the game in at least 20 characters.",
        });
      }
      return;
    }
    if (!value.message || value.message.length < 10) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["message"],
        message: "Write a short recommendation first.",
      });
    }
  });

export interface RecommendationRouteDeps {
  mailer: Mailer;
  supportEmail: string;
  publicWebUrl: string;
  now?: () => number;
}

export function registerRecommendationRoutes(
  app: FastifyInstance,
  deps: RecommendationRouteDeps,
): void {
  const limiter = new AttemptLimiter(5, 10 * 60 * 1000, deps.now);

  app.post("/api/recommendations", async (request, reply) => {
    if (!limiter.take(request.ip)) {
      return reply.code(429).send({
        code: "TOO_MANY_ATTEMPTS",
        message: "Too many messages. Wait a few minutes and try again.",
      });
    }

    const parsed = recommendationSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      return reply.code(400).send({
        code: "INVALID_PAYLOAD",
        message:
          parsed.error.issues[0]?.message ?? "Check the recommendation text.",
      });
    }

    if (parsed.data.website) {
      return reply.code(202).send({ ok: true, delivered: true });
    }

    const { kind, name, email, game, gameName, description, message } =
      parsed.data;
    const isNewGame = kind === "new_game";
    const subject = isNewGame
      ? `New game idea: ${gameName}`
      : `Game recommendation: ${game || "General idea"}`;

    const text = isNewGame
      ? [
          "New game recommendation",
          "",
          `Proposed name: ${gameName}`,
          `From: ${name || "Anonymous player"}`,
          ...(email ? [`Reply to: ${email}`] : []),
          "",
          "Game description:",
          description,
          "",
          `Sent from ${deps.publicWebUrl}`,
        ].join("\n")
      : [
          "New game recommendation",
          "",
          `Game: ${game || "General idea"}`,
          `From: ${name || "Anonymous player"}`,
          ...(email ? [`Reply to: ${email}`] : []),
          "",
          message,
          "",
          `Sent from ${deps.publicWebUrl}`,
        ].join("\n");

    try {
      await deps.mailer.send(
        htmlFor({
          to: deps.supportEmail,
          ...(email ? { replyTo: email } : {}),
          subject,
          text,
        }),
      );
    } catch (error) {
      request.log.error(error, "recommendation email failed");
      return reply.code(502).send({
        code: "EMAIL_FAILED",
        message:
          "The message could not be sent. Email support.sbei@gmail.com directly.",
      });
    }

    return reply.code(202).send({
      ok: true,
      // With no email provider the message only prints in the server log.
      delivered: deps.mailer.kind !== "console",
      message: "Thank you. We read every recommendation.",
    });
  });
}
