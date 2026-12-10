import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  NAV_ICON_NUDGE_FORBIDDEN,
  NAV_ITEM_ICON_BOX_CLASS,
  NAV_ITEM_LABEL_CLASS,
  NAV_ITEM_ROW_CLASS,
} from '../../src/shared/components/layout/navAlignmentContract.ts';

const root = process.cwd();

function read(rel: string): string {
  return fs.readFileSync(path.join(root, rel), 'utf8');
}

/**
 * Flag margin nudges on PascalCase icon components (Lucide / <Icon />),
 * not on label spans that only share an h-* utility for line boxes.
 */
function hasIconMarginNudge(source: string): string[] {
  const hits: string[] = [];
  const re =
    /<(Icon|[A-Z][A-Za-z0-9]*)\b[^>]*className\s*=\s*(?:\{`|\{'|\{"|`|'|")([^`'"]*)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(source)) !== null) {
    const cls = m[2];
    const isIconSized =
      /\bw-(?:3(?:\.5)?|4|5|6)\b/.test(cls) && /\bh-(?:3(?:\.5)?|4|5|6)\b/.test(cls);
    if (!isIconSized) continue;
    for (const nudge of NAV_ICON_NUDGE_FORBIDDEN) {
      const escaped = nudge.replace(/-/g, '\\-');
      const nudgeRe = new RegExp(`(?<![a-zA-Z-])${escaped}(?:\\[|[0-9]|auto|px)`);
      if (nudgeRe.test(cls)) {
        hits.push(`${m[1]}: ${cls.slice(0, 120)}`);
        break;
      }
    }
  }
  return hits;
}

describe('Navigation alignment contract (D1→D2)', () => {
  it('defines a start-aligned shared row + vertically centered icon/label (principles 1–2)', () => {
    assert.match(NAV_ITEM_ROW_CLASS, /\bjustify-start\b/);
    assert.match(NAV_ITEM_ROW_CLASS, /\bitems-center\b/);
    assert.match(NAV_ITEM_ROW_CLASS, /\btext-start\b/);
    assert.doesNotMatch(NAV_ITEM_ROW_CLASS, /\bjustify-center\b/);
    assert.doesNotMatch(NAV_ITEM_ROW_CLASS, /\bitems-start\b/);
    assert.match(NAV_ITEM_ICON_BOX_CLASS, /h-\[1lh\]/);
    assert.match(NAV_ITEM_ICON_BOX_CLASS, /w-\[1lh\]/);
    assert.match(NAV_ITEM_ICON_BOX_CLASS, /\bitems-center\b/);
    assert.match(NAV_ITEM_ICON_BOX_CLASS, /\bjustify-center\b/);

    assert.match(NAV_ITEM_LABEL_CLASS, /\btext-start\b/);
    assert.doesNotMatch(NAV_ITEM_LABEL_CLASS, /\btruncate\b/);
  });

  it('forbids manual margin nudges on icons in nav rail, bottom nav, buttons and chips', () => {
    const targets = [
      'src/shared/components/layout/navbar/NavbarNavRail.tsx',
      'src/shared/components/layout/navbar/NavbarMobileNav.tsx',
      'src/shared/components/layout/navbar/NavbarStatusControls.tsx',
      'src/design-system/components/Button.tsx',
      'src/shared/components/layout/ResponsiveSubTabBar.tsx',
    ];

    for (const rel of targets) {
      const abs = path.join(root, rel);
      assert.ok(fs.existsSync(abs), `missing required file: ${rel}`);
      const nudges = hasIconMarginNudge(read(rel));
      assert.equal(
        nudges.length,
        0,
        `${rel} has icon margin nudges:\n${nudges.map((n) => `  - ${n}`).join('\n')}`
      );
    }
  });

  it('applies NAV_ITEM_* contract on NavbarNavRail (R-NAV-ALIGN fixed in D2)', () => {
    const rail = read('src/shared/components/layout/navbar/NavbarNavRail.tsx');
    assert.match(rail, /NAV_ITEM_ROW_CLASS/);
    assert.match(rail, /NAV_ITEM_ICON_BOX_CLASS/);
    assert.match(rail, /NAV_ITEM_LABEL_CLASS/);
    // Per-item horizontal centering of the whole row is forbidden.
    assert.doesNotMatch(rail, /xl:flex-row items-center justify-center/);
  });

  it('adds Goals as a compact bottom-nav tab when flag is on (Saman خ.۲)', () => {
    const nav = read('src/shared/components/layout/Navbar.tsx');
    assert.match(nav, /goalsTab|id: 'goals'/);
    assert.match(nav, /Saman D2 decision|تب چهارم|4th tab/);
    const mobile = read('src/shared/components/layout/navbar/NavbarMobileNav.tsx');
    assert.match(mobile, /grid-cols-4/);
    assert.match(mobile, /inset-inline-0/);
  });
});
