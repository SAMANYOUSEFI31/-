import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
// @ts-ignore -- plain .mjs script without type declarations
import { classify } from '../../scripts/check-docs-touched.mjs';

const root = path.resolve(import.meta.dirname, '..', '..');
const read = (p: string) => fs.readFileSync(path.join(root, p), 'utf8');

describe('Docs-as-Code / SSOT rule (AGENTS.md is canonical)', () => {
  it('AGENTS.md carries the rule; CLAUDE.md and the Cursor rule point to it', () => {
    assert.match(read('AGENTS.md'), /## Docs-as-Code \/ SSOT/);
    assert.match(read('CLAUDE.md'), /AGENTS\.md/);
    const cursor = read('.cursor/rules/docs-as-code.mdc');
    assert.match(cursor, /alwaysApply: true/);
    assert.match(cursor, /AGENTS\.md/);
  });

  it('PR template carries the docs checklist', () => {
    assert.match(read('.github/pull_request_template.md'), /docs:check-links/);
  });

  it('reminder fires only when code changes without any doc', () => {
    assert.equal(classify(['src/App.tsx']).needsReminder, true);
    assert.equal(classify(['server.ts', 'prisma/schema.prisma']).needsReminder, true);
    assert.equal(classify(['src/App.tsx', 'docs/current/api.md']).needsReminder, false);
    assert.equal(classify(['server/x.ts', 'AGENTS.md']).needsReminder, false);
    assert.equal(classify(['docs/plans/a.md']).needsReminder, false);
    assert.equal(classify(['tests/a.test.ts', 'package.json']).needsReminder, false);
  });
});
