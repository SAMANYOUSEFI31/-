/**
 * P1 — definite fixes of the page layer (docs/design/page-architecture.md §6 basket 1, ADR-026).
 * Each block pins one class of defect so it cannot silently return.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { defaultCycleStartDate } from '../../src/utils/cycleValidation.js';
import { applyCycleSettings } from '../../src/features/dashboard/cycleSettings.js';
import { isModalTopmost, pushModal, removeModal } from '../../src/shared/hooks/modalStack.js';
import type { Cycle } from '../../src/types.js';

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

const UI_DIRS = ['src/features', 'src/shared', 'src/engine', 'src/data', 'src/config'];

describe('P1-1 glossary: one concept, one name (ADR-026 §1)', () => {
  const banned: Array<[RegExp, string]> = [
    [/رکن|ارکان/, 'پایه'],
    [/فونداسیون/, 'پایه'],
    [/(?<![A-Za-z])Mastery(?![A-Za-z])/, 'کمال تعهد'],
    [/ماموریت ویژه(ٔ)? ?(روز|چرخه)(?!انه)/, 'ماموریت ویژه'],
    [/زنجیره(ٔ)? خالص|زنجیره فعال/, 'زنجیرهٔ کل / زنجیرهٔ این چرخه'],
    [/هدف (همین |این )?چرخه/, 'معنای چرخه'],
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
  it('global (inherited) streak = «زنجیرهٔ کل», in-cycle streak = «زنجیرهٔ این چرخه»', () => {
    assert.match(read('src/features/dashboard/CycleDashboardView.tsx'), /زنجیرهٔ کل/);
    assert.match(read('src/features/dashboard/components/DashboardOverviewTab.tsx'), /زنجیرهٔ این چرخه/);
  });

  it('header flame (pureStreak) is labelled for assistive tech', () => {
    const src = read('src/shared/components/layout/navbar/NavbarStatusControls.tsx');
    assert.match(src, /aria-label=\{?[`'"]زنجیرهٔ این چرخه/);
  });
});

describe('P1-3 habit matrix: no percentage without a closed day (ADR-023 §5)', () => {
  it('rates are gated by metrics.evaluatedDays, not by raw log count', () => {
    const src = read('src/shared/components/charts/HabitFidelityMatrix.tsx');
    assert.match(src, /evaluatedDays/);
    assert.match(src, /hasData \?/);
  });
});

describe('P1-4 battlefield density: one statement per state', () => {
  it('standard-day number and mission heading are stated once', () => {
    const src = stripComments(read('src/features/battlefield/BattlefieldView.tsx'));
    const count = (re: RegExp) => (src.match(re) || []).length;
    assert.equal(count(/روز استاندارد \(/g), 0, 'helper must not repeat «روز استاندارد (۸ از ۱۰)»');
    assert.equal(count(/>ماموریت ویژه</g), 1, 'mission heading once');
  });
});

describe('P1-5 swipe hint disappears after any day change', () => {
  it('arrow navigation also dismisses the hint', () => {
    const src = read('src/features/battlefield/BattlefieldView.tsx');
    const nav = src.slice(src.indexOf('const navigateDate'), src.indexOf('const navigateDate') + 600);
    assert.match(nav, /dismissSwipeHint\(\)/);
  });
});

describe('P1-6 cycle settings (ADR-026 §2)', () => {
  const cycle = {
    id: 'c1',
    title: 'چرخهٔ بهار',
    startDate: '2026-12-01',
    endDate: '2027-02-28',
    targetTheme: 'سلامت بدن',
    customHabitTitle: 'مدیتیشن',
    customHabitSubtitle: '۱۰ دقیقه',
    customHabitBankId: 'bank-med',
  } as unknown as Cycle;

  it('trims fields and keeps bank provenance when the title is unchanged', () => {
    const next = applyCycleSettings(cycle, {
      title: '  چرخهٔ بهار ',
      targetTheme: ' سلامت بدن و ذهن ',
      customHabitTitle: 'مدیتیشن',
      customHabitSubtitle: ' ۱۵ دقیقه ',
    });
    assert.equal(next.title, 'چرخهٔ بهار');
    assert.equal(next.targetTheme, 'سلامت بدن و ذهن');
    assert.equal(next.customHabitSubtitle, '۱۵ دقیقه');
    assert.equal(next.customHabitBankId, 'bank-med');
  });

  it('manual rename of the fifth habit clears bank provenance', () => {
    const next = applyCycleSettings(cycle, {
      title: cycle.title,
      targetTheme: cycle.targetTheme || '',
      customHabitTitle: 'تمرین زبان',
      customHabitSubtitle: '',
    });
    assert.equal(next.customHabitTitle, 'تمرین زبان');
    assert.equal(next.customHabitSubtitle, undefined);
    assert.equal(next.customHabitBankId, null);
  });

  it('empty title falls back to the current title (never saves an empty name)', () => {
    const next = applyCycleSettings(cycle, {
      title: '   ',
      targetTheme: cycle.targetTheme || '',
      customHabitTitle: 'مدیتیشن',
      customHabitSubtitle: '۱۰ دقیقه',
    });
    assert.equal(next.title, 'چرخهٔ بهار');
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

describe('P1-8 the fifth-habit editor lives in cycle settings only', () => {
  it('guide tab keeps explanation + link, no editor', () => {
    const src = read('src/features/profile/components/ProfileHabitsSection.tsx');
    assert.doesNotMatch(src, /CustomHabitFields/);
    assert.doesNotMatch(src, /ذخیره عادت پنجم/);
    assert.match(src, /onOpenCycleSettings/);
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
    ({ id: 'a', title: 'چرخهٔ فعال', startDate: '2026-12-01', endDate: '2027-02-28', isArchived: false, ...over }) as unknown as Cycle;

  it('no active cycle → logical today', () => {
    assert.equal(defaultCycleStartDate([], '2026-12-10', 90), '2026-12-10');
  });

  it('active cycle covering today → day after its end', () => {
    assert.equal(defaultCycleStartDate([active({})], '2026-12-10', 90), '2027-03-01');
  });

  it('archived and sample cycles do not push the date', () => {
    assert.equal(defaultCycleStartDate([active({ isArchived: true })], '2026-12-10', 90), '2026-12-10');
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
  it('header «+ چرخهٔ تازه» does not pre-judge length', () => {
    const src = read('src/shared/components/layout/Navbar.tsx');
    assert.doesNotMatch(src, /تعریف چرخه جدید ۹۰ روزه/);
    assert.match(src, /چرخهٔ تازه/);
  });

  it('More: goals shortcut without explanatory caption', () => {
    assert.doesNotMatch(read('src/features/profile/ProfileSettingsView.tsx'), /میانبر؛ مقصد اصلی در نوار پایین است/);
  });

  it('support makes no response-time promise', () => {
    assert.doesNotMatch(read('src/features/profile/components/ProfileSupportSection.tsx'), /ساعت کاری/);
  });

  it('cycle history is reachable from More and Command', () => {
    assert.match(read('src/features/profile/ProfileSettingsView.tsx'), /سوابق چرخه‌ها/);
    assert.match(read('src/features/dashboard/CycleDashboardView.tsx'), /همهٔ چرخه‌ها/);
  });
});

describe('P1 same-class sweep: sample detection has one base', () => {
  it('no copied «(نمونه)» / cycle-1 heuristic outside sampleData.ts', () => {
    for (const file of ['src/utils/cycleValidation.ts', 'src/app/useAppModalWiring.ts', 'src/features/cycles/CreateCycleModal.tsx', 'src/App.tsx']) {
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
