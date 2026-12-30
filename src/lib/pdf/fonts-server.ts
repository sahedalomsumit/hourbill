import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { PdfFonts } from "./invoice-pdf";

let cached: PdfFonts | null = null;

/** Loads the bundled Montserrat TTFs for server-side PDF generation. */
export async function loadPdfFontsServer(): Promise<PdfFonts> {
  if (cached) return cached;
  const dir = path.join(process.cwd(), "public", "fonts");
  const [regular, semibold, bold] = await Promise.all([
    readFile(path.join(dir, "Montserrat-Regular.ttf")),
    readFile(path.join(dir, "Montserrat-SemiBold.ttf")),
    readFile(path.join(dir, "Montserrat-Bold.ttf")),
  ]);
  cached = {
    regular: new Uint8Array(regular),
    semibold: new Uint8Array(semibold),
    bold: new Uint8Array(bold),
  };
  return cached;
}
