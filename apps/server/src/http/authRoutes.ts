import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import {
  AVATARS,
  TERMS_VERSION,
  changePasswordSchema,
  deleteAccountSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  signInSchema,
  signUpSchema,
  updateProfileSchema,
  verifyEmailSchema,
  type AccountProfile,
  type AuthResponse,
} from "@tessera/contracts";
import { AccountError, type AccountStore } from "../auth/accounts";
import {
  htmlFor,
  resetEmail,
  verificationEmail,
  type Mailer,
} from "../email/mailer";
import { moderateName } from "../util/moderation";
import { AttemptLimiter } from "./rateLimit";

export interface AuthRouteDeps {
  accounts: AccountStore;
  publicWebUrl: string;
  mailer: Mailer;
  onAccountDeleted: (userId: string) => void;
  /** Disconnect sockets after a password reset or "sign out everywhere". */
  onSessionsRevoked: (userId: string, keepToken?: string) => void;
  recordMetric?: (name: string) => void;
  now?: () => number;
}

function bearer(request: FastifyRequest): string | null {
  const header = request.headers.authorization;
  if (!header) return null;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match?.[1] ?? null;
}

async function authPayload(
  accounts: AccountStore,
  identityId: string,
  token: string,
  expiresAt: number,
): Promise<AuthResponse> {
  const account = await accounts.getProfile(identityId);
  if (!account) throw new Error("Account missing after authentication");
  return { token, expiresAt, account };
}

function errorBody(code: string, message: string) {
  return { code, message };
}

