"use client";

import { ExecutionMethod } from "appwrite";
import { getAppwrite } from "./client";

export interface SendInvoiceInput {
  invoiceId: string;
  to: string;
  subject: string;
  body: string;
  attachmentName: string;
  /** Base64-encoded PDF. */
  attachmentBase64: string;
  /** Branded HTML body; the plain text is sent as the fallback. */
  html?: string;
}

export interface SendInvoiceResult {
  ok: boolean;
  providerId?: string;
  logId?: string;
  error?: string;
}

interface FunctionResponse {
  ok?: boolean;
  providerId?: string;
  logId?: string;
  error?: string;
}

/**
 * Sends an invoice email through the `send-invoice` Appwrite Function.
 *
 * The Resend API key never reaches the browser: the function holds it and is
 * executed with the signed-in user's session, which is how it knows who is
 * asking.
 */
export async function sendInvoiceEmail(input: SendInvoiceInput): Promise<SendInvoiceResult> {
  const sdk = getAppwrite();
  if (!sdk) return { ok: false, error: "Appwrite is not configured." };

  let execution;
  try {
    execution = await sdk.functions.createExecution({
      functionId: sdk.emailFunctionId,
      body: JSON.stringify(input),
      method: ExecutionMethod.POST,
      xpath: "/",
      headers: { "content-type": "application/json" },
    });
  } catch (error) {
    const message = (error as Error).message ?? "The email function could not be reached.";
    return {
      ok: false,
      error: /not found|not_found/i.test(message)
        ? "The send-invoice function is not deployed yet. Run `npm run appwrite:functions`."
        : message,
    };
  }

  let payload: FunctionResponse = {};
  try {
    payload = JSON.parse(execution.responseBody || "{}") as FunctionResponse;
  } catch {
    payload = {};
  }

  if (execution.responseStatusCode >= 200 && execution.responseStatusCode < 300 && payload.ok) {
    return { ok: true, providerId: payload.providerId, logId: payload.logId };
  }

  return {
    ok: false,
    error:
      payload.error ??
      `The email function returned ${execution.responseStatusCode || "no"} response.`,
  };
}
