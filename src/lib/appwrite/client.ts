"use client";

import { Account, Client, Storage, TablesDB } from "appwrite";
import {
  APPWRITE_BUCKET_ID,
  APPWRITE_CONFIGURED,
  APPWRITE_DATABASE_ID,
  APPWRITE_ENDPOINT,
  APPWRITE_PROJECT_ID,
} from "@/lib/constants";

export interface AppwriteBundle {
  client: Client;
  account: Account;
  tables: TablesDB;
  storage: Storage;
  databaseId: string;
  bucketId: string;
}

let bundle: AppwriteBundle | null = null;

/**
 * Returns the browser SDK, or null when Appwrite is not configured.
 *
 * A null result is not an error: the app then runs as a local-only workspace
 * stored in this browser's IndexedDB.
 */
export function getAppwrite(): AppwriteBundle | null {
  if (!APPWRITE_CONFIGURED) return null;
  if (!bundle) {
    const client = new Client().setEndpoint(APPWRITE_ENDPOINT).setProject(APPWRITE_PROJECT_ID);
    bundle = {
      client,
      account: new Account(client),
      tables: new TablesDB(client),
      storage: new Storage(client),
      databaseId: APPWRITE_DATABASE_ID,
      bucketId: APPWRITE_BUCKET_ID,
    };
  }
  return bundle;
}

/** Number of milliseconds a JWT stays valid; Appwrite defaults to 15 minutes. */
const JWT_LIFETIME_MS = 14 * 60 * 1000;

let cachedJwt: { token: string; expiresAt: number } | null = null;

/**
 * Creates (or reuses) a short-lived JWT for calling our own API routes.
 *
 * Route handlers cannot read the SDK's session cookie reliably, so the
 * browser proves its identity with a signed token instead.
 */
export async function getAppwriteJwt(force = false): Promise<string | null> {
  const sdk = getAppwrite();
  if (!sdk) return null;
  if (!force && cachedJwt && cachedJwt.expiresAt > Date.now()) return cachedJwt.token;
  try {
    const { jwt } = await sdk.account.createJWT();
    cachedJwt = { token: jwt, expiresAt: Date.now() + JWT_LIFETIME_MS };
    return jwt;
  } catch {
    cachedJwt = null;
    return null;
  }
}

export function clearAppwriteJwt(): void {
  cachedJwt = null;
}

/** Signed fetch to our own API routes, with a fresh JWT. */
export async function appwriteFetch(
  input: string,
  init: RequestInit = {},
): Promise<Response> {
  const token = await getAppwriteJwt();
  const headers = new Headers(init.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const response = await fetch(input, { ...init, headers });
  if (response.status === 401 && token) {
    const retryToken = await getAppwriteJwt(true);
    if (retryToken && retryToken !== token) {
      const retryHeaders = new Headers(init.headers);
      retryHeaders.set("Authorization", `Bearer ${retryToken}`);
      return fetch(input, { ...init, headers: retryHeaders });
    }
  }
  return response;
}
