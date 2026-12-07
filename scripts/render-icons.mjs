// Renders the Kompas app icons from assets/icon/kompas.svg (source: obsidian_glass/craft-anything/icons/app).
// Run: node scripts/render-icons.mjs
import sharp from 'sharp';
import { readFileSync } from 'node:fs';

const svg = readFileSync('assets/icon/kompas.svg', 'utf8');
const square = Buffer.from(svg.replace('rx="230"', 'rx="0"')); // iOS masks the corners itself
const mark = Buffer.from(svg.replace(/<rect width="1024"[^>]*\/>/, '')); // compass only, transparent

const out = [
  [square, 'assets/images/icon.png', 1024, { flatten: true }],
  [mark, 'assets/images/splash-icon.png', 1024],
  [Buffer.from(svg), 'assets/images/favicon.png', 48],
  [Buffer.from(svg), 'public/icon-192.png', 192],
  [Buffer.from(svg), 'public/icon-512.png', 512],
  [square, 'public/apple-touch-icon.png', 180, { flatten: true }],
];
for (const [buf, file, size, opt = {}] of out) {
  let img = sharp(buf, { density: 300 }).resize(size, size);
  if (opt.flatten) img = img.flatten({ background: '#f5f3ef' });
  await img.png().toFile(file);
  console.log(file, size);
}
// Android adaptive icon: compass in the 66% safe zone over a porcelain background.
const fg = await sharp(mark, { density: 300 }).resize(340, 340).png().toBuffer();
await sharp({ create: { width: 512, height: 512, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
  .composite([{ input: fg, gravity: 'center' }]).png().toFile('assets/images/android-icon-foreground.png');
await sharp({ create: { width: 512, height: 512, channels: 3, background: '#f5f3ef' } })
  .png().toFile('assets/images/android-icon-background.png');
console.log('android adaptive done');
