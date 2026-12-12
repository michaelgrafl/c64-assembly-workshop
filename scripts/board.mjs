#!/usr/bin/env node
// Prints the ticket board from the front matter of tickets/T-*.md.
import { readdirSync, readFileSync } from 'node:fs';
const dir = new URL('../tickets/', import.meta.url);
const order = ['in-progress', 'review', 'blocked', 'todo', 'done'];
const rows = readdirSync(dir).filter(f => /^T-\d+.*\.md$/.test(f)).sort().map(f => {
  const fm = readFileSync(new URL(f, dir), 'utf8').match(/^---\n([\s\S]*?)\n---/)?.[1] ?? '';
  const get = k => fm.match(new RegExp(`^${k}:\\s*(.*)$`, 'm'))?.[1].trim() ?? '';
  return { id: get('id'), title: get('title'), status: get('status'), depends: get('depends') };
});
for (const s of order) {
  const r = rows.filter(x => x.status === s);
  if (!r.length) continue;
  console.log(`\n${s.toUpperCase()} (${r.length})`);
  for (const x of r) console.log(`  ${x.id}  ${x.title}${x.depends && x.depends !== '[]' ? `  ← ${x.depends}` : ''}`);
}
const bad = rows.filter(x => !order.includes(x.status));
if (bad.length) { console.error('\nInvalid status:', bad.map(x => x.id).join(', ')); process.exit(1); }
