import "server-only";
import nodemailer, { type Transporter } from "nodemailer";
import { Resend } from "resend";
import { getEnv, type ServerEnv } from "@/lib/env";
import { isUndeliverableAddress } from "@/lib/email/deliverability";
import type { EmailContent } from "@/lib/email/templates";

export type SendEmailResult =
  | { status: "SENT"; providerId: string | null }
  | { status: "SKIPPED"; reason: string }
  | { status: "FAILED"; error: string };

let resendClient: Resend | undefined;
let smtpTransport: Transporter | undefined;

function resend(apiKey: string): Resend {
  resendClient ??= new Resend(apiKey);
  return resendClient;
}

/**
 * One SMTP connection setup per server instance. Port 465 uses TLS from the start (Gmail's
 * recommended setting); other ports upgrade with STARTTLS. Short timeouts keep a serverless
 * function from hanging on an unreachable mail server — the daily job retries failures.
 */
function smtp(env: ServerEnv): Transporter {
  smtpTransport ??= nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    requireTLS: env.SMTP_PORT !== 465,
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });
  return smtpTransport;
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Sends one email through the configured provider. Never throws: callers record the
 * outcome (e.g. on a Notification row) and the daily cron retries failures.
 */
export async function sendEmail(to: string, content: EmailContent): Promise<SendEmailResult> {
  const env = getEnv();

  // Development: nothing leaves the machine, so print everything (including links).
  if (env.EMAIL_PROVIDER === "console") {
    console.info(
      `\n[email] ── to: ${to}\n[email] subject: ${content.subject}\n${content.text}\n[email] ──\n`,
    );
    return { status: "SENT", providerId: null };
  }

  if (isUndeliverableAddress(to)) {
    console.info(`[email] skipped (reserved domain) → ${to}: ${content.subject}`);
    return { status: "SKIPPED", reason: "reserved-domain" };
  }

  if (env.EMAIL_PROVIDER === "smtp") {
    try {
      const info = await smtp(env).sendMail({
        from: env.emailFrom,
        to,
        subject: content.subject,
        html: content.html,
        text: content.text,
      });
      return { status: "SENT", providerId: info.messageId ?? null };
    } catch (error) {
      console.error("[email] SMTP send failed:", errorText(error));
      return { status: "FAILED", error: errorText(error) };
    }
  }

  try {
    const { data, error } = await resend(env.RESEND_API_KEY ?? "").emails.send({
      from: env.emailFrom,
      to,
      subject: content.subject,
      html: content.html,
      text: content.text,
    });
    if (error) return { status: "FAILED", error: error.message };
    return { status: "SENT", providerId: data?.id ?? null };
  } catch (error) {
    return { status: "FAILED", error: errorText(error) };
  }
}
