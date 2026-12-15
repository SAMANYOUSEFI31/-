#!/usr/bin/env node
/** Prints the DS contrast matrix (worst case per foreground) and intent hue distances. */
import { loadTokens, contrastMatrix, intentDistances } from './lib/design-tokens.mjs';

const tokens = loadTokens();
const rows = contrastMatrix(tokens);
const worst = new Map();
for (const r of rows) {
  const w = worst.get(r.fg);
  if (!w || r.ratio < w.ratio) worst.set(r.fg, r);
}
console.log(`pairs: ${rows.length}, failing: ${rows.filter((r) => !r.pass).length}`);
for (const r of worst.values()) {
  console.log(`${r.pass ? ' ' : '✗'} ${r.fg.padEnd(26)} ${r.ratio.toFixed(2).padStart(6)}:1  min ${r.min}  worst on ${r.bg}`);
}
console.log('\nintent icon hue distances (OKLab×100):');
for (const d of intentDistances(tokens)) console.log(`  ${d.a.padEnd(9)} ↔ ${d.b.padEnd(9)} ${d.distance.toFixed(1)}`);
