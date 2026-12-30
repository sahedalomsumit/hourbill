/**
 * Friendly post-install check. Never fails the install: it only informs.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const envFiles = [".env.local", ".env"].map((file) => join(root, file));
const required = ["NEXT_PUBLIC_APPWRITE_ENDPOINT", "NEXT_PUBLIC_APPWRITE_PROJECT_ID"];

const content = envFiles
  .filter((file) => existsSync(file))
  .map((file) => readFileSync(file, "utf8"))
  .join("\n");

const missing = required.filter((key) => !new RegExp(`^${key}=.+`, "m").test(content));

if (missing.length > 0) {
  console.log("");
  console.log("\x1b[36mInvoices Master — setup notice\x1b[0m");
  console.log("  No Appwrite configuration detected.");
  console.log("  The app starts in LOCAL MODE (data stays in this browser only).");
  console.log("  Copy .env.example to .env.local and fill the Appwrite values to enable");
  console.log("  secure login and multi-device sync.");
  console.log("");
}
