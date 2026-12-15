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
// Scan every Markdown file in the repo (docs/, root files, design-system/, …).
const roots = [root];
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'android', 'ios', 'backups']);

const LINK_RE = /\[([^\]]*)\]\(([^)]+)\)/g;
const SKIP = /^(https?:|mailto:|tel:|#|\$\{)/i;

function collectMarkdown(entry, out = []) {
  if (!fs.existsSync(entry)) return out;
  const st = fs.statSync(entry);
  if (st.isFile() && entry.endsWith('.md')) out.push(entry);
  else if (st.isDirectory()) {
    for (const name of fs.readdirSync(entry)) {
      if (SKIP_DIRS.has(name)) continue;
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

// Rule: docs/ root holds only README.md; every other doc lives in a sub-folder.
const DOCS_ROOT_ALLOWED_FILES = new Set(['README.md']);
const docsRoot = path.join(root, 'docs');
const strayDocs = fs.existsSync(docsRoot)
  ? fs.readdirSync(docsRoot, { withFileTypes: true })
      .filter((e) => e.isFile() && !DOCS_ROOT_ALLOWED_FILES.has(e.name))
      .map((e) => `docs/${e.name}`)
  : [];
if (strayDocs.length) {
  console.error(`docs:check-links failed: files in docs/ root (only README.md allowed; move them into a sub-folder):\n`);
  for (const s of strayDocs) console.error(`  ${s}`);
  process.exit(1);
}

if (broken.length) {
  console.error(`docs:check-links failed (${broken.length} broken):\n`);
  for (const b of broken) console.error(`  ${b}`);
  process.exit(1);
}

console.log(`docs:check-links: OK (${files.length} markdown files scanned)`);
