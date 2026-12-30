import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { PdfFonts } from "./invoice-pdf";

let cached: PdfFonts | null = null;

const FILES = {
  regular: "Montserrat-Regular.ttf",
  semibold: "Montserrat-SemiBold.ttf",
  bold: "Montserrat-Bold.ttf",
} as const;

/** Candidate locations: local dev, Netlify function bundle, standalone build. */
function fontDirs(): string[] {
  const cwd = process.cwd();
  return [
    path.join(cwd, "public", "fonts"),
    path.join(cwd, ".next", "standalone", "public", "fonts"),
    path.join(cwd, "..", "public", "fonts"),
    path.join(cwd, "..", "..", "public", "fonts"),
  ];
}

async function readFont(file: string): Promise<Uint8Array> {
  for (const dir of fontDirs()) {
    try {
      const buffer = await readFile(path.join(dir, file));
      return new Uint8Array(buffer);
    } catch {
      // try the next location
    }
  }

  // Last resort on serverless platforms: fetch from the public site.
  const base = process.env.NEXT_PUBLIC_APP_URL;
  if (base) {
    const response = await fetch(new URL(`/fonts/${file}`, base), { cache: "no-store" });
    if (response.ok) return new Uint8Array(await response.arrayBuffer());
  }

  throw new Error(`Unable to locate PDF font ${file}`);
}

/** Loads the bundled Montserrat TTFs for server-side PDF generation. */
export async function loadPdfFontsServer(): Promise<PdfFonts> {
  if (cached) return cached;
  const [regular, semibold, bold] = await Promise.all([
    readFont(FILES.regular),
    readFont(FILES.semibold),
    readFont(FILES.bold),
  ]);
  cached = { regular, semibold, bold };
  return cached;
}
