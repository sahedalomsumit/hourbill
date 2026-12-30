"use client";

import type { PdfFonts } from "./invoice-pdf";

let cached: PdfFonts | null = null;

/** Loads Montserrat from /public/fonts (cached by the service worker). */
export async function loadPdfFontsClient(): Promise<PdfFonts> {
  if (cached) return cached;
  const fetchFont = async (file: string) => {
    const response = await fetch(`/fonts/${file}`, { cache: "force-cache" });
    if (!response.ok) throw new Error(`Unable to load font ${file}`);
    return response.arrayBuffer();
  };
  const [regular, semibold, bold] = await Promise.all([
    fetchFont("Montserrat-Regular.ttf"),
    fetchFont("Montserrat-SemiBold.ttf"),
    fetchFont("Montserrat-Bold.ttf"),
  ]);
  cached = { regular, semibold, bold };
  return cached;
}
