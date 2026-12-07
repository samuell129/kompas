// Renders the wallpaper SVGs in assets/walls/src to WebP once, so the app never draws SVG filters at runtime
// (iOS image views don't render them reliably). Run: node scripts/render-walls.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'walls');
const SIZES = { phone: [1290, 2796], pc: [2560, 1600] };

for (const file of fs.readdirSync(path.join(root, 'src')).filter((f) => f.endsWith('.svg'))) {
  const name = path.basename(file, '.svg');
  const svg = fs.readFileSync(path.join(root, 'src', file));
  for (const [kind, [w, h]] of Object.entries(SIZES)) {
    // Render big enough to cover, then crop to the target size (the SVGs use "slice").
    const scale = Math.max(w / 1600, h / 1000);
    const out = path.join(root, `${name}-${kind}.webp`);
    await sharp(svg, { density: 72 * scale })
      .resize(w, h, { fit: 'cover' })
      .webp({ quality: 80 })
      .toFile(out);
    console.log(out, Math.round(fs.statSync(out).size / 1024) + ' KB');
  }
}
