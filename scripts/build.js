/* Assembles the static site into dist/ for deployment (no bundling needed).
   Usage: npm run build */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const ENTRIES = ['index.html', 'css', 'js', 'vendor'];

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });
for (const entry of ENTRIES) {
  const src = path.join(ROOT, entry);
  if (!fs.existsSync(src)) { console.error('Missing entry: ' + entry); process.exit(1); }
  fs.cpSync(src, path.join(DIST, entry), { recursive: true });
}
function walk(dir) {
  let n = 0, bytes = 0;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { const r = walk(p); n += r.n; bytes += r.bytes; }
    else { n++; bytes += fs.statSync(p).size; }
  }
  return { n, bytes };
}
const r = walk(DIST);
console.log(`Built dist/: ${r.n} files, ${(r.bytes / 1024).toFixed(0)} KB`);
