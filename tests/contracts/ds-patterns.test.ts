/**
 * ADR-033 — shared UI patterns that replaced hand-built copies (ds-gaps §7).
 */
import { describe, it } from 'node:test';
import { readBattlefieldSource } from './battlefieldSource';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const tsxFiles = (dir: string) =>
  (fs.readdirSync(dir, { recursive: true }) as string[])
    .filter((f) => f.endsWith('.tsx'))
    .map((f) => `${dir}/${f.split('\\').join('/')}`);

describe('ADR-033 shared patterns', () => {
  it('«⋯» is a real menu: role=menu/menuitem, Escape via the modal stack, outside press closes', () => {
    const src = read('src/shared/components/overlay/OverflowMenu.tsx');
    assert.match(src, /role="menu"/);
    assert.match(src, /role="menuitem"/);
    assert.match(src, /aria-haspopup="menu"/);
    assert.match(src, /pushModal\(token\)/);
    assert.match(src, /isModalTopmost\(token\)/);
    assert.match(src, /'pointerdown'/);
    assert.match(read('src/features/goals/GoalsTodayBlock.tsx'), /<OverflowMenu/);
  });

  it('battlefield view-state banners are one InlineNotice (no hand-built copies)', () => {
    const bf = readBattlefieldSource();
    // A future day has no banner: the day status panel says it (ADR-039).
    assert.doesNotMatch(bf, /battlefield-future-banner/);
    const over = read('src/features/battlefield/components/SeasonOverNotice.tsx');
    for (const id of ['battlefield-before-start-banner', 'battlefield-past-banner', 'battlefield-season-over-banner']) {
      assert.match(bf + over, new RegExp(`<InlineNotice\\s+id="${id}"`), id);
    }
    // A finished season is a neutral fact, not «resolved» purple, and it locks nothing (ADR-046 §4).
    assert.doesNotMatch(over, /resolved|tone=|قفل|فقط‌خواندنی/);
  });

  it('optional in-card sections use Disclosure (aria-expanded + aria-controls)', () => {
    const d = read('src/shared/components/layout/Disclosure.tsx');
    assert.match(d, /aria-expanded=\{open\}/);
    assert.match(d, /aria-controls=\{panel\}/);
  });

  it('selection is neutral in nav and tabs (never brand)', () => {
    for (const f of [
      'src/shared/components/layout/navbar/NavbarMobileNav.tsx',
      'src/shared/components/layout/navbar/NavbarNavRail.tsx',
      'src/shared/components/layout/ResponsiveSubTabBar.tsx',
    ]) {
      const src = read(f);
      assert.doesNotMatch(src, /text-brand|bg-brand-subtle/, f);
      assert.match(src, /bg-selected/, f);
    }
  });

  it('a missed row is muted by role, not by raw opacity', () => {
    assert.doesNotMatch(read('src/features/goals/GoalsTodayBlock.tsx'), /opacity-80/);
  });
});

/**
 * ADR-034 + ADR-036 — one interaction language, one set of components. Pages never write a contract class:
 * they render Button / OptionButton / RowButton / CardButton / ButtonLink / TextField / TextArea / SelectField
 * from src/design-system. A raw <button> is allowed only in a shell/pattern component that is itself the
 * contract. A new hand-styled button or a hand-written contract class is a regression.
 */
