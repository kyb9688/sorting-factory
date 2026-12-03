// Copies the static GitHub Pages build into desktop/app so Electron can package
// the exact same files the browser serves. Run through `npm run sync`.
const fs = require('fs');
const path = require('path');

const desktop = path.resolve(__dirname, '..');
const root = path.resolve(desktop, '..');
const out = path.join(desktop, 'app');

const files = ['index.html', 'styles.css'];
const dirs = ['src', 'vendor', 'assets'];

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

for (const f of files) {
  const from = path.join(root, f);
  if (!fs.existsSync(from)) {
    console.error('[sync] missing ' + from);
    process.exit(1);
  }
  fs.copyFileSync(from, path.join(out, f));
}
for (const d of dirs) {
  const from = path.join(root, d);
  if (!fs.existsSync(from)) {
    console.error('[sync] missing ' + from);
    process.exit(1);
  }
  fs.cpSync(from, path.join(out, d), { recursive: true });
}

console.log('[sync] copied ' + files.join(', ') + ' and ' + dirs.join(', ') + ' into desktop/app');
