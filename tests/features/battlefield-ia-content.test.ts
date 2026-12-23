import { describe, it } from 'node:test';
import { readBattlefieldSource } from '../contracts/battlefieldSource';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'path';

const root = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');

describe('Battlefield IA content (owner ذ)', () => {
  it('shows a Goals-tab link on both the empty and the filled today block, and no goal tree', () => {
    const src = read('src/features/goals/GoalsTodayBlock.tsx');
    // ADR-039: the empty block is one line with an inline link; the filled block keeps the
    // link in its section header. Both open the Goals tab.
    const opens = src.match(/id="battlefield-goals-today-open"/g) || [];
    assert.equal(opens.length, 2);
    assert.match(src, /همهٔ اهداف/);
    assert.doesNotMatch(src, /مدیریت اهداف/);
    assert.doesNotMatch(src, /parentId/);
    assert.doesNotMatch(src, /CreateGoal/);
  });

  it('does not mount a telemetry side panel or a notification banner on Battlefield', () => {
    const view = readBattlefieldSource();
    const shell = read('src/app/AppTabShell.tsx');
    assert.doesNotMatch(view, /sidePanel/);
    assert.doesNotMatch(shell, /sidePanel/);
    assert.doesNotMatch(view, /reminder|NotificationBanner|AppUpdateBanner/i);
  });

  it('keeps the last tab label «حساب» (ADR-048)', () => {
    const nav = read('src/shared/components/layout/Navbar.tsx');
    assert.match(nav, /id: 'profile', label: 'حساب'/);
  });
});
