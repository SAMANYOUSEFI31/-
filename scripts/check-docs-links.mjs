#!/usr/bin/env node
/**
 * Lightweight relative-link checker for Markdown files in the repo.
 * Resolves links relative to the file that contains them.
 * Skips http(s), mailto, anchors-only, and template placeholders.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const roots = [
  path.join(root, 'docs'),
  path.join(root, 'README.md'),
  path.join(root, 'AGENTS.md'),
  path.join(root, 'SECURITY.md'),
  path.join(root, 'RUNBOOK.md'),
  path.join(root, 'DESIGN_SYSTEM.md'),
  path.join(root, 'BENCHMARKS.md'),
  path.join(root, 'ADMIN_METRICS_AND_LOGIC.md'),
  path.join(root, 'BUSINESS_LOGIC_AND_ENGINE.md'),
];

const LINK_RE = /\[([^\]]*)\]\(([^)]+)\)/g;
const SKIP = /^(https?:|mailto:|tel:|#|\$\{)/i;

function collectMarkdown(entry, out = []) {
  if (!fs.existsSync(entry)) return out;
  const st = fs.statSync(entry);
  if (st.isFile() && entry.endsWith('.md')) out.push(entry);
  else if (st.isDirectory()) {
    for (const name of fs.readdirSync(entry)) {
      if (name === 'node_modules' || name === '.git') continue;
      collectMarkdown(path.join(entry, name), out);
    }
  }
  return out;
}

const files = [];
for (const r of roots) collectMarkdown(r, files);

const broken = [];
for (const file of files) {
  const text = fs.readFileSync(file, 'utf8');
  let m;
  while ((m = LINK_RE.exec(text))) {
    let target = m[2].trim().replace(/^<|>$/g, '');
    if (!target || SKIP.test(target)) continue;
    // strip optional title in "path \"title\""
    const space = target.search(/\s+/);
    if (space > 0) target = target.slice(0, space);
    const hash = target.indexOf('#');
    const rel = hash === -1 ? target : target.slice(0, hash);
    if (!rel) continue; // pure anchor
    if (path.isAbsolute(rel)) continue;
    const resolved = path.resolve(path.dirname(file), decodeURIComponent(rel));
    if (!fs.existsSync(resolved)) {
      broken.push(`${path.relative(root, file)} -> ${target}`);
    }
  }
}

if (broken.length) {
  console.error(`docs:check-links failed (${broken.length} broken):\n`);
  for (const b of broken) console.error(`  ${b}`);
  process.exit(1);
}

console.log(`docs:check-links: OK (${files.length} markdown files scanned)`);
