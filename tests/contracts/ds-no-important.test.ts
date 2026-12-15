/**
 * ADR-036 — the product layer wins by cascade order and specificity, never by force.
 * src/styles/tokens.css has no !important. src/index.css may use it only where the platform demands an
 * override of every rule: forced-colors, prefers-contrast, reduced-motion, and the coarse-pointer scrollbar blanket.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ALLOWED_MEDIA = /forced-colors|prefers-contrast|prefers-reduced-motion|pointer: coarse/;

function importantOutsideAllowedMedia(css: string): number[] {
  const bad: number[] = [];
  const stack: Array<{ query: string; depth: number }> = [];
  let depth = 0;
  css.split('\n').forEach((line, i) => {
    const m = line.match(/^\s*@media\s*(.*?)\{/);
    if (m) stack.push({ query: m[1], depth });
    if (line.includes('!important') && !stack.some((s) => ALLOWED_MEDIA.test(s.query))) bad.push(i + 1);
    depth += (line.match(/\{/g) ?? []).length - (line.match(/\}/g) ?? []).length;
    while (stack.length && depth <= stack[stack.length - 1].depth) stack.pop();
  });
  return bad;
}

describe('ADR-036 no !important in the product layer', () => {
  it('src/styles/tokens.css has none', () => {
    assert.deepEqual(importantOutsideAllowedMedia(fs.readFileSync('src/styles/tokens.css', 'utf8')), []);
    assert.doesNotMatch(fs.readFileSync('src/styles/tokens.css', 'utf8'), /!important/);
  });

  it('src/index.css uses it only in forced-colors, prefers-contrast, reduced-motion and the coarse-pointer scrollbar blanket', () => {
    assert.deepEqual(importantOutsideAllowedMedia(fs.readFileSync('src/index.css', 'utf8')), []);
  });
});
