import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Badge, Progress } from '../../src/design-system';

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
    assert.match(tokens, /product layer \(ADR-033\)/);
    assert.match(tokens, /layoutPrimitives\.css/);
    assert.match(tokens, /--layout-content-max:\s*var\(--layout-container-lg\)/);
  });

  it('exposes React bridge components', () => {
    const index = fs.readFileSync(path.join(root, 'src/design-system/index.ts'), 'utf8');
    assert.match(index, /export \{ Button \}/);
    assert.match(index, /export \{ Card \}/);
  });

  it('uses the existing subtle reward badge for a mission', () => {
    const html = renderToStaticMarkup(createElement(Badge, { intent: 'reward', children: 'مأموریت امروز' }));
    assert.match(html, /bsh-badge--reward bsh-badge--subtle/);
    const css = fs.readFileSync(path.join(root, 'design-system/components/bundle.css'), 'utf8');
    assert.match(css, /\.bsh-badge--reward\.bsh-badge--subtle/);
  });

  it('allows a named progress bar without repeating an external heading', () => {
    const html = renderToStaticMarkup(createElement(Progress, {
      'aria-label': 'پایه‌های انجام‌شده', intent: 'neutral', value: 2, max: 4,
    }));
    assert.match(html, /aria-label="پایه‌های انجام‌شده"/);
    assert.match(html, /aria-valuemax="4"/);
    assert.match(html, /aria-valuenow="2"/);
    assert.doesNotMatch(html, /bsh-progress__meta/);
    const labelled = renderToStaticMarkup(createElement(Progress, { label: 'پیشرفت' }));
    assert.match(labelled, /aria-label="پیشرفت"/);
    assert.match(labelled, /<span>پیشرفت<\/span>/);
  });

  it('documents MVP scope with product identity (docs/current/)', () => {
    const product = fs.readFileSync(path.join(root, 'docs/current/product.md'), 'utf8');
    const offer = fs.readFileSync(path.join(root, 'docs/current/offer.md'), 'utf8');
    assert.match(product, /هویت محصول/);
    assert.match(product, /Next Move/);
    assert.match(offer, /bootcamp_monthly/);
  });
});
