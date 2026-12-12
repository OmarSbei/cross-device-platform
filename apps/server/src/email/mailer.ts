import nodemailer from "nodemailer";
import type { Env } from "../env";

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
  replyTo?: string;
}

export interface Mailer {
  /** "console" means the link is printed instead of delivered. */
  readonly kind: string;
  send(message: MailMessage): Promise<void>;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export interface EmailContent {
  text: string;
  html: string;
}

function emailShell(
  publicWebUrl: string,
  title: string,
  intro: string,
  buttonLabel: string,
  buttonUrl: string,
  note: string,
): EmailContent {
  const text = [
    intro,
    "",
    buttonUrl,
    "",
    note,
  ].join("\n");
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:0;background:#0b0d14;font-family:system-ui,-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#e8eaf0;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0b0d14;padding:24px 0;">
    <tr>
      <td align="center">
        <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#151823;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="padding:0;">
              <img src="${publicWebUrl}/og-cover.jpg" alt="Tessera" width="560" style="display:block;width:100%;height:auto;border:0;" />
            </td>
          </tr>
          <tr>
            <td style="padding:32px 32px 8px;">
              <h1 style="margin:0 0 12px;font-size:22px;line-height:1.3;color:#ffffff;">${escapeHtml(title)}</h1>
              <p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#c7cad6;">${escapeHtml(intro)}</p>
              <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 24px;">
                <tr>
                  <td style="border-radius:10px;background:#6c5ce7;">
                    <a href="${buttonUrl}" style="display:inline-block;padding:14px 28px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:10px;">${escapeHtml(buttonLabel)}</a>
                  </td>
                </tr>
              </table>
              <p style="margin:0 0 8px;font-size:13px;line-height:1.5;color:#8a8fa3;">${escapeHtml(note)}</p>
              <p style="margin:0;font-size:12px;line-height:1.5;color:#6b7084;word-break:break-all;">Or copy this link:<br><a href="${buttonUrl}" style="color:#8a8fa3;">${escapeHtml(buttonUrl)}</a></p>
            </td>
          </tr>
          <tr>
            <td style="padding:16px 32px 24px;border-top:1px solid #23263a;">
              <p style="margin:0;font-size:12px;line-height:1.5;color:#6b7084;">Tessera &middot; Every screen. One game.<br>If you did not request this, you can ignore this email.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
  return { text, html };
}

export function verificationEmail(
  publicWebUrl: string,
  name: string,
  token: string,
): EmailContent {
  const url = `${publicWebUrl}/verify-email?token=${encodeURIComponent(token)}`;
  return emailShell(
    publicWebUrl,
    "Confirm your email",
    `Hi ${name}, confirm your email address for Tessera to finish setting up your account.`,
    "Confirm email",
    url,
    "This link works once and expires in 24 hours.",
  );
}

export function resetEmail(
  publicWebUrl: string,
  name: string,
  token: string,
): EmailContent {
  const url = `${publicWebUrl}/reset-password?token=${encodeURIComponent(token)}`;
  return emailShell(
    publicWebUrl,
    "Reset your password",
    `Hi ${name}, someone asked to reset the password for your Tessera account.`,
    "Reset password",
    url,
    "This link works once and expires in 1 hour.",
  );
}

export function createMailer(env: Env): Mailer {
  if (env.resendApiKey) {
    return {
      kind: "resend",
      async send(message) {
        const response = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            authorization: `Bearer ${env.resendApiKey}`,
            "content-type": "application/json",
          },
          body: JSON.stringify({
            from: env.emailFrom,
            to: [message.to],
            subject: message.subject,
            text: message.text,
            ...(message.replyTo ? { reply_to: message.replyTo } : {}),
            ...(message.html ? { html: message.html } : {}),
          }),
        });
        if (!response.ok) {
          const body = await response.text();
          throw new Error(`Email provider returned ${response.status}: ${body.slice(0, 300)}`);
        }
      },
    };
  }

  if (env.smtpUser && env.smtpPass) {
    const transporter = nodemailer.createTransport({
      host: env.smtpHost || "smtp.gmail.com",
      port: env.smtpPort,
      secure: env.smtpPort === 465,
      auth: {
        user: env.smtpUser,
        pass: env.smtpPass,
      },
    });
    return {
      kind: "smtp",
      async send(message) {
        await transporter.sendMail({
          from: env.emailFrom.includes("<") ? env.emailFrom : `Tessera <${env.smtpUser}>`,
          to: message.to,
          subject: message.subject,
          text: message.text,
          ...(message.replyTo ? { replyTo: message.replyTo } : {}),
          ...(message.html ? { html: message.html } : {}),
        });
      },
    };
  }

  return {
    kind: "console",
    async send(message) {
      console.log("");
      console.log(
        `[email] to=${message.to}${message.replyTo ? ` reply-to=${message.replyTo}` : ""} subject=${message.subject}`,
      );
      console.log(message.text);
      console.log("");
    },
  };
}

export function htmlFor(message: MailMessage): MailMessage {
  if (message.html) return message;
  return {
    ...message,
    html: `<div style="font-family:system-ui,sans-serif;line-height:1.6;color:#111"><p>${escapeHtml(
      message.text,
    ).replace(/\n/g, "<br>")}</p></div>`,
  };
}
