/**
 * ADR-033 — design token system guards (goal-level, not pixel-level).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
// @ts-expect-error — plain .mjs helper shared with the CLI scripts
import { loadTokens, colorTable, resolveColor, contrastMatrix, intentDistances } from '../../scripts/lib/design-tokens.mjs';

const tokens = loadTokens();
const table = colorTable(tokens);
const alias = (name: string) => {
  const t = tokens.color.tokens.find((x: { name: string }) => x.name === name);
  return t ? t.value.dark : undefined;
};

describe('ADR-033 design token system', () => {
  it('the integrity guard passes (generated CSS in sync, aliases, contrast, product CSS, var() refs)', () => {
    const r = spawnSync(process.execPath, ['scripts/lint-design-tokens.mjs'], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr || r.stdout);
  });

  it('every text/icon/border role passes WCAG on every surface and fill', () => {
    const failing = contrastMatrix(tokens).filter((r: { pass: boolean }) => !r.pass);
    assert.deepEqual(failing, []);
  });

  it('the seven intents exist with full role sets', () => {
    for (const i of ['brand', 'danger', 'success', 'info', 'reward', 'streak', 'resolved']) {
      for (const role of [`bg-${i}-subtle`, `bg-${i}-bold`, `text-${i}`, `icon-${i}`, `border-${i}`, `border-${i}-subtle`, `text-on-${i}`]) {
        assert.ok(table.has(role), `missing ${role}`);
      }
    }
  });

  it('warning is deprecated: every warning role aliases its danger role', () => {
    const warning = tokens.color.tokens.filter((t: { name: string }) => /warning/.test(t.name));
    assert.ok(warning.length > 0);
    for (const t of warning) {
      assert.equal(t.value.dark, `{${t.name.replace('warning', 'danger')}}`, t.name);
      assert.match(t.usage, /منسوخ/);
    }
  });

  it('danger and streak stay apart (danger = red, not vermilion); purple is far from every warm intent', () => {
    const d = new Map(intentDistances(tokens).map((x: { a: string; b: string; distance: number }) => [`${x.a}|${x.b}`, x.distance]));
    const get = (a: string, b: string) => (d.get(`${a}|${b}`) ?? d.get(`${b}|${a}`)) as number;
    assert.ok(get('danger', 'streak') >= 10, `danger↔streak ${get('danger', 'streak')}`);
    for (const warm of ['danger', 'streak', 'reward']) assert.ok(get('resolved', warm) >= 15, `resolved↔${warm}`);
    assert.ok(!tokens.color.tokens.some((t: { name: string }) => t.name.startsWith('vermilion')));
  });

  it('one neutral focus ring (red means danger in this product)', () => {
    assert.equal(alias('border-focus'), '{neutral-100}');
    const product = fs.readFileSync('src/styles/tokens.css', 'utf8');
    assert.match(product, /outline:\s*var\(--focus-width\) solid var\(--border-focus\)/);
  });

  it('surfaces form an opaque ladder that gets lighter with elevation', () => {
    const lum = (n: string) => {
      const c = resolveColor(table, n);
      return c.r + c.g + c.b;
    };
    const ladder = ['surface-page', 'surface-raised', 'surface-nested', 'surface-overlay'].map(lum);
    for (let i = 1; i < ladder.length; i++) assert.ok(ladder[i] > ladder[i - 1], 'surface ladder must rise');
    for (const s of ['surface-page', 'surface-raised', 'surface-nested', 'surface-overlay']) {
      assert.equal(resolveColor(table, s).a ?? 1, 1, `${s} must be opaque`);
    }
  });

  it('product layer never hard-codes stacking: global z uses layer-* utilities', () => {
    const r = spawnSync('git', ['grep', '-nE', '(^|[^a-zA-Z-])z-([3-9][0-9]|[0-9]{3,}|\\[[^]]+\\])', '--', 'src/*.tsx'], { encoding: 'utf8' });
    assert.equal(r.stdout.trim(), '');
  });
});
