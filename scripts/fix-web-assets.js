// gh-pages never publishes folders named node_modules, so assets Expo exports under
// dist/assets/node_modules (e.g. the tab icon font) would 404. Move them to dist/assets/vendor
// and rewrite the references in the exported JS. Runs before workbox generates sw.js.
const fs = require('fs');
const path = require('path');
const { withPolicy } = require('./csp');

const dist = path.join(__dirname, '..', 'dist');
const from = path.join(dist, 'assets', 'node_modules');
const to = path.join(dist, 'assets', 'vendor');

if (fs.existsSync(from)) {
  fs.rmSync(to, { recursive: true, force: true });
  // Copied, not renamed: Windows refuses to rename a folder that a running dev server watches.
  fs.cpSync(from, to, { recursive: true });
  fs.rmSync(from, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}

function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.(js|html|json)$/.test(e.name)) {
      const s = fs.readFileSync(p, 'utf8');
      if (s.includes('/assets/node_modules/')) {
        fs.writeFileSync(p, s.split('/assets/node_modules/').join('/assets/vendor/'));
      }
    }
  }
}
walk(dist);

// Browsers keep favicons in their own cache that a page refresh does not clear. Tag each icon
// reference with a hash of the file, so a new icon gets a new URL and is fetched again.
const crypto = require('crypto');
const icons = ['favicon.ico', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png'];
const tag = {};
for (const f of icons) {
  const p = path.join(dist, f);
  if (fs.existsSync(p)) tag[f] = crypto.createHash('sha1').update(fs.readFileSync(p)).digest('hex').slice(0, 8);
}
for (const f of ['index.html', '404.html', 'manifest.json']) {
  const p = path.join(dist, f);
  if (!fs.existsSync(p)) continue;
  let s = fs.readFileSync(p, 'utf8');
  for (const [icon, h] of Object.entries(tag)) {
    s = s.split(`/kompas/${icon}"`).join(`/kompas/${icon}?v=${h}"`);
  }
  fs.writeFileSync(p, f.endsWith('.html') ? withPolicy(s) : s);
}

// Deploys only add files (gh-pages --add): empty ones take the place of the maps published before.
for (const f of ['sw.js.map', 'workbox-d8ed3718.js.map']) fs.writeFileSync(path.join(dist, f), '{"version":3,"sources":[],"mappings":""}');
