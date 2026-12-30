"use client";

import { Account, Client, Functions, Storage, TablesDB } from "appwrite";
import {
  APPWRITE_BUCKET_ID,
  APPWRITE_CONFIGURED,
  APPWRITE_DATABASE_ID,
  APPWRITE_EMAIL_FUNCTION_ID,
  APPWRITE_ENDPOINT,
  APPWRITE_PROJECT_ID,
} from "@/lib/constants";

export interface AppwriteBundle {
  client: Client;
  account: Account;
  tables: TablesDB;
  storage: Storage;
  functions: Functions;
  databaseId: string;
  bucketId: string;
  emailFunctionId: string;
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
      functions: new Functions(client),
      databaseId: APPWRITE_DATABASE_ID,
      bucketId: APPWRITE_BUCKET_ID,
      emailFunctionId: APPWRITE_EMAIL_FUNCTION_ID,
    };
  }
  return bundle;
}
