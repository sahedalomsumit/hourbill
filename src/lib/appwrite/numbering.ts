import type { TablesDB } from "appwrite";
import { formatInvoiceNumber, DEFAULT_NUMBER_FORMAT } from "@/lib/invoices/numbering";
import { nowISO } from "@/lib/utils/dates";
import { ownerPermissions } from "./rows";

/**
 * Invoice numbers are allocated against a per-year/per-prefix counter row.
 *
 * The counter is incremented atomically by Appwrite (`incrementRowColumn`), so
 * two devices can never be handed the same sequence number by the server. When
 * the app is offline the local counter takes over and the two are reconciled on
 * the next sync.
 */
export function sequenceRowId(year: number, prefix: string): string {
  const safe = (prefix || "INV").replace(/[^a-zA-Z0-9._-]/g, "").slice(0, 20) || "INV";
  return `${year}-${safe}`.slice(0, 36);
}

export interface RemoteSequence {
  last_number: number;
  version: number;
}

export async function readRemoteSequence(
  tables: TablesDB,
  databaseId: string,
  year: number,
  prefix: string,
): Promise<RemoteSequence | null> {
  try {
    const row = await tables.getRow({
      databaseId,
      tableId: "invoice_sequences",
      rowId: sequenceRowId(year, prefix),
    });
    return {
      last_number: Number((row as unknown as { last_number?: number }).last_number ?? 0),
      version: Number((row as unknown as { version?: number }).version ?? 1),
    };
  } catch (error) {
    if ((error as { code?: number }).code === 404) return null;
    throw error;
  }
}

export interface AllocateArgs {
  prefix: string;
  year: number;
  format?: string | null;
  /** Highest number already used locally; the server jumps past it. */
  min?: number;
}

/**
 * Reserves the next invoice number on the server.
 *
 * Returns null when the counter cannot be reached (offline, no session or no
 * table), which tells the caller to fall back to the local sequence.
 */
export async function allocateRemoteNumber(
  tables: TablesDB,
  databaseId: string,
  userId: string,
  { prefix, year, format, min = 0 }: AllocateArgs,
): Promise<{ number: string; sequence: number } | null> {
  const rowId = sequenceRowId(year, prefix);
  const floor = Math.max(0, Math.floor(min) || 0);
  const permissions = ownerPermissions(userId);
  const pattern = format || DEFAULT_NUMBER_FORMAT;

  for (let attempt = 0; attempt < 4; attempt += 1) {
    const existing = await readRemoteSequence(tables, databaseId, year, prefix);

    if (!existing) {
      try {
        await tables.createRow({
          databaseId,
          tableId: "invoice_sequences",
          rowId,
          data: {
            user_id: userId,
            year,
            prefix: prefix.toUpperCase(),
            last_number: floor,
            created_at: nowISO(),
            updated_at: nowISO(),
            version: 1,
            deleted_at: null,
          },
          permissions,
        });
      } catch (error) {
        // Another device created the counter first — read it and continue.
        if ((error as { code?: number }).code !== 409) throw error;
        continue;
      }
    } else if (existing.last_number < floor) {
      // An offline backlog on this device is ahead of the server.
      await tables.updateRow({
        databaseId,
        tableId: "invoice_sequences",
        rowId,
        data: { last_number: floor, updated_at: nowISO() },
      });
    }

    const bumped = await tables.incrementRowColumn({
      databaseId,
      tableId: "invoice_sequences",
      rowId,
      column: "last_number",
      value: 1,
    });
    const sequence = Number((bumped as unknown as { last_number?: number }).last_number ?? 0);
    if (sequence > 0) {
      return {
        sequence,
        number: formatInvoiceNumber(prefix, year, sequence, pattern),
      };
    }
  }

  return null;
}
