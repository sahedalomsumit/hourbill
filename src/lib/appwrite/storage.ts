"use client";

import { ID } from "appwrite";
import { filePermissions } from "./rows";
import { getAppwrite } from "./client";

export interface StoredPdf {
  /** `bucketId/fileId`, stored on the invoice as `pdf_path`. */
  path: string;
  fileId: string;
}

/**
 * Uploads a generated invoice PDF to the private bucket with the signed-in
 * user's own session, so the file is readable only by them.
 *
 * Runs entirely in the browser: the app is a static bundle with no server.
 */
export async function storeInvoicePdf(
  userId: string,
  invoiceNumber: string,
  bytes: Uint8Array,
): Promise<StoredPdf | null> {
  const sdk = getAppwrite();
  if (!sdk) return null;

  const fileName = `${(invoiceNumber || "invoice").replace(/[^\w.-]+/g, "-")}.pdf`;
  const file = await sdk.storage.createFile({
    bucketId: sdk.bucketId,
    fileId: ID.unique(),
    file: new File([new Uint8Array(bytes)], fileName, { type: "application/pdf" }),
    permissions: filePermissions(userId),
    onProgress: () => undefined,
  });

  return { path: `${sdk.bucketId}/${file.$id}`, fileId: file.$id };
}

/** Creates a short-lived download URL for a stored PDF. */
export async function getStoredPdfUrl(path: string | null): Promise<string | null> {
  const sdk = getAppwrite();
  if (!sdk || !path) return null;
  const [bucketId, fileId] = path.split("/");
  if (!bucketId || !fileId) return null;
  try {
    const url = sdk.storage.getFileView({ bucketId, fileId });
    return String(url);
  } catch {
    return null;
  }
}
