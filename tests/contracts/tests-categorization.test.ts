import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { findTestFiles } from '../../scripts/run-tests.mjs';

describe('Test suite categorization (PR9)', () => {
  const categories = ['contracts', 'engine', 'features', 'security', 'server', 'sync'] as const;
  const testsRoot = path.resolve(process.cwd(), 'tests');

  it('keeps only the six category folders under tests/', () => {
    const entries = fs.readdirSync(testsRoot, { withFileTypes: true });
    const dirs = entries.filter((e) => e.isDirectory()).map((e) => e.name).sort();
    assert.deepEqual(dirs, [...categories]);
    assert.equal(
      entries.some((e) => e.isFile() && e.name.endsWith('.test.ts')),
      false,
      'no flat *.test.ts files should remain under tests/'
    );
  });

  it('discovers every categorized test file recursively', () => {
    const discovered = findTestFiles();
    assert.ok(discovered.length >= 64, `expected >= 64 tests, got ${discovered.length}`);
    for (const rel of discovered) {
      assert.match(rel, /^tests\/(contracts|engine|features|security|server|sync)\//);
    }
  });
});
