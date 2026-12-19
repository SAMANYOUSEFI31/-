import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

/**
 * One-way dependency rule (wave 5.3): shared/ is the root layer both sides build on.
 * shared/ imports nothing from src/ or server/ and no UI runtime; server/ never reaches into src/;
 * src/ never reaches into server/.
 */
const root = process.cwd();
const SPEC_RE = /(?:from\s+|import\s*\(\s*|require\s*\(\s*)(['"])([^'"\n]+)\1/g;

function walk(dir: string, out: string[] = []): string[] {
  const abs = path.join(root, dir);
  if (!fs.existsSync(abs)) return out;
  for (const e of fs.readdirSync(abs, { withFileTypes: true })) {
    const rel = path.join(dir, e.name);
    if (e.isDirectory()) walk(rel, out);
    else if (/\.(tsx?|m?js)$/.test(e.name)) out.push(rel);
  }
  return out;
}

function importsOf(file: string): string[] {
  const text = fs.readFileSync(path.join(root, file), 'utf8');
  return [...text.matchAll(SPEC_RE)].map((m) => m[2]);
}

function resolvesInto(file: string, spec: string, top: string): boolean {
  if (!spec.startsWith('.')) return false;
  const target = path.normalize(path.join(path.dirname(file), spec)).split(path.sep).join('/');
  return target === top || target.startsWith(`${top}/`);
}

function offenders(files: string[], forbiddenTops: string[]): string[] {
  const out: string[] = [];
  for (const file of files) {
    for (const spec of importsOf(file)) {
      if (forbiddenTops.some((top) => resolvesInto(file, spec, top))) out.push(`${file} -> ${spec}`);
    }
  }
  return out;
}

describe('shared/ root layer boundary', () => {
  it('server/, server.ts and api/ import nothing from src/', () => {
    const files = [...walk('server'), ...walk('api'), 'server.ts'];
    assert.deepEqual(offenders(files, ['src']), []);
  });

  it('shared/ imports nothing from src/ or server/', () => {
    assert.deepEqual(offenders(walk('shared'), ['src', 'server']), []);
  });

  it('shared/ stays free of UI runtime (React, motion, icons, DOM storage)', () => {
    const hits: string[] = [];
    for (const file of walk('shared')) {
      const text = fs.readFileSync(path.join(root, file), 'utf8');
      for (const spec of importsOf(file)) {
        if (/^(react|react-dom|motion|lucide-react)(\/|$)/.test(spec)) hits.push(`${file} -> ${spec}`);
      }
      if (/\b(localStorage|sessionStorage|document\.)/.test(text)) hits.push(`${file} uses browser storage/DOM`);
    }
    assert.deepEqual(hits, []);
  });

  it('src/ imports nothing from server/', () => {
    assert.deepEqual(offenders(walk('src'), ['server']), []);
  });

  it('the moved domain modules no longer exist under src/', () => {
    for (const legacy of ['src/engine', 'src/config', 'src/shared/utils/dateUtils.ts', 'src/shared/utils/numberUtils.ts', 'src/types.ts', 'src/utils/cycleValidation.ts', 'src/data/habitBank.ts']) {
      assert.equal(fs.existsSync(path.join(root, legacy)), false, `${legacy} moved to shared/`);
    }
  });
});
