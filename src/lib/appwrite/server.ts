import "server-only";
import { Account, Client, Storage, TablesDB, Users } from "node-appwrite";
import {
  APPWRITE_BUCKET_ID,
  APPWRITE_CONFIGURED,
  APPWRITE_DATABASE_ID,
  APPWRITE_ENDPOINT,
  APPWRITE_PROJECT_ID,
} from "@/lib/constants";

const API_KEY = process.env.APPWRITE_API_KEY ?? "";

export function isAppwriteConfigured(): boolean {
  return APPWRITE_CONFIGURED;
}

/** Whether one-off owner setup is possible (needs the server API key). */
export function isAppwriteAdminConfigured(): boolean {
  return APPWRITE_CONFIGURED && Boolean(API_KEY);
}

function baseClient(): Client {
  return new Client().setEndpoint(APPWRITE_ENDPOINT).setProject(APPWRITE_PROJECT_ID);
}

/**
 * SERVER ONLY. Full-access client backed by the project API key. Used for
 * one-time owner setup and by the Resend webhook, which has no user session.
 */
export function createAdminClient(): Client | null {
  if (!isAppwriteAdminConfigured()) return null;
  return baseClient().setKey(API_KEY);
}

/**
 * Client bound to a user's JWT.
 *
 * Everything it reads or writes is still filtered by per-row permissions, so
 * this keeps Appwrite's access rules in force inside route handlers.
 */
export function createUserClient(jwt: string): Client {
  return baseClient().setJWT(jwt);
}

export interface AppwriteUser {
  id: string;
  email: string;
  name: string;
}

function bearerToken(request: Request): string | null {
  const header = request.headers.get("authorization") ?? "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

/** Resolves the signed-in user from the request's JWT, or null. */
export async function getRequestUser(request: Request): Promise<AppwriteUser | null> {
  const token = bearerToken(request);
  if (!token) return null;
  try {
    const account = new Account(createUserClient(token));
    const user = await account.get();
    return { id: user.$id, email: user.email, name: user.name };
  } catch {
    return null;
  }
}

/** TablesDB client scoped to the request's user. */
export async function getUserTables(
  request: Request,
): Promise<{ tables: TablesDB; storage: Storage; user: AppwriteUser } | null> {
  const user = await getRequestUser(request);
  if (!user) return null;
  const token = bearerToken(request);
  if (!token) return null;
  const client = createUserClient(token);
  return { tables: new TablesDB(client), storage: new Storage(client), user };
}

export function createAdminServices(): {
  tables: TablesDB;
  storage: Storage;
  users: Users;
} | null {
  const client = createAdminClient();
  if (!client) return null;
  return {
    tables: new TablesDB(client),
    storage: new Storage(client),
    users: new Users(client),
  };
}

export const DATABASE_ID = APPWRITE_DATABASE_ID;
export const BUCKET_ID = APPWRITE_BUCKET_ID;
