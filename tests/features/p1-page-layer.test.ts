/**
 * P1 — definite fixes of the page layer (docs/design/page-architecture.md §6 basket 1, ADR-026).
 * Each block pins one class of defect so it cannot silently return.
 */
import { describe, it } from 'node:test';
import { readBattlefieldSource } from '../contracts/battlefieldSource';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { defaultCycleStartDate } from '../../shared/engine/cycleValidation.js';
import { applyCycleSettings } from '../../src/features/dashboard/cycleSettings.js';
import { isModalTopmost, pushModal, removeModal } from '../../src/shared/hooks/modalStack.js';
import { addDaysToDate } from '../../shared/utils/dateUtils.js';
import type { Cycle } from '../../shared/types.js';

const root = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');

/** Strip // and /* *\/ comments (incl. JSX {/* *\/}) so only shipped text is scanned. */
function stripComments(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
}

function listSources(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const rel = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listSources(rel));
    else if (/\.(tsx?|ts)$/.test(entry.name)) out.push(rel);
  }
  return out;
}

const UI_DIRS = ['src/features', 'src/shared', 'shared/engine', 'src/data', 'shared/config'];

describe('P1-1 glossary: one concept, one name (ADR-026 §1)', () => {
  const banned: Array<[RegExp, string]> = [
    [/رکن|ارکان/, 'پایه'],
    [/فونداسیون/, 'پایه'],
    [/(?<![A-Za-z])Mastery(?![A-Za-z])/, 'کمال تعهد'],
    [/ماموریت ویژه(ٔ)? ?(روز|فصل)(?!انه)/, 'ماموریت ویژه'],
    [/زنجیره(ٔ)? خالص|زنجیره فعال/, 'زنجیرهٔ کل / زنجیرهٔ این فصل'],
    [/هدف (همین |این )?فصل/, 'معنای فصل'],
  ];

  it('no banned synonym appears in shipped UI text', () => {
    const hits: string[] = [];
    for (const file of UI_DIRS.flatMap(listSources)) {
      const text = stripComments(read(file));
      for (const [re, use] of banned) {
        const m = text.match(re);
        if (m) hits.push(`${file}: «${m[0]}» → ${use}`);
      }
    }
    assert.deepEqual(hits, []);
  });
});

