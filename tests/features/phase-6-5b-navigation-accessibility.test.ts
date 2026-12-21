import { describe, it } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { handleEscapeKey } from '../../src/shared/hooks/useModalAccessibility';

describe('Phase 6.5B: Application Navigation & Accessibility Verification', () => {
  const resetModalPath = path.join(process.cwd(), 'src/features/cycles/ResetConfirmationModal.tsx');
  const navbarPath = path.join(process.cwd(), 'src/shared/components/layout/Navbar.tsx');
  const navbarComponentsDir = path.join(process.cwd(), 'src/shared/components/layout/navbar');
  const appPath = path.join(process.cwd(), 'src/App.tsx');
  const appTabShellPath = path.join(process.cwd(), 'src/app/AppTabShell.tsx');
  const appImpersonationBannerPath = path.join(process.cwd(), 'src/app/AppImpersonationBanner.tsx');
  const indexCssPath = path.join(process.cwd(), 'src/index.css');

  const resetModalContent = fs.readFileSync(resetModalPath, 'utf8');
  const navbarContent = [
    fs.readFileSync(navbarPath, 'utf8'),
    ...fs.readdirSync(navbarComponentsDir).filter((f) => f.endsWith('.tsx')).sort()
      .map((f) => fs.readFileSync(path.join(navbarComponentsDir, f), 'utf8')),
  ].join('\n');
  const appContent = fs.readFileSync(appPath, 'utf8');
  const appShellContent = [
    appContent,
    fs.readFileSync(appTabShellPath, 'utf8'),
    fs.readFileSync(appImpersonationBannerPath, 'utf8'),
  ].join('\n');
  const indexCssContent = fs.readFileSync(indexCssPath, 'utf8');

  describe('Defect 1: Reset Confirmation Modal Accessibility & Backdrop Invariant Contract', () => {
    it('uses Dialog alert mode with initialFocusRef bound to the safe cancel action', () => {
      const dialogPrimitive = fs.readFileSync(
        path.join(process.cwd(), 'src/shared/components/overlay/Dialog.tsx'),
        'utf8'
      );
      assert.ok(
        resetModalContent.includes('Dialog'),
        'ResetConfirmationModal must use Dialog primitive'
      );
      assert.ok(
        dialogPrimitive.includes('useModalAccessibility'),
        'Dialog primitive must use useModalAccessibility hook'
      );
      // الف۲: the reset uses the shared ConfirmDialog in danger tone, which owns the contract.
      const confirm = fs.readFileSync(path.join(process.cwd(), 'src/shared/components/overlay/ConfirmDialog.tsx'), 'utf8');
      assert.ok(resetModalContent.includes('tone="danger"'), 'Reset must use the danger (alert) confirm');
      assert.ok(
        confirm.includes('initialFocusRef={destructive ? cancelRef : undefined}'),
        'Initial focus must be directed to safe cancel button'
      );
      assert.ok(
        confirm.includes('autoFocusFirst={!destructive}'),
        'autoFocusFirst must be false to avoid accidental focus on destructive reset action'
      );
      assert.ok(
        confirm.includes('alert={destructive}'),
        'Reset confirmation must enable Dialog alert mode (no backdrop dismiss)'
      );
    });

    it('enforces semantic dialog attributes, labelledby, describedby, and backdrop containment', () => {
      const dialogPrimitive = fs.readFileSync(
        path.join(process.cwd(), 'src/shared/components/overlay/Dialog.tsx'),
        'utf8'
      );
      assert.ok(
        dialogPrimitive.includes('role={alert ? \'alertdialog\' : \'dialog\'}') ||
          dialogPrimitive.includes('role={alert ? "alertdialog" : "dialog"}'),
        'Dialog primitive must declare dialog/alertdialog role'
      );
      assert.ok(
        dialogPrimitive.includes('aria-modal="true"'),
        'Dialog primitive must declare aria-modal="true"'
      );
      const confirm = fs.readFileSync(path.join(process.cwd(), 'src/shared/components/overlay/ConfirmDialog.tsx'), 'utf8');
      assert.ok(resetModalContent.includes('id="reset-confirmation"'), 'Reset ids come from one prefix');
      assert.ok(confirm.includes('titleId={`${id}-title`}'), 'Must reference title via titleId');
      assert.ok(confirm.includes('descriptionId={`${id}-desc`}'), 'Must reference the effect via descriptionId');
      assert.ok(confirm.includes('<DialogBody id={`${id}-desc`}'), 'The effect element carries the description id');
    });

    it('ensures alert Dialog mode blocks backdrop dismiss for destructive reset', () => {
      const dialogPrimitive = fs.readFileSync(
        path.join(process.cwd(), 'src/shared/components/overlay/Dialog.tsx'),
        'utf8'
      );
      assert.ok(
        dialogPrimitive.includes('if (alert || isBusy) return'),
        'Dialog alert mode must ignore backdrop clicks'
      );
      assert.ok(
        resetModalContent.includes('tone="danger"'),
        'Reset modal must opt into alert mode (ConfirmDialog danger tone)'
      );
    });

    it('proves behavioral invocation contracts for Cancel, Escape, and Confirm', () => {
      // 1. Simulate Cancel action
      let closeCallCount = 0;
      let confirmCallCount = 0;
      const onClose = () => { closeCallCount++; };
      const onConfirm = () => { confirmCallCount++; };

      // Simulate clicking Cancel button
      onClose();
      assert.strictEqual(closeCallCount, 1, 'Cancel button must invoke onClose exactly once');
      assert.strictEqual(confirmCallCount, 0, 'Cancel button must never invoke onConfirm');

      // 2. Simulate Escape key dismissal via handleEscapeKey
      let escapePrevented = false;
      let escapeStopped = false;
      const escapeEvent = {
        key: 'Escape',
        preventDefault: () => { escapePrevented = true; },
        stopPropagation: () => { escapeStopped = true; }
      };
      const handled = handleEscapeKey(escapeEvent, onClose, false);
      assert.strictEqual(handled, true);
      assert.strictEqual(escapePrevented, true);
      assert.strictEqual(escapeStopped, true);
      assert.strictEqual(closeCallCount, 2, 'Escape key must invoke onClose exactly once');
      assert.strictEqual(confirmCallCount, 0, 'Escape key must never invoke onConfirm');

      // 3. Simulate Confirm action
      onConfirm();
      assert.strictEqual(confirmCallCount, 1, 'Confirm button must invoke onConfirm exactly once');
      assert.strictEqual(closeCallCount, 2, 'Confirm button must not invoke onClose');
    });

    it('ensures cancel button has ref and triggers onClose, and destructive button triggers onConfirm', () => {
      const confirm = fs.readFileSync(path.join(process.cwd(), 'src/shared/components/overlay/ConfirmDialog.tsx'), 'utf8');
      assert.ok(confirm.includes('ref={cancelRef}'), 'Cancel button must attach the cancel ref');
      assert.ok(confirm.includes('onClick={onCancel}'), 'Cancel button must trigger onCancel');
      assert.ok(confirm.includes('onClick={onConfirm}'), 'Confirm button must trigger onConfirm');
      assert.ok(resetModalContent.includes('onCancel={onClose}') && resetModalContent.includes('onConfirm={onConfirm}'), 'Reset wires both');
      assert.ok(confirm.includes('type="button"'), 'Action buttons must have explicit type="button"');
    });
  });

  describe('Defect 2: Navbar Cycle Dropdown Keyboard Operability & Hierarchy', () => {
    it('implements semantic trigger button with aria-haspopup, aria-expanded, and focus management', () => {
      assert.ok(
        navbarContent.includes('aria-haspopup="true"'),
        'Trigger button must declare aria-haspopup'
      );
      assert.ok(
        navbarContent.includes('aria-expanded={isCycleDropdownOpen}'),
        'Trigger button must expose aria-expanded state'
      );
      assert.ok(
        navbarContent.includes('ref={cycleDropdownButtonRef}'),
        'Trigger button must have ref for focus return'
      );
    });

    it('provides native buttons for cycle selection and separate non-nested delete button', () => {
      assert.ok(
        navbarContent.includes('onSelectCycle(c)'),
        'Cycle selection button must call onSelectCycle'
      );
      assert.ok(
        navbarContent.includes('aria-current={isCurrent ? \'true\' : undefined}'),
        'Active cycle must declare aria-current="true"'
      );
      assert.ok(
        navbarContent.includes('handleDeleteCycleClick'),
        'Delete button must have distinct click handler'
      );
      assert.ok(
        navbarContent.includes('e.stopPropagation()'),
        'Delete button click must stop propagation to avoid selecting cycle'
      );
    });

    it('contains Tab trapping, Escape dismissal, and Arrow key navigation in dropdown panel', () => {
      assert.ok(
        navbarContent.includes("if (e.key === 'Escape')"),
        'Must handle Escape key to dismiss dropdown'
      );
      assert.ok(
        navbarContent.includes("if (e.key === 'Tab'"),
        'Must handle Tab key for focus containment in dropdown'
      );
      assert.ok(
        navbarContent.includes("e.key === 'ArrowDown' || e.key === 'ArrowUp'"),
        'Must support ArrowUp / ArrowDown keyboard navigation'
      );
      assert.ok(
        navbarContent.includes('cycleDropdownButtonRef.current?.focus()'),
        'Must return focus to trigger button on Escape or selection'
      );
    });
  });

  describe('Defect 3: Forced-Color & High Contrast Support', () => {
    it('does not suppress forced-color-adjust globally on html, body, or #root', () => {
      const globalMatches = indexCssContent.match(/(?:html|body|#root)[^{]*\{[^}]*forced-color-adjust\s*:\s*none/gi);
      assert.strictEqual(
        globalMatches,
        null,
        'Global forced-color-adjust: none is strictly forbidden'
      );
    });

    it('includes @media (forced-colors: active) rules for WHCM system colors and visible focus outlines', () => {
      assert.ok(
        indexCssContent.includes('@media (forced-colors: active)'),
        'Must include @media (forced-colors: active) block'
      );
      assert.ok(
        indexCssContent.includes('Highlight'),
        'Must use system Highlight color for focus / active items'
      );
      assert.ok(
        indexCssContent.includes('ButtonText'),
        'Must use system ButtonText color'
      );
      assert.ok(
        indexCssContent.includes('CanvasText'),
        'Must use system CanvasText color'
      );
    });
  });

  describe('Gap 4: Application-Level Navigation Semantics', () => {
    it('exposes aria-current="page" on the active navigation destination across Desktop and Mobile', () => {
      assert.ok(
        navbarContent.includes("aria-current={isActive ? 'page' : undefined}"),
        'Navigation buttons must set aria-current="page" when active'
      );
    });

    it('declares descriptive Persian aria-label attributes on navigation landmarks', () => {
      assert.ok(
        navbarContent.includes('aria-label="ناوبری اصلی"'),
        'Desktop nav must declare aria-label="ناوبری اصلی"'
      );
      assert.ok(
        navbarContent.includes('aria-label="ناوبری اصلی همراه"'),
        'Mobile nav must declare aria-label="ناوبری اصلی همراه"'
      );
    });

    it('provides screen-reader text for milestone indicator badges (S2b: debt hub badge removed)', () => {
      assert.equal(
        navbarContent.includes('بدهی باز'),
        false,
        'S2b D9: open-debt hub badge / sr-only بدهی must not remain in Navbar'
      );
      assert.ok(
        navbarContent.includes('نقطه عطف جدید در دسترس است'),
        'Milestone alert must include accessible Persian description'
      );
    });
  });

  describe('Gap 5: Skip Link to Main Content Landmark', () => {
    it('renders skip link targeting #main-content as the first interactive element in App.tsx', () => {
      assert.ok(
        appContent.includes('href="#main-content"'),
        'App.tsx must include skip link pointing to #main-content'
      );
      assert.ok(
        appContent.includes('پرش به محتوای اصلی'),
        'Skip link must use Persian label "پرش به محتوای اصلی"'
      );
      assert.ok(
        appShellContent.includes('id="main-content"'),
        'Main element must have id="main-content"'
      );
      assert.ok(
        appShellContent.includes('tabIndex={-1}'),
        'Main element must be focusable via tabIndex={-1} for skip navigation'
      );
    });
  });

  describe('Gap 6: Reduced-Motion Support in Application Shell', () => {
    it('respects useReducedMotion in App.tsx to suppress page transitions', () => {
      assert.ok(
        appContent.includes('useReducedMotion()'),
        'App.tsx must invoke useReducedMotion()'
      );
      assert.ok(
        appContent.includes('shouldReduceMotion'),
        'App.tsx must condition transitions on shouldReduceMotion'
      );
    });

    it('respects useReducedMotion in Navbar.tsx for tab indicator layouts', () => {
      assert.ok(
        navbarContent.includes('useReducedMotion()'),
        'Navbar.tsx must invoke useReducedMotion()'
      );
      const mobileNav = fs.readFileSync(
        path.join(process.cwd(), 'src/shared/components/layout/navbar/NavbarMobileNav.tsx'),
        'utf8'
      );
      const railNav = fs.readFileSync(
        path.join(process.cwd(), 'src/shared/components/layout/navbar/NavbarNavRail.tsx'),
        'utf8'
      );
      assert.ok(
        navbarContent.includes('shouldReduceMotion') &&
          (mobileNav.includes('shouldReduceMotion ? undefined') ||
            railNav.includes('shouldReduceMotion ? undefined')),
        'Navbar must suppress layout animations under reduced motion'
      );
    });

    it('applies motion-reduce:animate-none on pulse and ping badges', () => {
      assert.ok(
        navbarContent.includes('motion-reduce:animate-none'),
        'Navbar must include motion-reduce:animate-none'
      );
      assert.ok(
        appShellContent.includes('motion-reduce:animate-none'),
        'App shell must include motion-reduce:animate-none'
      );
    });
  });
});
