import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');

describe('Design system vendoring & bridge', () => {
  it('keeps the full design system package in /design-system', () => {
    const required = [
      'README.md',
      'tokens.css',
      'tokens.json',
      '01-brand.md',
      'components/bundle.css',
      'components/index.d.ts',
      'fonts/vazirmatn-arabic-400.woff2',
      'assets/Logos/bushido-mark-white.svg',
    ];
    for (const rel of required) {
      assert.ok(fs.existsSync(path.join(root, 'design-system', rel)), `missing design-system/${rel}`);
    }
  });

  it('app token bridge imports design-system tokens and component CSS', () => {
    const tokens = fs.readFileSync(path.join(root, 'src/styles/tokens.css'), 'utf8');
    assert.match(tokens, /design-system\/tokens\.css/);
    assert.match(tokens, /design-system\/components\/bundle\.css/);
    assert.match(tokens, /Design-system bridge aliases/);
    assert.match(tokens, /layoutPrimitives\.css/);
    assert.match(tokens, /--layout-content-max:\s*var\(--layout-container-lg\)/);
  });

  it('exposes React bridge components', () => {
    const index = fs.readFileSync(path.join(root, 'src/design-system/index.ts'), 'utf8');
    assert.match(index, /export \{ Button \}/);
    assert.match(index, /export \{ Card \}/);
  });

  it('documents MVP scope with product identity (docs/current/)', () => {
    const product = fs.readFileSync(path.join(root, 'docs/current/product.md'), 'utf8');
    const offer = fs.readFileSync(path.join(root, 'docs/current/offer.md'), 'utf8');
    assert.match(product, /هویت محصول/);
    assert.match(product, /Next Move/);
    assert.match(offer, /bootcamp_monthly/);
  });
});
