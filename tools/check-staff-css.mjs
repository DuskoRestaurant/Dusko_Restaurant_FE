// Verify whether apps/staff/src/style.css's legacy selectors are still produced.
import { readFileSync } from 'node:fs';
const base = new URL('../', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const markup = ['apps/staff/src/StaffApp.jsx', 'packages/features/service/ServiceWorkspace.jsx', 'packages/features/auth/LoginPage.jsx', 'packages/features/auth/AuthDialogs.jsx', 'packages/features/auth/accounts.js']
  .map(f => readFileSync(base + f, 'utf8')).join('\n');

const legacy = ['tables', 'table', 'product', 'order', 'cartline', 'products', 'login', 'link', 'secondary'];
console.log('class            rendered in staff markup');
let live = 0;
for (const c of legacy) {
  // class="…" in markup strings, className="…" or className={`…`} in JSX.
  const used = new RegExp(`class(?:Name)?=\\{?["'\`][^"'\`]*\\b${c}\\b`).test(markup);
  if (used) live++;
  console.log(`  .${c.padEnd(14)} ${used ? 'LIVE — keep' : 'unused'}`);
}
console.log(`\n${legacy.length - live} of ${legacy.length} legacy selectors appear unused.`);