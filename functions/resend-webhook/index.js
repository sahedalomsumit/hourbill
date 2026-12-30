/**
 * resend-webhook — Appwrite Function
 *
 * Receives Resend delivery events, verifies the Svix signature and updates the
 * matching `email_logs` row.
 *
 * Point the Resend webhook at:
 *   https://<your-appwrite-endpoint>/v1/functions/resend-webhook/executions
 *
 * Environment (Functions → resend-webhook → Settings):
 *   RESEND_WEBHOOK_SECRET  required (whsec_…)
 *   APPWRITE_API_KEY       required to update the log
 *   APPWRITE_DATABASE_ID   optional, defaults to "invoicesmaster"
 */
const crypto = require("node:crypto");

const STATUS_BY_EVENT = {
  "email.sent": "sent",
  "email.delivered": "delivered",
  "email.delivery_delayed": "sent",
  "email.bounced": "bounced",
  "email.complained": "bounced",
  "email.failed": "failed",
};

function verifySignature(rawBody, headers) {
  const secret = process.env.RESEND_WEBHOOK_SECRET;
  if (!secret) return false;

  const id = headers["svix-id"];
  const timestamp = headers["svix-timestamp"];
  const signatureHeader = headers["svix-signature"];
  if (!id || !timestamp || !signatureHeader) return false;

  const secretBytes = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  const expected = crypto
    .createHmac("sha256", secretBytes)
    .update(`${id}.${timestamp}.${rawBody}`)
    .digest("base64");

  return signatureHeader
    .split(" ")
    .map((part) => part.split(",")[1])
    .filter(Boolean)
    .some((candidate) => {
      const a = Buffer.from(candidate);
      const b = Buffer.from(expected);
      return a.length === b.length && crypto.timingSafeEqual(a, b);
    });
}

module.exports = async ({ req, res, log, error }) => {
  const rawBody = req.bodyText || "";

  if (!verifySignature(rawBody, req.headers)) {
    return res.json({ error: "Invalid signature" }, 401);
  }

  let event;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return res.json({ error: "Invalid payload" }, 400);
  }

  const status = event.type ? STATUS_BY_EVENT[event.type] : undefined;
  const providerId = event.data && event.data.email_id;
  if (!status || !providerId) {
    return res.json({ received: true, ignored: true });
  }

  const key = process.env.APPWRITE_API_KEY;
  const endpoint = process.env.APPWRITE_FUNCTION_API_ENDPOINT;
  const projectId = process.env.APPWRITE_FUNCTION_PROJECT_ID;
  const databaseId = process.env.APPWRITE_DATABASE_ID || "invoicesmaster";
  if (!key || !endpoint || !projectId) {
    error("APPWRITE_API_KEY is not configured");
    return res.json({ error: "Server not configured" }, 503);
  }

  const base = `${endpoint}/tablesdb/${databaseId}/tables/email_logs/rows`;
  const authHeaders = {
    "Content-Type": "application/json",
    "X-Appwrite-Project": projectId,
    "X-Appwrite-Key": key,
  };

  const search = new URLSearchParams();
  search.set("queries[0]", JSON.stringify({ method: "equal", attribute: "provider_id", values: [providerId] }));
  search.set("queries[1]", JSON.stringify({ method: "limit", values: [5] }));

  let rows = [];
  try {
    const response = await fetch(`${base}?${search.toString()}`, { headers: authHeaders });
    if (!response.ok) {
      error(`lookup failed: ${response.status}`);
      return res.json({ error: "Could not read the log" }, 500);
    }
    const body = await response.json();
    rows = body.rows || [];
  } catch (cause) {
    error(`lookup failed: ${cause && cause.message}`);
    return res.json({ error: "Could not read the log" }, 500);
  }

  if (rows.length === 0) {
    return res.json({ received: true, ignored: true });
  }

  const now = new Date().toISOString();
  for (const row of rows) {
    const data = { status, updated_at: now };
    if (status === "delivered") data.delivered_at = now;
    await fetch(`${base}/${row.$id}`, {
      method: "PATCH",
      headers: authHeaders,
      body: JSON.stringify({ data }),
    }).catch((cause) => error(`update failed: ${cause && cause.message}`));
  }

  log(`updated ${rows.length} log(s) to ${status}`);
  return res.json({ received: true });
};