describe('ADR-034 every button uses a DS contract', () => {
  const CONTRACT = /entity-card-habit|bsh-btn|[A-Z_]+_CLASS\b/;
  const RAW_CONTRACT_CLASS = /btn-contract-|option-contract|card-link-contract|row-contract|field-contract/;
  // Shell chrome and shared patterns: their own markup IS the contract (documented in DESIGN_SYSTEM.md §4).
  const PATTERN_FILES = new Set([
    'src/shared/components/layout/Navbar.tsx',
    'src/shared/components/layout/ResponsiveSubTabBar.tsx',
    'src/shared/components/layout/Disclosure.tsx',
    'src/shared/components/layout/navbar/NavbarMobileNav.tsx',
    'src/shared/components/layout/navbar/NavbarNavRail.tsx',
    'src/shared/components/layout/navbar/NavbarStatusControls.tsx',
    'src/shared/components/overlay/OverflowMenu.tsx',
    'src/shared/components/feedback/InfoTip.tsx',
  ]);
  const walk = (dir: string): string[] =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
      const p = `${dir}/${e.name}`;
      return e.isDirectory() ? walk(p) : p.endsWith('.tsx') ? [p] : [];
    });
  const tagAttrs = (s: string, i: number) => {
    let depth = 0;
    for (let j = i; j < s.length; j++) {
      const c = s[j];
      if (c === '{') depth++;
      else if (c === '}') depth--;
      else if (c === '>' && depth === 0 && s[j - 1] !== '=') return s.slice(i, j);
    }
    return s.slice(i);
  };

  it('pages render DS components; the raw contract class lives only in src/design-system', () => {
    const offenders: string[] = [];
    for (const f of walk('src')) {
      if (f.startsWith('src/design-system/')) continue;
      if (RAW_CONTRACT_CLASS.test(read(f))) offenders.push(f);
    }
    assert.deepEqual(offenders, [], 'use Button / OptionButton / RowButton / CardButton / ButtonLink / TextField / TextArea / SelectField');
  });

  it('no hand-styled <button> outside the pattern files', () => {
    const offenders: string[] = [];
    for (const f of walk('src')) {
      if (f.startsWith('src/design-system/') || PATTERN_FILES.has(f)) continue;
      const s = read(f);
      for (const m of s.matchAll(/<button\b/g)) {
        const attrs = tagAttrs(s, m.index! + 7);
        if (!CONTRACT.test(attrs)) offenders.push(`${f}:${s.slice(0, m.index).split('\n').length}`);
      }
    }
    assert.deepEqual(offenders, []);
  });

  it('every text field is a DS TextField/TextArea/SelectField', () => {
    const offenders: string[] = [];
    for (const f of walk('src')) {
      if (f.startsWith('src/design-system/')) continue;
      const s = read(f);
      for (const m of s.matchAll(/<(input|textarea|select)\b/g)) {
        const attrs = tagAttrs(s, m.index! + m[0].length);
        if (/type="(checkbox|radio|hidden|file)"/.test(attrs)) continue;
        offenders.push(`${f}:${s.slice(0, m.index).split('\n').length}`);
      }
    }
    assert.deepEqual(offenders, []);
    // iOS Safari zooms into any field under 16px on focus: the contract pins 16px.
    assert.match(read('src/styles/tokens.css'), /\.field-contract \{[^}]*font-size: max\(1rem, var\(--font-size-16\)\)/);
  });

  it('a one-sided divider (border-t + border-standard) draws one side, not a box', () => {
    const css = read('src/styles/tokens.css');
    assert.match(css, /:is\(\.border-standard, \.border-subtle, \.border-control\):is\(\.border-t, \.border-b, \.border-s, \.border-e, \.border-x, \.border-y\) \{ border-width: 0; \}/);
    assert.match(css, /:is\(\.border-t, \.border-y\) \{ border-block-start-width: var\(--border-width-thin\); \}/);
  });

  it('a dialog never puts focus on an optional field when it opens', () => {
    const hook = read('src/shared/hooks/useModalAccessibility.ts');
    assert.match(hook, /hasAttribute\('required'\)/);
    assert.match(hook, /activeElement === container/);
  });

  it('selection inside option pickers is neutral and driven by ARIA state', () => {
    const css = read('src/styles/tokens.css');
    assert.match(css, /\.option-contract\[aria-pressed='true'\][\s\S]*?background-color: var\(--bg-selected\)/);
    for (const f of ['src/features/goals/DimensionChips.tsx', 'src/features/goals/WeekdayPicker.tsx', 'src/features/autopsy/AutopsyModal.tsx', 'src/features/payment/PaymentModal.tsx']) {
      assert.match(read(f), /<OptionButton/, f);
    }
  });

  it('payment has no visual exemption: neutral plan, price and feature list; one action language', () => {
    const modal = read('src/features/payment/PaymentModal.tsx');
    assert.match(modal, /<OptionButton\s+layout="tile"[\s\S]*?role="radio"[\s\S]*?aria-checked=\{isSelected\}/);
    assert.doesNotMatch(modal, /(?:bg|text|border)-reward|variant="mastery"|<button\b/);
    assert.doesNotMatch(modal.slice(modal.indexOf('role="radiogroup"'), modal.indexOf('Secure Payment Note')), /text-success/);
    assert.match(modal, /<Button variant="primary" onClick=\{handleStartPayment\}/);
    assert.match(modal, /<Button variant="primary" onClick=\{\(\) => handleVerifyPayment\(authority\)\}/);
  });

  it('radio, switch, checkbox, tab and option roles never carry aria-pressed (WAI-ARIA 1.2)', () => {
    let seen = 0;
    for (const f of tsxFiles('src')) {
      // Split at every element start: the attributes of one tag stay in one piece.
      for (const tag of read(f).split(/<(?=[A-Za-z])/)) {
        if (!/^\w+[\s\S]*?\brole="(?:radio|switch|checkbox|tab|option)"/.test(tag)) continue;
        seen += 1;
        assert.doesNotMatch(tag, /aria-pressed=/, `${f}: use aria-checked or aria-selected only`);
      }
    }
    assert.ok(seen > 8, 'the scan still finds the roles');
  });

  it('text fields, selects and checkboxes come from the bridge, never as raw elements', () => {
    for (const f of tsxFiles('src')) {
      if (f.includes('design-system')) continue;
      assert.doesNotMatch(read(f), /<(?:input|textarea|select)\b/, f);
    }
  });

  it('page content stays selectable: only controls opt out (index.css)', () => {
    for (const f of tsxFiles('src/features')) {
      assert.doesNotMatch(read(f), /ds-page-stack[^"'`]*select-none/, f);
    }
  });

  it('OTP send-status boxes use a single success intent (no reward/info mix)', () => {
    for (const f of [
      'src/features/auth/components/AuthForgotPanel.tsx',
      'src/features/auth/components/AuthRegisterPanel.tsx',
    ]) {
      const src = read(f);
      assert.match(src, /bg-success-subtle border border-success-subtle/, f);
      assert.match(src, /text-success/, f);
      assert.doesNotMatch(src, /border-reward-subtle/, f);
      assert.doesNotMatch(
        src,
        /bg-success-subtle[\s\S]{0,800}text-info/,
        `${f} must not mix success box with text-info`
      );
    }
  });
});
