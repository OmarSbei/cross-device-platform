import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { io as createClient, type Socket } from "socket.io-client";
import {
  CLIENT_EVENTS,
  type AuthResponse,
  type RoomActionData,
  type Response,
} from "@tessera/contracts";
import { buildServer, type BuiltServer } from "./app";
import { AccountStore } from "./auth/accounts";
import { loadEnv } from "./env";
import type { Mailer, MailMessage } from "./email/mailer";

let server: BuiltServer;
let base = "";
let accounts: AccountStore;
const clients: Socket[] = [];
const sent: MailMessage[] = [];

const mailer: Mailer = {
  kind: "test",
  async send(message) {
    sent.push(message);
  },
};

function lastToken(kind: "verify" | "reset"): string {
  const prefix = kind === "verify" ? "/verify-email?token=" : "/reset-password?token=";
  for (let index = sent.length - 1; index >= 0; index -= 1) {
    const message = sent[index];
    if (!message || !message.text.includes(prefix)) continue;
    const match = message.text.match(new RegExp(`${prefix.replace(/\?/g, "\\?")}([^\\s]+)`));
    if (match?.[1]) return decodeURIComponent(match[1]);
  }
  throw new Error(`No ${kind} email was captured`);
}

async function post<T>(
  path: string,
  body: unknown,
  token?: string,
): Promise<{ status: number; body: T }> {
  const response = await fetch(`${base}${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  return { status: response.status, body: (await response.json()) as T };
}

beforeAll(async () => {
  accounts = await AccountStore.create({ url: ":memory:" });
  server = await buildServer({
    logger: false,
    accountStore: accounts,
    mailer,
    env: {
      ...loadEnv({}),
      port: 0,
      host: "127.0.0.1",
      databasePath: ":memory:",
      publicWebUrl: "http://127.0.0.1:5173",
    },
  });
  await server.app.listen({ port: 0, host: "127.0.0.1" });
  const address = server.app.server.address() as AddressInfo;
  base = `http://127.0.0.1:${address.port}`;
});

afterAll(async () => {
  for (const client of clients) client.close();
  await server.stop();
});

