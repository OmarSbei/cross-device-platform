import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { MailMessage } from "./email/mailer";
import { buildServer, type BuiltServer } from "./app";
import { AccountStore } from "./auth/accounts";
import { loadEnv } from "./env";

let server: BuiltServer;
const sent: MailMessage[] = [];

beforeAll(async () => {
  server = await buildServer({
    logger: false,
    accountStore: await AccountStore.create({ url: ":memory:" }),
    mailer: {
      kind: "console",
      async send(message) {
        sent.push(message);
      },
    },
    env: {
      ...loadEnv({}),
      databasePath: ":memory:",
      supportEmail: "support.sbei@gmail.com",
    },
  });
});

afterAll(async () => {
  await server.stop();
});

describe("game recommendations", () => {
  it("sends the recommendation to the support address", async () => {
    const response = await server.app.inject({
      method: "POST",
      url: "/api/recommendations",
      payload: {
        name: "Alex",
        email: "alex@example.com",
        game: "Quick Guess",
        message: "Please add a drawing game for the whole room.",
      },
    });

    expect(response.statusCode).toBe(202);
    expect(response.json()).toMatchObject({ ok: true, delivered: false });
    expect(sent).toHaveLength(1);
    expect(sent[0]?.to).toBe("support.sbei@gmail.com");
    expect(sent[0]?.replyTo).toBe("alex@example.com");
    expect(sent[0]?.subject).toContain("Quick Guess");
    expect(sent[0]?.text).toContain("Please add a drawing game");
  });

  it("sends a new game idea with its description", async () => {
    const response = await server.app.inject({
      method: "POST",
      url: "/api/recommendations",
      payload: {
        kind: "new_game",
        name: "Bea",
        email: "bea@example.com",
        gameName: "Draw & Guess",
        description:
          "One player draws a word on their phone. Everyone else guesses on their phone.",
      },
    });

    expect(response.statusCode).toBe(202);
    const email = sent.at(-1);
    expect(email?.subject).toBe("New game idea: Draw & Guess");
    expect(email?.text).toContain("Proposed name: Draw & Guess");
    expect(email?.text).toContain("One player draws a word");
    expect(email?.replyTo).toBe("bea@example.com");
  });

  it("rejects a new game without a description", async () => {
    const response = await server.app.inject({
      method: "POST",
      url: "/api/recommendations",
      payload: { kind: "new_game", gameName: "Draw & Guess" },
    });

    expect(response.statusCode).toBe(400);
  });

  it("rejects a message that is too short", async () => {
    const response = await server.app.inject({
      method: "POST",
      url: "/api/recommendations",
      payload: { message: "more" },
    });

    expect(response.statusCode).toBe(400);
  });
});
