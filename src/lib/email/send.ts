import "server-only";
import { Resend } from "resend";

export interface SendEmailInput {
  to: string;
  subject: string;
  html: string;
  text: string;
  attachment?: { filename: string; content: Uint8Array };
}

export interface SendEmailResult {
  ok: boolean;
  providerId?: string;
  error?: string;
}

export function isEmailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.RESEND_FROM_EMAIL);
}

let resend: Resend | null = null;

function getResend(): Resend | null {
  if (!process.env.RESEND_API_KEY) return null;
  if (!resend) resend = new Resend(process.env.RESEND_API_KEY);
  return resend;
}

/**
 * Sends through Resend. The result is only "ok" when Resend accepts the
 * message — a 200 from Resend means queued, not delivered.
 */
export async function sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  const from = process.env.RESEND_FROM_EMAIL;
  const client = getResend();
  if (!client || !from) {
    return {
      ok: false,
      error:
        "Email is not configured. Add RESEND_API_KEY and RESEND_FROM_EMAIL to the environment.",
    };
  }

  try {
    const { data, error } = await client.emails.send({
      from,
      to: [input.to],
      subject: input.subject,
      html: input.html,
      text: input.text,
      attachments: input.attachment
        ? [
            {
              filename: input.attachment.filename,
              content: Buffer.from(input.attachment.content).toString("base64"),
            },
          ]
        : undefined,
    });

    if (error) {
      return { ok: false, error: error.message };
    }
    return { ok: true, providerId: data?.id };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Unknown email error",
    };
  }
}