describe('P1-2 two streaks carry their scope in their name', () => {
  it('global (inherited) streak = «زنجیرهٔ کل», in-cycle streak = «زنجیرهٔ این فصل»', () => {
    assert.match(read('src/features/dashboard/CycleDashboardView.tsx'), /زنجیرهٔ کل/);
    assert.match(read('src/features/dashboard/CycleDashboardView.tsx'), /زنجیرهٔ این فصل/);
  });

  it('header flame (pureStreak) is labelled for assistive tech', () => {
    const src = read('src/shared/components/layout/navbar/NavbarStatusControls.tsx');
    assert.match(src, /aria-label=\{?[`'"]زنجیرهٔ این فصل/);
  });
});

describe('P1-3 habit matrix: no percentage without a closed day (ADR-023 §5)', () => {
  it('rates are gated by metrics.evaluatedDays, not by raw log count', () => {
    const src = read('src/features/dashboard/CycleDashboardView.tsx');
    assert.match(src, /const closedDays = metrics\.eligibleDaysCount/);
    assert.match(src, /closedDays === 0 \?/);
  });
});

describe('P1-4 battlefield density: one statement per state', () => {
  it('the standard-day rule is stated once and there is no separate mission heading', () => {
    const src = stripComments(readBattlefieldSource());
    const count = (re: RegExp) => (src.match(re) || []).length;
    assert.equal(count(/روز استاندارد \(/g), 0, 'helper must not repeat «روز استاندارد (…)»');
    assert.equal(count(/= روز استاندارد/g), 1, 'standard-day rule once');
    assert.equal(count(/ماموریت ویژه/g), 0, 'no special-mission heading (ADR-038)');
  });
});

describe('P1-5 → ADR-030 §8 swipe hint removed', () => {
  it('the day swipe stays a silent shortcut; no on-screen hint row', () => {
    const src = readBattlefieldSource();
    assert.doesNotMatch(src, /battlefield-swipe-hint/);
    assert.doesNotMatch(src, /صفحه را به چپ یا راست بکشید/);
  });
});

describe('P1-6 cycle settings (ADR-026 §2)', () => {
  const cycle = {
    id: 'c1',
    title: 'فصل بهار',
    startDate: '2026-12-01',
    endDate: '2027-02-28',
    targetTheme: 'سلامت بدن',
  } as unknown as Cycle;

  it('trims the meaning and the title; the settings hold no fifth habit (ADR-038)', () => {
    const next = applyCycleSettings(cycle, {
      title: '  فصل بهار ',
      targetTheme: ' سلامت بدن و ذهن ',
    });
    assert.equal(next.title, 'فصل بهار');
    assert.equal(next.targetTheme, 'سلامت بدن و ذهن');
    assert.equal('customHabitTitle' in next, false);
    assert.doesNotMatch(read('src/features/dashboard/CycleSettingsSheet.tsx'), /customHabit|عادت پنجم|HabitBankPicker/);
  });

  it('empty title falls back to the current title (never saves an empty name)', () => {
    const next = applyCycleSettings(cycle, {
      title: '   ',
      targetTheme: cycle.targetTheme || '',
    });
    assert.equal(next.title, 'فصل بهار');
  });

  it('the sheet saves through onUpdateCycle and offers Undo', () => {
    const src = read('src/features/dashboard/CycleSettingsSheet.tsx');
    assert.match(src, /applyCycleSettings/);
    assert.match(src, /onUpdateCycle\(/);
    assert.match(src, /بازگردانی/);
  });

  it('Command header opens the sheet', () => {
    assert.match(read('src/features/dashboard/CycleDashboardView.tsx'), /onOpenCycleSettings/);
  });
});

describe('P1-7 weekly «تنظیم مسیر» lands on cycle settings, not the archive', () => {
  it('onOpenCycleSettings never navigates to archives', () => {
    const app = read('src/App.tsx');
    assert.doesNotMatch(app, /onOpenCycleSettings=\{\(\) => navigateTab\('archives'\)\}/);
    assert.match(app, /setIsCycleSettingsOpen\(true\)/);
  });
});

describe('P1-8 → ADR-038 no fifth-habit editor anywhere', () => {
  it('the guide tab explains the four pillars and today\'s mission, with no editor or link to one', () => {
    const src = read('src/features/profile/components/ProfileHabitsSection.tsx');
    assert.doesNotMatch(src, /CustomHabitFields|عادت پنجم|onOpenCycleSettings/);
    assert.match(src, /guide-daily-mission-card/);
  });
});

describe('P1-9 one create-cycle form (One Base)', () => {
  it('archives opens the shared CreateCycleModal; no second form', () => {
    assert.doesNotMatch(read('src/features/archives/components/ArchivesCycleModals.tsx'), /handleCreateCycleSubmit/);
    assert.doesNotMatch(read('src/features/archives/ArchivesView.tsx'), /handleCreateCycleSubmit/);
  });
});

describe('P1-10 default start date never collides with an active cycle', () => {
  const active = (over: Partial<Cycle>): Cycle =>
    ({ id: 'a', title: 'فصل فعال', startDate: '2026-12-01', endDate: '2027-02-28', isArchived: false, ...over }) as unknown as Cycle;

  it('no active cycle → logical today', () => {
    assert.equal(defaultCycleStartDate([], '2026-12-10', 90), '2026-12-10');
  });

  it('active cycle covering today → day after its end', () => {
    assert.equal(defaultCycleStartDate([active({})], '2026-12-10', 90), '2027-03-01');
  });

  it('the sample does not push the date; an archived season does (it owns its days)', () => {
    assert.equal(defaultCycleStartDate([active({ isArchived: true })], '2026-12-10', 90), addDaysToDate(active({}).endDate, 1));
    assert.equal(defaultCycleStartDate([active({ id: 'cycle-1' })], '2026-12-10', 90), '2026-12-10');
  });

  it('chained planned cycles → after the last one', () => {
    const next = active({ id: 'b', startDate: '2027-03-01', endDate: '2027-03-30' });
    assert.equal(defaultCycleStartDate([active({}), next], '2026-12-10', 30), '2027-03-31');
  });

  it('CreateCycleModal uses it', () => {
    assert.match(read('src/features/cycles/CreateCycleModal.tsx'), /defaultCycleStartDate\(/);
  });
});

describe('P1-11/12/13/14 labels keep their promise', () => {
  it('header «+ فصل تازه» does not pre-judge length', () => {
    const src = read('src/shared/components/layout/Navbar.tsx');
    assert.doesNotMatch(src, /تعریف فصل جدید ۹۰ روزه/);
    assert.match(src, /فصل تازه/);
  });

  it('More: goals shortcut without explanatory caption', () => {
    assert.doesNotMatch(read('src/features/profile/ProfileSettingsView.tsx'), /میانبر؛ مقصد اصلی در نوار پایین است/);
  });

  it('support makes no response-time promise', () => {
    assert.doesNotMatch(read('src/features/profile/components/ProfileSupportSection.tsx'), /ساعت کاری/);
  });

  it('cycle history is reachable from More and Command', () => {
    assert.match(read('src/features/profile/ProfileSettingsView.tsx'), /سوابق فصل‌ها/);
    assert.match(read('src/features/dashboard/CycleDashboardView.tsx'), /سوابق فصل‌ها/);
  });
});

describe('P1 same-class sweep: sample detection has one base', () => {
  it('no copied «(نمونه)» / cycle-1 heuristic outside sampleData.ts', () => {
    for (const file of ['shared/engine/cycleValidation.ts', 'src/app/useAppModalWiring.ts', 'src/features/cycles/CreateCycleModal.tsx', 'src/App.tsx']) {
      const src = stripComments(read(file));
      assert.doesNotMatch(src, /'\(نمونه\)'|'cycle-1'/, file);
    }
  });
});

describe('P1 same-class sweep: Escape closes only the topmost layer', () => {
  it('modal stack tracks the topmost token', () => {
    const a = Symbol('outer');
    const b = Symbol('inner');
    pushModal(a);
    pushModal(b);
    assert.equal(isModalTopmost(a), false);
    assert.equal(isModalTopmost(b), true);
    removeModal(b);
    assert.equal(isModalTopmost(a), true);
    removeModal(a);
  });

  it('useModalAccessibility consults the stack before handling Escape', () => {
    const src = read('src/shared/hooks/useModalAccessibility.ts');
    assert.match(src, /isModalTopmost\(/);
  });
});

describe('P1 same-class sweep: app feedback is actually shown (toasts)', () => {
  it('App renders the toast stack it writes to', () => {
    const app = read('src/App.tsx');
    assert.match(app, /<Toast\s/);
  });

  it('durations respect the floor: ≥5s, ≥10s with an action (Undo)', async () => {
    const { resolveToastDuration, remainingAfterPause } = await import(
      '../../src/shared/components/feedback/toastTiming.js'
    );
    assert.equal(resolveToastDuration(2500, false), 5000);
    assert.equal(resolveToastDuration(2500, true), 10000);
    assert.equal(resolveToastDuration(12000, true), 12000);
    assert.equal(remainingAfterPause(10000, 1000, 4000), 7000);
    assert.equal(remainingAfterPause(1000, 0, 5000), 0);
  });

  it('toast pauses on hover/focus/touch and hidden tab', () => {
    const src = read('src/shared/components/feedback/Toast.tsx');
    assert.match(src, /onPointerEnter/);
    assert.match(src, /onFocus/);
    assert.match(src, /visibilitychange/);
  });
});