export function registerAuthRoutes(
  app: FastifyInstance,
  deps: AuthRouteDeps,
): void {
  const limiter = new AttemptLimiter(20, 10 * 60 * 1000, deps.now);
  const mailer = deps.mailer;
  const { accounts } = deps;

  function limited(request: FastifyRequest, reply: FastifyReply): boolean {
    if (limiter.take(request.ip)) return false;
    void reply
      .code(429)
      .send(
        errorBody(
          "TOO_MANY_ATTEMPTS",
          "Too many attempts. Wait a few minutes and try again.",
        ),
      );
    return true;
  }

  async function requireAccount(
    request: FastifyRequest,
    reply: FastifyReply,
  ): Promise<AccountProfile | null> {
    const token = bearer(request);
    const profile = token ? await accounts.getProfileByToken(token) : null;
    if (!profile) {
      void reply.code(401).send(errorBody("UNAUTHORIZED", "Sign in to continue"));
      return null;
    }
    return profile;
  }

  async function sendVerification(profile: AccountProfile): Promise<void> {
    try {
      const token = await accounts.createEmailToken(profile.id, "verify");
      void mailer
        .send(
          {
            to: profile.email,
            subject: "Confirm your Tessera email",
            ...verificationEmail(deps.publicWebUrl, profile.name, token),
          },
        )
        .catch((error) => {
          app.log.error(error, "verification email failed");
        });
    } catch (error) {
      app.log.error(error, "could not create verification token");
    }
  }

  app.post("/api/auth/signup", async (request, reply) => {
    if (limited(request, reply)) return reply;
    const parsed = signUpSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply
        .code(400)
        .send(
          errorBody(
            "INVALID_PAYLOAD",
            parsed.error.issues[0]?.message ?? "Check your details",
          ),
        );
    }
    if (parsed.data.name && !moderateName(parsed.data.name).ok) {
      return reply
        .code(400)
        .send(errorBody("NAME_NOT_ALLOWED", "Choose a different display name"));
    }
    try {
      const result = await accounts.signUp({
        name: (parsed.data.name && parsed.data.name.trim()) || `Player${Math.floor(1000 + Math.random() * 9000)}`,
        email: parsed.data.email,
        password: parsed.data.password,
        termsVersion: TERMS_VERSION,
      });
      limiter.clear(request.ip);
      const profile = await accounts.getProfile(result.identity.id);
      if (profile) void sendVerification(profile);
      deps.recordMetric?.("signup");
      return reply
        .code(201)
        .send(
          await authPayload(
            accounts,
            result.identity.id,
            result.token,
            result.expiresAt,
          ),
        );
    } catch (error) {
      if (error instanceof AccountError && error.code === "EMAIL_IN_USE") {
        return reply.code(409).send(errorBody("EMAIL_IN_USE", error.message));
      }
      request.log.error(error, "signup failed");
      return reply
        .code(500)
        .send(errorBody("INTERNAL", "Could not create the account"));
    }
  });

  app.post("/api/auth/signin", async (request, reply) => {
    if (limited(request, reply)) return reply;
    const parsed = signInSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply
        .code(400)
        .send(errorBody("INVALID_PAYLOAD", "Enter your email and password"));
    }
    try {
      const result = await accounts.signIn({
        email: parsed.data.email,
        password: parsed.data.password,
      });
      limiter.clear(request.ip);
      deps.recordMetric?.("signin");
      return reply.send(
        await authPayload(accounts, result.identity.id, result.token, result.expiresAt),
      );
    } catch (error) {
      if (error instanceof AccountError && error.code === "ACCOUNT_LOCKED") {
        return reply.code(429).send(errorBody("ACCOUNT_LOCKED", error.message));
      }
      if (error instanceof AccountError) {
        return reply
          .code(401)
          .send(errorBody("INVALID_CREDENTIALS", error.message));
      }
      request.log.error(error, "signin failed");
      return reply.code(500).send(errorBody("INTERNAL", "Could not sign in"));
    }
  });

  app.post("/api/auth/signout", async (request, reply) => {
    const token = bearer(request);
    if (token) await accounts.signOut(token);
    return reply.send({ ok: true });
  });

  app.post("/api/auth/signout-all", async (request, reply) => {
    const profile = await requireAccount(request, reply);
    if (!profile) return reply;
    await accounts.revokeAllSessions(profile.id);
    deps.onSessionsRevoked(profile.id);
    return reply.send({ ok: true });
  });

  app.get("/api/auth/me", async (request, reply) => {
    const profile = await requireAccount(request, reply);
    if (!profile) return reply;
    return reply.send({ account: profile });
  });

  app.patch("/api/auth/profile", async (request, reply) => {
    const profile = await requireAccount(request, reply);
    if (!profile) return reply;
    const parsed = updateProfileSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply
        .code(400)
        .send(
          errorBody(
            "INVALID_PAYLOAD",
            parsed.error.issues[0]?.message ?? "Enter a valid name",
          ),
        );
    }
    if (!moderateName(parsed.data.name).ok) {
      return reply
        .code(400)
        .send(errorBody("NAME_NOT_ALLOWED", "Choose a different display name"));
    }
    const updated = await accounts.updateName(profile.id, parsed.data.name);
    return reply.send({ account: updated });
  });

  app.patch("/api/auth/avatar", async (request, reply) => {
    const profile = await requireAccount(request, reply);
    if (!profile) return reply;
    const body = request.body as { avatar?: unknown };
    const avatar = typeof body?.avatar === "string" ? body.avatar : "";
    if (!AVATARS.includes(avatar as (typeof AVATARS)[number])) {
      return reply
        .code(400)
        .send(errorBody("INVALID_PAYLOAD", "Choose a valid avatar"));
    }
    const updated = await accounts.updateAvatar(profile.id, avatar);
    return reply.send({ account: updated });
  });

  app.post("/api/auth/change-password", async (request, reply) => {
    const profile = await requireAccount(request, reply);
    if (!profile) return reply;
    if (limited(request, reply)) return reply;
    const parsed = changePasswordSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply
        .code(400)
        .send(
          errorBody(
            "INVALID_PAYLOAD",
            parsed.error.issues[0]?.message ?? "Check the new password",
          ),
        );
    }
    if (parsed.data.currentPassword === parsed.data.newPassword) {
      return reply
        .code(400)
        .send(errorBody("INVALID_PAYLOAD", "Choose a new password"));
    }
    const ok = await accounts.changePassword(
      profile.id,
      parsed.data.currentPassword,
      parsed.data.newPassword,
    );
    if (!ok) {
      return reply
        .code(403)
        .send(errorBody("INVALID_CREDENTIALS", "Current password is incorrect"));
    }
    const token = bearer(request);
    if (token) await accounts.revokeOtherSessions(profile.id, token);
    deps.onSessionsRevoked(profile.id, token ?? undefined);
    return reply.send({ ok: true });
  });

  app.post("/api/auth/forgot-password", async (request, reply) => {
    if (limited(request, reply)) return reply;
    const parsed = forgotPasswordSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply
        .code(400)
        .send(errorBody("INVALID_PAYLOAD", "Enter a valid email address"));
    }
    const reset = await accounts.createPasswordReset(parsed.data.email);
    if (reset) {
      void mailer
        .send(
          {
            to: reset.email,
            subject: "Reset your Tessera password",
            ...resetEmail(deps.publicWebUrl, reset.name, reset.token),
          },
        )
        .catch((error) => {
          app.log.error(error, "reset email failed");
        });
    }
    // The same answer for known and unknown addresses.
    return reply.send({
      ok: true,
      message: "If that email has an account, a reset link is on its way.",
    });
  });

  app.post("/api/auth/reset-password", async (request, reply) => {
    if (limited(request, reply)) return reply;
    const parsed = resetPasswordSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply
        .code(400)
        .send(
          errorBody(
            "INVALID_PAYLOAD",
            parsed.error.issues[0]?.message ?? "Check the new password",
          ),
        );
    }
    try {
      const result = await accounts.resetPassword(
        parsed.data.token,
        parsed.data.password,
      );
      limiter.clear(request.ip);
      deps.onSessionsRevoked(result.userId);
      return reply.send(
        await authPayload(accounts, result.userId, result.token, result.expiresAt),
      );
    } catch (error) {
      if (error instanceof AccountError) {
        return reply
          .code(400)
          .send(errorBody(error.code, error.message));
      }
      request.log.error(error, "reset failed");
      return reply
        .code(500)
        .send(errorBody("INTERNAL", "Could not reset the password"));
    }
  });

  app.post("/api/auth/verify-email", async (request, reply) => {
    if (limited(request, reply)) return reply;
    const parsed = verifyEmailSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply
        .code(400)
        .send(errorBody("INVALID_PAYLOAD", "This link is not valid"));
    }
    try {
      const profile = await accounts.verifyEmail(parsed.data.token);
      return reply.send({ verified: true, account: profile });
    } catch (error) {
      if (error instanceof AccountError) {
        return reply.code(400).send(errorBody(error.code, error.message));
      }
      request.log.error(error, "verify failed");
      return reply
        .code(500)
        .send(errorBody("INTERNAL", "Could not verify the email"));
    }
  });

  app.post("/api/auth/resend-verification", async (request, reply) => {
    const profile = await requireAccount(request, reply);
    if (!profile) return reply;
    if (limited(request, reply)) return reply;
    if (profile.emailVerified) {
      return reply
        .code(400)
        .send(errorBody("ALREADY_VERIFIED", "This email is already confirmed"));
    }
    void sendVerification(profile);
    return reply.send({ ok: true, message: "Verification email sent." });
  });

  app.get("/api/auth/export", async (request, reply) => {
    const profile = await requireAccount(request, reply);
    if (!profile) return reply;
    const data = await accounts.exportData(profile.id);
    void reply.header(
      "content-disposition",
      'attachment; filename="tessera-account.json"',
    );
    return reply.send(data);
  });

  app.post("/api/auth/delete", async (request, reply) => {
    const profile = await requireAccount(request, reply);
    if (!profile) return reply;
    const parsed = deleteAccountSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply
        .code(400)
        .send(
          errorBody(
            "INVALID_PAYLOAD",
            parsed.error.issues[0]?.message ?? "Confirm the deletion",
          ),
        );
    }
    const result = await accounts.deleteAccount(
      profile.id,
      parsed.data.password,
    );
    if (!result.deleted) {
      if (result.reason === "INVALID_CREDENTIALS") {
        return reply
          .code(403)
          .send(errorBody("INVALID_CREDENTIALS", "Password is incorrect"));
      }
      return reply
        .code(404)
        .send(errorBody("ACCOUNT_NOT_FOUND", "This account no longer exists"));
    }
    deps.onAccountDeleted(profile.id);
    return reply.send({ ok: true });
  });
}
