import { describe, it } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import {
  MOTION_DURATION,
  MOTION_EASE,
  MOTION_SCALE,
  enterTransition,
  exitTransition,
  moveTransition,
  dialogMotion,
  sheetMotion,
  toastMotion,
  backdropMotion,
  pageMotion,
  directionalSlideMotion,
  tabIndicatorTransition,
} from '../../src/shared/motion/presets.ts';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');

describe('Motion tokens + restrained-functional presets', () => {
  it('exposes the canonical duration scale', () => {
    assert.strictEqual(MOTION_DURATION.none, 0);
    assert.strictEqual(MOTION_DURATION.instant, 0.1);
    assert.strictEqual(MOTION_DURATION.fast, 0.15);
    assert.strictEqual(MOTION_DURATION.normal, 0.2);
    assert.strictEqual(MOTION_DURATION.slow, 0.3);
    assert.strictEqual(MOTION_DURATION.slower, 0.5);
  });

  it('uses ease-enter / ease-exit / ease-move curves (no spring)', () => {
    assert.deepStrictEqual([...MOTION_EASE.enter], [0.16, 1, 0.3, 1]);
    assert.deepStrictEqual([...MOTION_EASE.exit], [0.7, 0, 0.84, 0]);
    assert.deepStrictEqual([...MOTION_EASE.move], [0.2, 0, 0, 1]);
  });

  it('collapses transitions under reduced motion', () => {
    assert.strictEqual(enterTransition(MOTION_DURATION.slow, true).duration, 0);
    assert.strictEqual(exitTransition(MOTION_DURATION.normal, true).duration, 0);
    assert.strictEqual(moveTransition(MOTION_DURATION.normal, true).duration, 0);
  });

  it('dialog / sheet / toast / backdrop omit scale bounce when reduced', () => {
    const dialog = dialogMotion(true);
    assert.deepStrictEqual(dialog.initial, { opacity: 0 });
    assert.ok(!('scale' in (dialog.animate as object)));

    const sheet = sheetMotion(true);
    assert.deepStrictEqual(sheet.initial, { opacity: 0 });

    const toast = toastMotion(true);
    assert.deepStrictEqual(toast.initial, { opacity: 0 });

    const backdrop = backdropMotion(false);
    assert.deepStrictEqual(backdrop.initial, { opacity: 0 });
  });

  it('dialog enter uses restrained scale floor (no overshoot)', () => {
    const dialog = dialogMotion(false);
    assert.strictEqual((dialog.initial as { scale: number }).scale, MOTION_SCALE.dialogFrom);
    assert.ok(MOTION_SCALE.dialogFrom < 1);
    assert.ok(MOTION_SCALE.dialogFrom >= 0.95);
  });

  it('page and tab helpers use ease-move without spring', () => {
    const page = pageMotion(false);
    assert.deepStrictEqual([...(page.transition as { ease: readonly number[] }).ease], [0.2, 0, 0, 1]);
    const slide = directionalSlideMotion(1, false);
    assert.ok('x' in (slide.initial as object));
    const tab = tabIndicatorTransition(false);
    assert.deepStrictEqual([...tab.ease], [0.2, 0, 0, 1]);
    assert.strictEqual(tabIndicatorTransition(true).duration, 0);
  });
});

describe('Overlay primitives source contracts', () => {
  it('ships Dialog and Sheet with accessibility + enter/exit hooks', () => {
    const dialogSrc = fs.readFileSync(
      path.join(root, 'src/shared/components/overlay/Dialog.tsx'),
      'utf8'
    );
    const sheetSrc = fs.readFileSync(
      path.join(root, 'src/shared/components/overlay/Sheet.tsx'),
      'utf8'
    );

    for (const src of [dialogSrc, sheetSrc]) {
      assert.match(src, /useModalAccessibility/);
      assert.match(src, /useBodyScrollLock/);
      assert.match(src, /useReducedMotion/);
      assert.match(src, /AnimatePresence/);
      assert.match(src, /aria-modal/);
      assert.doesNotMatch(src, /type:\s*['"]spring['"]/);
    }
  });

  it('Toast and tab chrome no longer use spring physics', () => {
    const toastSrc = fs.readFileSync(
      path.join(root, 'src/shared/components/feedback/Toast.tsx'),
      'utf8'
    );
    assert.doesNotMatch(toastSrc, /type:\s*['"]spring['"]/);
    assert.match(toastSrc, /useReducedMotion/);
    assert.match(toastSrc, /AnimatePresence/);

    for (const rel of [
      'src/shared/components/layout/Navbar.tsx',
      'src/shared/components/layout/ResponsiveSubTabBar.tsx',
      'src/shared/components/layout/navbar/NavbarMobileNav.tsx',
    ]) {
      const src = fs.readFileSync(path.join(root, rel), 'utf8');
      assert.doesNotMatch(src, /type:\s*['"]spring['"]/, `${rel} must not use spring`);
    }
  });

  it('token bridge aliases legacy duration names to canonical scale', () => {
    const tokens = fs.readFileSync(path.join(root, 'src/styles/tokens.css'), 'utf8');
    assert.match(tokens, /--duration-normal:\s*200ms/);
    assert.match(tokens, /--duration-slow:\s*300ms/);
    assert.match(tokens, /--duration-regular:\s*var\(--duration-normal\)/);
    assert.match(tokens, /--duration-deliberate:\s*var\(--duration-slow\)/);
    assert.match(tokens, /--ease-enter:\s*cubic-bezier\(0\.16,\s*1,\s*0\.3,\s*1\)/);
    assert.match(tokens, /--ease-exit:\s*cubic-bezier\(0\.7,\s*0,\s*0\.84,\s*0\)/);
    assert.match(tokens, /--ease-spring:\s*var\(--ease-enter\)/);
    assert.match(tokens, /--ease-tactical:\s*var\(--ease-move\)/);
  });
});
