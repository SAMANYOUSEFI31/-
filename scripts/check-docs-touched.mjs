#!/usr/bin/env node
/**
 * Docs-as-Code reminder (AGENTS.md → "Docs-as-Code / SSOT").
 *
 * Warns, never fails: if the diff against a base commit changes code paths
 * but touches no documentation, print a GitHub Actions warning so the author
 * checks whether a source-of-truth doc should have changed in the same PR.
 *
 * Usage:
 *   node scripts/check-docs-touched.mjs [baseRef]
 * baseRef defaults to $DOCS_CHECK_BASE, then the merge-base with origin/main.
 */
import { execFileSync } from 'node:child_process';

const CODE_PATTERNS = [/^src\//, /^server\//, /^api\//, /^prisma\//, /^server\.ts$/];
const DOC_PATTERNS = [/^docs\//, /^AGENTS\.md$/, /^DESIGN_SYSTEM\.md$/, /^SECURITY\.md$/, /^README\.md$/, /^design-system\/.*\.md$/];

export function classify(files) {
  const code = files.filter((f) => CODE_PATTERNS.some((re) => re.test(f)));
  const docs = files.filter((f) => DOC_PATTERNS.some((re) => re.test(f)));
  return { code, docs, needsReminder: code.length > 0 && docs.length === 0 };
}

function git(args) {
  return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
}

function resolveBase() {
  const explicit = process.argv[2] || process.env.DOCS_CHECK_BASE;
  if (explicit) return explicit;
  try {
    return git(['merge-base', 'HEAD', 'origin/main']);
  } catch {
    return null;
  }
}

function main() {
  const base = resolveBase();
  if (!base) {
    console.log('[docs-touched] No base commit available; skipping reminder.');
    return;
  }
  let files;
  try {
    files = git(['diff', '--name-only', base, 'HEAD']).split('\n').filter(Boolean);
  } catch {
    console.log(`[docs-touched] Could not diff against ${base}; skipping reminder.`);
    return;
  }
  const { code, docs, needsReminder } = classify(files);
  if (needsReminder) {
    const msg = `This change touches ${code.length} code file(s) but no docs. If behavior, a rule, a decision or a plan changed, update its source-of-truth doc in this PR (AGENTS.md → Docs-as-Code / SSOT). If no doc applies, say why in the PR description.`;
    console.log(`::warning title=Docs-as-Code reminder::${msg}`);
  } else {
    console.log(`[docs-touched] OK (code files: ${code.length}, doc files: ${docs.length}).`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}
