#!/usr/bin/env node
/**
 * Deploys (and updates) the two Appwrite Functions the app relies on.
 *
 *   npm run appwrite:functions
 *
 *   send-invoice     executes as the signed-in user, calls Resend
 *   resend-webhook   public HTTPS endpoint for Resend delivery events
 *
 * Secrets are read from .env.local and stored as Appwrite function variables;
 * they never enter the static bundle.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Client, Functions, ID, Runtime } from "node-appwrite";
import { InputFile } from "node-appwrite/file";

function loadEnv(file) {
  const out = {};
  let text = "";
  try {
    text = readFileSync(file, "utf8");
  } catch {
    return out;
  }
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!match) continue;
    out[match[1]] = match[2].replace(/^["']|["']$/g, "");
  }
  return out;
}

const env = { ...loadEnv(".env.local"), ...process.env };
const ENDPOINT = env.NEXT_PUBLIC_APPWRITE_ENDPOINT;
const PROJECT = env.NEXT_PUBLIC_APPWRITE_PROJECT_ID;
const KEY = env.APPWRITE_API_KEY;
const DATABASE_ID = env.NEXT_PUBLIC_APPWRITE_DATABASE_ID || "invoicesmaster";

if (!ENDPOINT || !PROJECT || !KEY) {
  console.error("Missing Appwrite credentials in .env.local (endpoint, project id, API key).");
  process.exit(1);
}

const client = new Client().setEndpoint(ENDPOINT).setProject(PROJECT).setKey(KEY);
const functions = new Functions(client);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function packageFunction(dir) {
  const tmp = mkdtempSync(path.join(tmpdir(), "im-fn-"));
  const archive = path.join(tmp, "code.tar.gz");
  execFileSync("tar", ["-czf", archive, "-C", dir, "."]);
  return { archive, cleanup: () => rmSync(tmp, { recursive: true, force: true }) };
}

async function waitForDeployment(functionId, deploymentId) {
  const deadline = Date.now() + 240_000;
  for (;;) {
    const deployment = await functions.getDeployment({ functionId, deploymentId });
    if (deployment.status === "ready") return deployment;
    if (deployment.status === "failed") {
      throw new Error(`Deployment ${deploymentId} failed. Check the Appwrite console build logs.`);
    }
    if (Date.now() > deadline) throw new Error("Timed out waiting for the deployment to build.");
    await sleep(2000);
  }
}

async function upsertVariable(functionId, key, value, secret = true) {
  if (!value) return;
  const { variables } = await functions.listVariables({ functionId, queries: [] });
  const existing = variables.find((variable) => variable.key === key);
  if (existing) {
    await functions.updateVariable({ functionId, variableId: existing.$id, key, value, secret });
    return;
  }
  await functions.createVariable({
    functionId,
    variableId: ID.unique(),
    key,
    value,
    secret,
  });
}

async function ensureFunction(spec) {
  try {
    const existing = await functions.get({ functionId: spec.functionId });
    await functions.update({
      functionId: spec.functionId,
      name: spec.name,
      runtime: spec.runtime,
      execute: spec.execute,
      entrypoint: "index.js",
      commands: "",
      enabled: true,
      logging: true,
      timeout: 30,
    });
    console.log(`• function "${spec.functionId}" exists (updated settings)`);
    return existing;
  } catch (error) {
    if (error?.code !== 404) throw error;
    const created = await functions.create({
      functionId: spec.functionId,
      name: spec.name,
      runtime: spec.runtime,
      execute: spec.execute,
      entrypoint: "index.js",
      enabled: true,
      logging: true,
      timeout: 30,
    });
    console.log(`✓ function "${spec.functionId}" created`);
    return created;
  }
}

const SPECS = [
  {
    functionId: "send-invoice",
    name: "Send invoice email",
    runtime: Runtime.Node22,
    // Only a signed-in user may trigger it.
    execute: ["users"],
    dir: "functions/send-invoice",
    variables: {
      APPWRITE_API_KEY: KEY,
      APPWRITE_DATABASE_ID: DATABASE_ID,
      RESEND_API_KEY: env.RESEND_API_KEY,
      RESEND_FROM_EMAIL: env.RESEND_FROM_EMAIL || env.RESEND_FROM,
    },
  },
  {
    functionId: "resend-webhook",
    name: "Resend webhook",
    runtime: Runtime.Node22,
    // Resend calls it anonymously; the Svix signature is the authentication.
    execute: ["any"],
    dir: "functions/resend-webhook",
    variables: {
      APPWRITE_API_KEY: KEY,
      APPWRITE_DATABASE_ID: DATABASE_ID,
      RESEND_WEBHOOK_SECRET: env.RESEND_WEBHOOK_SECRET,
    },
  },
];

async function main() {
  console.log(`→ endpoint ${ENDPOINT}`);
  console.log(`→ project  ${PROJECT}`);

  for (const spec of SPECS) {
    await ensureFunction(spec);

    for (const [key, value] of Object.entries(spec.variables)) {
      await upsertVariable(spec.functionId, key, value);
    }

    const { archive, cleanup } = await packageFunction(spec.dir);
    try {
      const deployment = await functions.createDeployment({
        functionId: spec.functionId,
        code: InputFile.fromPath(archive),
        activate: true,
        entrypoint: "index.js",
      });
      console.log(`  deployment ${deployment.$id} uploaded, building…`);
      await waitForDeployment(spec.functionId, deployment.$id);
      console.log(`  ✓ "${spec.functionId}" is live`);
    } finally {
      cleanup();
    }
  }

  const webhookUrl = `${ENDPOINT}/functions/resend-webhook/executions`;
  console.log("\nDone.");
  console.log(`Point the Resend webhook at: ${webhookUrl}`);
  if (!env.RESEND_API_KEY) {
    console.log(
      "Email is not configured yet: add RESEND_API_KEY and RESEND_FROM_EMAIL to .env.local, then re-run.",
    );
  }
}

main().catch((error) => {
  console.error("\nFunction deployment failed:", error?.message ?? error);
  if (error?.code) console.error(`  code: ${error.code} ${error.type ?? ""}`);
  process.exit(1);
});
