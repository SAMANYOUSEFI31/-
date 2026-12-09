#!/usr/bin/env node
/**
 * Fails on hard-coded color / spacing literals in feature & design-system source.
 * Allowlisted: design-system vendor CSS/JSON, token bridge file, and this script.
 */
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const targets = [
  path.join(root, 'src/features/bootcamp'),
  path.join(root, 'src/features/return-path'),
  path.join(root, 'src/design-system'),
];

const HEX = /#[0-9a-fA-F]{3,8}\b/;
const RGB = /rgba?\([^)]*\)/;
const ARBITRARY_TW = /\b(?:bg|text|border|from|to|via|ring|outline|fill|stroke)-\[[^\]]+\]/;

const allowFile = (file) =>
  file.endsWith('.md') ||
  file.includes(`${path.sep}content${path.sep}`) === false && false;

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.(tsx?|jsx?|css)$/.test(entry.name)) out.push(full);
  }
  return out;
}

const violations = [];
for (const dir of targets) {
  for (const file of walk(dir)) {
    if (allowFile(file)) continue;
    const lines = fs.readFileSync(file, 'utf8').split('\n');
    lines.forEach((line, i) => {
      if (line.trim().startsWith('//') || line.trim().startsWith('*') || line.trim().startsWith('/*')) return;
      if (HEX.test(line) || RGB.test(line) || ARBITRARY_TW.test(line)) {
        violations.push(`${path.relative(root, file)}:${i + 1}: ${line.trim()}`);
      }
    });
  }
}

if (violations.length) {
  console.error('Hard-coded design values found (use semantic tokens / design-system components):\n');
  for (const v of violations) console.error(`  ${v}`);
  process.exit(1);
}

console.log('lint-design-tokens: OK (bootcamp, return-path, design-system)');
