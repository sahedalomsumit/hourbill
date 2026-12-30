#!/usr/bin/env node
/**
 * Minimal static file server for the exported build.
 *
 *   node scripts/serve-static.mjs [port] [dir]
 *
 * Used by the Playwright suite and handy for a quick local check of `out/`.
 * Mirrors the behaviour of GitHub Pages closely enough: directory indexes,
 * trailing-slash redirects and a 404 page.
 */
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";

const port = Number(process.argv[2] ?? 3200);
const root = path.resolve(process.argv[3] ?? "out");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".ico": "image/x-icon",
  ".ttf": "font/ttf",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".pdf": "application/pdf",
};

function resolveFile(pathname) {
  const safe = path.normalize(decodeURIComponent(pathname)).replace(/^(\.\.[/\\])+/, "");
  const full = path.join(root, safe);
  if (!full.startsWith(root)) return { type: "denied" };
  if (existsSync(full) && statSync(full).isFile()) return { type: "file", file: full };
  if (existsSync(full) && statSync(full).isDirectory()) {
    const index = path.join(full, "index.html");
    if (existsSync(index)) return { type: "file", file: index };
    return { type: "missing" };
  }
  return { type: "missing" };
}

createServer((req, res) => {
  const url = new URL(req.url ?? "/", `http://localhost:${port}`);
  const pathname = url.pathname;

  if (!pathname.endsWith("/") && existsSync(path.join(root, pathname, "index.html"))) {
    res.writeHead(301, { Location: `${pathname}/${url.search}` });
    res.end();
    return;
  }

  const resolved = resolveFile(pathname);
  if (resolved.type === "file") {
    const ext = path.extname(resolved.file).toLowerCase();
    res.writeHead(200, {
      "Content-Type": MIME[ext] ?? "application/octet-stream",
      "Cache-Control": ext === ".html" ? "no-store" : "public, max-age=60",
    });
    createReadStream(resolved.file).pipe(res);
    return;
  }

  const notFound = path.join(root, "404.html");
  if (existsSync(notFound)) {
    res.writeHead(404, { "Content-Type": MIME[".html"] });
    createReadStream(notFound).pipe(res);
    return;
  }

  res.writeHead(resolved.type === "denied" ? 403 : 404, { "Content-Type": "text/plain" });
  res.end("Not found");
}).listen(port, () => {
  console.log(`Serving ${root} at http://127.0.0.1:${port}`);
});
