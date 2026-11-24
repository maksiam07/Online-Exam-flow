import "server-only";
import { Resend } from "resend";
import { getEnv } from "@/lib/env";
import { isUndeliverableAddress } from "@/lib/email/deliverability";
import type { EmailContent } from "@/lib/email/templates";

export type SendEmailResult =
  | { status: "SENT"; providerId: string | null }
  | { status: "SKIPPED"; reason: string }
  | { status: "FAILED"; error: string };

let resendClient: Resend | undefined;

function resend(apiKey: string): Resend {
  resendClient ??= new Resend(apiKey);
  return resendClient;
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

  try {
    const { data, error } = await resend(env.RESEND_API_KEY ?? "").emails.send({
      from: env.EMAIL_FROM,
      to,
      subject: content.subject,
      html: content.html,
      text: content.text,
    });
    if (error) return { status: "FAILED", error: error.message };
    return { status: "SENT", providerId: data?.id ?? null };
  } catch (error) {
    return { status: "FAILED", error: error instanceof Error ? error.message : String(error) };
  }
}