describe("accounts API", () => {
  const email = "player@example.com";
  const password = "limegreen42";
  let token = "";

  it("creates an account and sends a verification email", async () => {
    const response = await post<AuthResponse>("/api/auth/signup", {
      name: "Ada",
      email,
      password,
      acceptTerms: true,
      ageConfirmed: true,
    });
    expect(response.status).toBe(201);
    expect(response.body.token).toBeTruthy();
    expect(response.body.account.email).toBe(email);
    expect(response.body.account.name).toBe("Ada");
    expect(response.body.account.stats.gamesPlayed).toBe(0);
    expect(response.body.account.emailVerified).toBe(false);
    expect(sent.some((message) => message.subject.includes("Confirm"))).toBe(true);
    token = response.body.token;
  });

  it("verifies the email with the token from the message", async () => {
    const verify = await post<{ verified: boolean }>("/api/auth/verify-email", {
      token: lastToken("verify"),
    });
    expect(verify.status).toBe(200);
    expect(verify.body.verified).toBe(true);

    const reused = await post<{ code: string }>("/api/auth/verify-email", {
      token: lastToken("verify"),
    });
    expect(reused.status).toBe(400);
    expect(reused.body.code).toBe("TOKEN_INVALID");
  });

  it("rejects duplicate emails", async () => {
    const response = await post<{ code: string }>("/api/auth/signup", {
      name: "Ada",
      email: "PLAYER@example.com",
      password,
      acceptTerms: true,
      ageConfirmed: true,
    });
    expect(response.status).toBe(409);
    expect(response.body.code).toBe("EMAIL_IN_USE");
  });

  it("rejects weak passwords, missing terms and missing age", async () => {
    const weak = await post<{ code: string }>("/api/auth/signup", {
      name: "Bob",
      email: "bob@example.com",
      password: "short",
      acceptTerms: true,
      ageConfirmed: true,
    });
    expect(weak.status).toBe(400);
    expect(weak.body.code).toBe("INVALID_PAYLOAD");

    const noTerms = await post<{ code: string }>("/api/auth/signup", {
      name: "Bob",
      email: "bob@example.com",
      password,
      acceptTerms: false,
      ageConfirmed: true,
    });
    expect(noTerms.status).toBe(400);

    const noAge = await post<{ code: string }>("/api/auth/signup", {
      name: "Bob",
      email: "bob@example.com",
      password,
      acceptTerms: true,
      ageConfirmed: false,
    });
    expect(noAge.status).toBe(400);
  });

  it("does not reveal whether an email exists on sign in", async () => {
    const missing = await post<{ code: string; message: string }>(
      "/api/auth/signin",
      { email: "nobody@example.com", password },
    );
    expect(missing.status).toBe(401);
    expect(missing.body.code).toBe("INVALID_CREDENTIALS");

    const wrong = await post<{ message: string }>("/api/auth/signin", {
      email,
      password: "wrong-password1",
    });
    expect(wrong.status).toBe(401);
    expect(missing.body.message).toBe("Email or password is incorrect");
  });

  it("signs in and restores the profile", async () => {
    const signedIn = await post<AuthResponse>("/api/auth/signin", {
      email,
      password,
    });
    expect(signedIn.status).toBe(200);
    expect(signedIn.body.account.emailVerified).toBe(true);
    token = signedIn.body.token;

    const me = await fetch(`${base}/api/auth/me`, {
      headers: { authorization: `Bearer ${token}` },
    });
    const body = (await me.json()) as { account: { name: string } };
    expect(me.status).toBe(200);
    expect(body.account.name).toBe("Ada");

    const anonymous = await fetch(`${base}/api/auth/me`);
    expect(anonymous.status).toBe(401);
  });

  it("updates the display name and blocks rude names", async () => {
    const response = await fetch(`${base}/api/auth/profile`, {
      method: "PATCH",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ name: "Ada Lovelace" }),
    });
    expect(response.status).toBe(200);
    const body = (await response.json()) as { account: { name: string } };
    expect(body.account.name).toBe("Ada Lovelace");

    const rude = await fetch(`${base}/api/auth/profile`, {
      method: "PATCH",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ name: "f u c k" }),
    });
    expect(rude.status).toBe(400);
  });

  it("changes the password and signs out other sessions", async () => {
    const second = await post<AuthResponse>("/api/auth/signin", {
      email,
      password,
    });
    const otherToken = second.body.token;

    const changed = await post<{ ok: boolean }>(
      "/api/auth/change-password",
      { currentPassword: password, newPassword: "bluebird77" },
      token,
    );
    expect(changed.status).toBe(200);

    const oldPassword = await post<{ code: string }>("/api/auth/signin", {
      email,
      password,
    });
    expect(oldPassword.status).toBe(401);

    const newPassword = await post<AuthResponse>("/api/auth/signin", {
      email,
      password: "bluebird77",
    });
    expect(newPassword.status).toBe(200);
    token = newPassword.body.token;

    const otherMe = await fetch(`${base}/api/auth/me`, {
      headers: { authorization: `Bearer ${otherToken}` },
    });
    expect(otherMe.status).toBe(401);
  });

  it("resets a forgotten password from an email link", async () => {
    const before = sent.length;
    const unknown = await post<{ ok: boolean }>("/api/auth/forgot-password", {
      email: "nobody@example.com",
    });
    expect(unknown.status).toBe(200);
    expect(sent.length).toBe(before);

    const known = await post<{ ok: boolean }>("/api/auth/forgot-password", {
      email,
    });
    expect(known.status).toBe(200);
    const resetToken = lastToken("reset");

    const reset = await post<AuthResponse>("/api/auth/reset-password", {
      token: resetToken,
      password: "sunflower88",
    });
    expect(reset.status).toBe(200);
    expect(reset.body.account.email).toBe(email);
    token = reset.body.token;

    const reused = await post<{ code: string }>("/api/auth/reset-password", {
      token: resetToken,
      password: "sunflower99",
    });
    expect(reused.status).toBe(400);
    expect(reused.body.code).toBe("TOKEN_INVALID");
  });

  it("signs out every device", async () => {
    const other = await post<AuthResponse>("/api/auth/signin", {
      email,
      password: "sunflower88",
    });
    const otherToken = other.body.token;

    const all = await post<{ ok: boolean }>("/api/auth/signout-all", {}, token);
    expect(all.status).toBe(200);

    for (const candidate of [token, otherToken]) {
      const me = await fetch(`${base}/api/auth/me`, {
        headers: { authorization: `Bearer ${candidate}` },
      });
      expect(me.status).toBe(401);
    }

    const again = await post<AuthResponse>("/api/auth/signin", {
      email,
      password: "sunflower88",
    });
    token = again.body.token;
  });

  it("exports account data", async () => {
    const response = await fetch(`${base}/api/auth/export`, {
      headers: { authorization: `Bearer ${token}` },
    });
    expect(response.status).toBe(200);
    expect(response.headers.get("content-disposition")).toContain(
      "tessera-account.json",
    );
    const body = (await response.json()) as { account: { email: string } };
    expect(body.account.email).toBe(email);
  });

  it("uses the account identity on the realtime socket", async () => {
    const socket = createClient(base, {
      transports: ["websocket"],
      forceNew: true,
      auth: { token },
      reconnection: false,
    });
    clients.push(socket);
    await new Promise<void>((resolve, reject) => {
      socket.once("connect", () => resolve());
      socket.once("connect_error", reject);
    });
    const response = await new Promise<Response<RoomActionData>>(
      (resolve, reject) => {
        socket.timeout(5000).emit(
          CLIENT_EVENTS.roomCreate,
          { name: "Ignored guest name", roles: ["player"] },
          (error: Error | null, data: Response<RoomActionData>) => {
            if (error) reject(error);
            else resolve(data);
          },
        );
      },
    );
    expect(response.ok).toBe(true);
    if (!response.ok) throw new Error("create failed");
    expect(response.data.room.you?.name).toBe("Ada Lovelace");
    expect(response.data.room.room.players[0]?.id).toBe(
      response.data.room.you?.id,
    );
    socket.close();
  });

  it("refuses to delete with the wrong password, then deletes", async () => {
    const wrong = await post<{ code: string }>(
      "/api/auth/delete",
      { password: "not-the-password1", confirm: true },
      token,
    );
    expect(wrong.status).toBe(403);

    const deleted = await post<{ ok: boolean }>(
      "/api/auth/delete",
      { password: "sunflower88", confirm: true },
      token,
    );
    expect(deleted.status).toBe(200);
    expect(deleted.body.ok).toBe(true);
    expect(await accounts.countAccounts()).toBe(0);

    const me = await fetch(`${base}/api/auth/me`, {
      headers: { authorization: `Bearer ${token}` },
    });
    expect(me.status).toBe(401);
  });
});
