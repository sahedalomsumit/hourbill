"use client";

import type { InvoicePdfInput } from "@/lib/pdf/invoice-pdf";

/** Generates the invoice PDF entirely in the browser (works offline). */
export async function generateInvoicePdfBlob(input: InvoicePdfInput): Promise<Blob> {
  const [{ buildInvoicePdf, buildFallbackPdf }, { loadPdfFontsClient }] = await Promise.all([
    import("@/lib/pdf/invoice-pdf"),
    import("@/lib/pdf/fonts-client"),
  ]);

  try {
    const fonts = await loadPdfFontsClient();
    const bytes = await buildInvoicePdf(input, fonts);
    return new Blob([new Uint8Array(bytes)], { type: "application/pdf" });
  } catch (error) {
    console.warn("[pdf] client generation fallback", error);
    const bytes = await buildFallbackPdf(input);
    return new Blob([new Uint8Array(bytes)], { type: "application/pdf" });
  }
}

/** Base64 payload for sending the PDF to the email function. */
export async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function downloadBlob(blob: Blob, filename: string) {  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function printBlob(blob: Blob) {
  const url = URL.createObjectURL(blob);
  const frame = document.createElement("iframe");
  frame.style.position = "fixed";
  frame.style.right = "0";
  frame.style.bottom = "0";
  frame.style.width = "1px";
  frame.style.height = "1px";
  frame.style.border = "0";
  frame.src = url;
  frame.onload = () => {
    const win = frame.contentWindow;
    if (!win) return;
    win.focus();
    win.print();
    setTimeout(() => {
      frame.remove();
      URL.revokeObjectURL(url);
    }, 60_000);
  };
  document.body.appendChild(frame);
}

export function printElement(elementId: string) {
  const element = document.getElementById(elementId);
  if (!element) return;
  const win = window.open("", "_blank", "width=900,height=1200");
  if (!win) {
    window.print();
    return;
  }
  const styles = Array.from(document.querySelectorAll('style, link[rel="stylesheet"]'))
    .map((node) => node.outerHTML)
    .join("");
  win.document.write(`<!doctype html><html><head><title>Invoice</title>${styles}
    <style>body{background:#fff;padding:24px} .no-print{display:none!important}</style>
    </head><body>${element.outerHTML}</body></html>`);
  win.document.close();
  win.focus();
  setTimeout(() => {
    win.print();
    win.close();
  }, 400);
}
