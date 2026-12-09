import { APP_NAME } from "@/lib/config";

export type EmailContent = { subject: string; html: string; text: string };

const HTML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

/** Every user-supplied value goes through this before it is placed in HTML. */
export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => HTML_ESCAPES[ch] ?? ch);
}

/**
 * The logo is loaded from the site the email links to (emails cannot use relative URLs), so it
 * also works in development. Without an absolute http(s) link the header shows the name only.
 */
function logoUrlFor(link: string): string | null {
  try {
    const { origin, protocol } = new URL(link);
    return protocol === "https:" || protocol === "http:" ? `${origin}/logo.png` : null;
  } catch {
    return null;
  }
}

function header(link: string): string {
  const logo = logoUrlFor(link);
  // Decorative image (alt=""): the name next to it is the text, and stays when images are blocked.
  const img = logo
    ? `<img src="${escapeHtml(logo)}" alt="" width="34" height="30" style="display:inline-block;vertical-align:middle;margin-right:8px;border:0">`
    : "";
  return `<p style="margin:0 0 20px;font-size:18px;font-weight:700;color:#0b2a6f;line-height:30px">${img}<span style="vertical-align:middle">${escapeHtml(APP_NAME)}</span></p>`;
}

function layout(title: string, bodyHtml: string, link: string): string {
  return `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:24px;background:#f5f5f7;font-family:Segoe UI,Helvetica,Arial,sans-serif;color:#1d1d1f">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:12px;padding:32px">
      <tr><td>
        ${header(link)}
        <h1 style="margin:0 0 16px;font-size:20px">${escapeHtml(title)}</h1>
        ${bodyHtml}
      </td></tr>
    </table>
  </body>
</html>`;
}

function button(url: string, label: string): string {
  return `<p style="margin:24px 0"><a href="${escapeHtml(url)}" style="display:inline-block;background:#1d4ed8;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600">${escapeHtml(label)}</a></p>
<p style="font-size:13px;color:#555">If the button does not work, paste this link into your browser:<br><span style="word-break:break-all">${escapeHtml(url)}</span></p>`;
}

export function verificationEmail(input: { name: string; url: string }): EmailContent {
  const subject = `Confirm your email for ${APP_NAME}`;
  const html = layout(
    "Confirm your email address",
    `<p>Hi ${escapeHtml(input.name)},</p>
<p>Please confirm your email address to activate your ${escapeHtml(APP_NAME)} account. This link expires in 24 hours.</p>
${button(input.url, "Confirm email")}
<p style="font-size:13px;color:#555">If you did not create an account, you can ignore this email.</p>`,
    input.url,
  );
  const text = `Hi ${input.name},\n\nConfirm your email address to activate your ${APP_NAME} account (link valid for 24 hours):\n${input.url}\n\nIf you did not create an account, ignore this email.`;
  return { subject, html, text };
}

export function passwordResetEmail(input: { name: string; url: string }): EmailContent {
  const subject = `Reset your ${APP_NAME} password`;
  const html = layout(
    "Reset your password",
    `<p>Hi ${escapeHtml(input.name)},</p>
<p>We received a request to reset your password. This link expires in 1 hour and can be used once.</p>
${button(input.url, "Choose a new password")}
<p style="font-size:13px;color:#555">If you did not ask for this, ignore this email — your password stays the same.</p>`,
    input.url,
  );
  const text = `Hi ${input.name},\n\nReset your ${APP_NAME} password (link valid for 1 hour, single use):\n${input.url}\n\nIf you did not ask for this, ignore this email.`;
  return { subject, html, text };
}

export function accountExistsEmail(input: {
  name: string;
  loginUrl: string;
  resetUrl: string;
}): EmailContent {
  const subject = `Someone tried to register with your email on ${APP_NAME}`;
  const html = layout(
    "You already have an account",
    `<p>Hi ${escapeHtml(input.name)},</p>
<p>Someone (hopefully you) tried to create a new ${escapeHtml(APP_NAME)} account with this email address, but an account already exists.</p>
${button(input.loginUrl, "Sign in")}
<p>Forgot your password? <a href="${escapeHtml(input.resetUrl)}">Reset it here</a>.</p>`,
    input.loginUrl,
  );
  const text = `Hi ${input.name},\n\nSomeone tried to register a new ${APP_NAME} account with this email, but you already have one.\nSign in: ${input.loginUrl}\nReset password: ${input.resetUrl}`;
  return { subject, html, text };
}

/** Generic notification email (exam assigned, exam starting soon, results available). */
export function notificationEmail(input: {
  name: string;
  title: string;
  body: string;
  url: string;
  cta: string;
}): EmailContent {
  const paragraphs = input.body
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map((line) => `<p style="margin:0 0 8px">${escapeHtml(line)}</p>`)
    .join("\n");
  const html = layout(
    input.title,
    `<p>Hi ${escapeHtml(input.name)},</p>
${paragraphs}
${button(input.url, input.cta)}
<p style="font-size:13px;color:#555">You get this email because you have an account on ${escapeHtml(APP_NAME)}.</p>`,
    input.url,
  );
  const text = `Hi ${input.name},\n\n${input.body}\n\n${input.cta}: ${input.url}`;
  return { subject: input.title, html, text };
}

/** An admin created an account; the link lets the person choose their password. */
export function inviteEmail(input: {
  name: string;
  role: string;
  invitedBy: string;
  url: string;
  days: number;
}): EmailContent {
  const subject = `You have been invited to ${APP_NAME}`;
  const html = layout(
    `Welcome to ${APP_NAME}`,
    `<p>Hi ${escapeHtml(input.name)},</p>
<p>${escapeHtml(input.invitedBy)} created a ${escapeHtml(input.role.toLowerCase())} account for you on ${escapeHtml(APP_NAME)}. Choose a password to start. This link expires in ${input.days} days and can be used once.</p>
${button(input.url, "Choose a password")}`,
    input.url,
  );
  const text = `Hi ${input.name},\n\n${input.invitedBy} created a ${input.role} account for you on ${APP_NAME}. Choose a password to start (link valid for ${input.days} days, single use):\n${input.url}`;
  return { subject, html, text };
}
