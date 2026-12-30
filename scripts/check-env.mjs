/**
 * Friendly post-install check. Never fails the install: it only informs.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const envPath = join(root, ".env.local");
const required = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
];

const missing = [];
if (existsSync(envPath)) {
  const content = readFileSync(envPath, "utf8");
  for (const key of required) {
    if (!new RegExp(`^${key}=.+`, "m").test(content)) missing.push(key);
  }
} else {
  missing.push(...required);
}

if (missing.length > 0) {
  console.log("");
  console.log("\x1b[36mInvoices Master — setup notice\x1b[0m");
  console.log("  No Supabase configuration detected.");
  console.log("  The app starts in LOCAL MODE (data stays in this browser only).");
  console.log("  Copy .env.example to .env.local and fill the Supabase keys to enable");
  console.log("  secure login and multi-device sync.");
  console.log("");
}
