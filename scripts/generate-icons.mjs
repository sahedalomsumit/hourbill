/**
 * Generates PWA icons from the brand SVG mark.
 * Run: node scripts/generate-icons.mjs
 */
import sharp from "sharp";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

const root = process.cwd();
const svg = await readFile(join(root, "public/icons/icon.svg"));

const sizes = [
  { file: "icon-192.png", size: 192 },
  { file: "icon-512.png", size: 512 },
  { file: "apple-touch-icon.png", size: 180 },
];

for (const { file, size } of sizes) {
  await sharp(svg).resize(size, size).png().toFile(join(root, "public/icons", file));
}

// Maskable icon: full-bleed background with the mark kept inside the safe zone.
const inner = 0.62;
const maskable = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <rect width="512" height="512" fill="#71C9CE"/>
  <g transform="translate(${512 * (1 - inner) / 2} ${512 * (1 - inner) / 2}) scale(${inner})">
    ${(await readFile(join(root, "public/icons/icon.svg"), "utf8"))
      .replace(/^[\s\S]*?<svg[^>]*>/, "")
      .replace(/<\/svg>[\s\S]*$/, "")}
  </g>
</svg>`;

await sharp(Buffer.from(maskable)).resize(512, 512).png().toFile(
  join(root, "public/icons/icon-maskable-512.png"),
);

console.log("Icons generated in public/icons");
