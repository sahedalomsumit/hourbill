/**
 * send-invoice — Appwrite Function
 *
 * Sends an invoice email through Resend and records it in `email_logs`.
 * The browser calls it with the user's session, so the caller arrives as the
 * `x-appwrite-user-id` header Appwrite injects. The Resend key never leaves
 * this function.
 *
 * Environment (Functions → send-invoice → Settings):
 *   RESEND_API_KEY        required
 *   RESEND_FROM_EMAIL     required (falls back to RESEND_FROM)
 *   APPWRITE_API_KEY      required to write the email log
 *   APPWRITE_DATABASE_ID  optional, defaults to "invoicesmaster"
 */
const RESEND_ENDPOINT = "https://api.resend.com/emails";

module.exports = async ({ req, res, log, error }) => {
  const userId = req.headers["x-appwrite-user-id"];
  if (!userId) {
    return res.json({ ok: false, error: "Sign in to send invoices." }, 401);
  }

  let payload;
  try {
    payload = JSON.parse(req.bodyText || "{}");
  } catch {
    return res.json({ ok: false, error: "Invalid request body." }, 400);
  }

  const { invoiceId, to, subject, body, attachmentName, attachmentBase64 } = payload;
  if (!to || !subject || !body || !attachmentBase64) {
    return res.json({ ok: false, error: "Missing email details." }, 400);
  }

  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL || process.env.RESEND_FROM;
  if (!apiKey || !from) {
    return res.json(
      {
        ok: false,
        error:
          "Email is not configured yet. Add RESEND_API_KEY and RESEND_FROM_EMAIL to the send-invoice function.",
      },
      503,
    );
  }

  const writeLog = async ({ status, providerId, errorText }) => {
    const key = process.env.APPWRITE_API_KEY;
    const endpoint = process.env.APPWRITE_FUNCTION_API_ENDPOINT;
    const projectId = process.env.APPWRITE_FUNCTION_PROJECT_ID;
    if (!key || !endpoint || !projectId) return null;

    const databaseId = process.env.APPWRITE_DATABASE_ID || "invoicesmaster";
    const now = new Date().toISOString();
    const rowId = globalThis.crypto.randomUUID();
    const owner = ["read", "update", "delete"].map((action) => `${action}("user:${userId}")`);

    try {
      const response = await fetch(`${endpoint}/tablesdb/${databaseId}/tables/email_logs/rows`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Appwrite-Project": projectId,
          "X-Appwrite-Key": key,
        },
        body: JSON.stringify({
          rowId,
          data: {
            user_id: userId,
            invoice_id: invoiceId ?? "",
            to_email: to,
            subject,
            body,
            status,
            provider_id: providerId,
            error: errorText,
            delivered_at: null,
            created_at: now,
            updated_at: now,
            version: 1,
            deleted_at: null,
          },
          permissions: owner,
        }),
      });
      if (!response.ok) {
        log(`could not write email log: ${response.status}`);
        return null;
      }
      return rowId;
    } catch (cause) {
      log(`could not write email log: ${cause && cause.message}`);
      return null;
    }
  };

  let providerId = null;
  try {
    const response = await fetch(RESEND_ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject,
        text: body,
        html: payload.html,
        attachments: [{ filename: attachmentName || "invoice.pdf", content: attachmentBase64 }],
      }),
    });

    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      const message = result.message || `Resend rejected the message (${response.status}).`;
      error(message);
      await writeLog({ status: "failed", providerId: null, errorText: message });
      return res.json({ ok: false, error: message }, 502);
    }
    providerId = result.id || null;
  } catch (cause) {
    const message = cause && cause.message ? cause.message : "Could not reach Resend.";
    error(message);
    await writeLog({ status: "failed", providerId: null, errorText: message });
    return res.json({ ok: false, error: message }, 502);
  }

  const logId = await writeLog({ status: "sent", providerId, errorText: null });
  log(`sent invoice ${invoiceId} to ${to}`);

  return res.json({ ok: true, providerId, logId });
};
