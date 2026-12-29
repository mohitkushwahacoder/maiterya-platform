/* Generates the PWA icons (public/icon-192.png, public/icon-512.png) from an
   inline SVG: brand earth-green field, white serif M, maskable-safe centre.
   Run from the repo root:  node scripts/gen-icons.js
   (R5 PWA offline evaluation — docs/17.) */

const sharp = require("../apps/web/node_modules/sharp");

const GREEN = "#2c6b49"; // earth oklch(0.45 0.11 150) ≈ sRGB
const TERRA = "#b4593a"; // terracotta accent (child-rights secondary)

function iconSvg(size) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="96" fill="${GREEN}"/>
  <!-- maskable-safe content: inside the inner ~78% safe zone -->
  <text x="256" y="332" text-anchor="middle"
        font-family="DejaVu Serif" font-weight="bold" font-size="300"
        fill="#fdfcf8">M</text>
  <!-- small terracotta leaf-dot accent -->
  <circle cx="256" cy="404" r="18" fill="${TERRA}"/>
</svg>`;
}

(async () => {
  for (const size of [192, 512]) {
    const png = sharp(Buffer.from(iconSvg(size))).png();
    await png.toFile(`apps/web/public/icon-${size}.png`);
    console.log(`wrote apps/web/public/icon-${size}.png`);
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
