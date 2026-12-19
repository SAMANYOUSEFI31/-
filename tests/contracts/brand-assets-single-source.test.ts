/**
 * Brand assets (design-system/01-brand.md): the app serves the mark only from public/brand/ and
 * the PWA icons from public/; design-system/assets/Logos/ is the design pack. Runtime copies must
 * stay byte-identical to the pack, and the pack-only master (logo.png) never ships in public/.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const LOGOS = path.join(ROOT, 'design-system/assets/Logos');

const same = (a: string, b: string) => fs.readFileSync(a).equals(fs.readFileSync(b));

describe('Brand assets: one runtime source', () => {
  it('every public/brand file is an exact copy of its Logos source', () => {
    const files = fs.readdirSync(path.join(ROOT, 'public/brand'));
    assert.ok(files.length > 0);
    for (const name of files) {
      const source = path.join(LOGOS, name);
      assert.ok(fs.existsSync(source), `${name} has no source in design-system/assets/Logos`);
      assert.ok(same(path.join(ROOT, 'public/brand', name), source), `${name} drifted from its Logos source`);
    }
  });

  it('PWA icon PNGs match the Logos app icons', () => {
    for (const size of [192, 512, 1024]) {
      assert.ok(same(path.join(ROOT, `public/icon-${size}.png`), path.join(LOGOS, `bushido-app-icon-${size}.png`)), `icon-${size}.png drifted`);
    }
  });

  it('the pack-only master logo.png is not shipped', () => {
    assert.equal(fs.existsSync(path.join(ROOT, 'public/brand/logo.png')), false);
  });
});
