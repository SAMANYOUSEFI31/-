/** Wave G2 (ADR-052 §1): writing «روز سخت» of a goal step, and the replacement hint. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { HardDayEdit, HardDayField, hardDayIssue } from '../../src/features/goals/HardDayField.js';
import { ImplementationIntentionFields } from '../../src/features/goals/ImplementationIntentionFields.js';
import { HABIT_BANK } from '../../shared/data/habitBank.js';
import { hardDayMove } from '../../shared/engine/hardDay.js';
import { RETURN_MOVE_MAX_CHARS } from '../../shared/engine/returnMove.js';

describe('«روز سخت» field', () => {
  it('is optional, and a text past the return move limit is counted, not cut', () => {
    assert.equal(hardDayIssue(''), null);
    assert.equal(hardDayIssue('م'.repeat(RETURN_MOVE_MAX_CHARS)), null);
    assert.match(hardDayIssue('م'.repeat(RETURN_MOVE_MAX_CHARS + 1))!, /۱۲۱ از ۱۲۰ نویسه/);
    const long = 'م'.repeat(RETURN_MOVE_MAX_CHARS + 5);
    const html = renderToStaticMarkup(React.createElement(HardDayField, { id: 'x', value: long, onChange() {} }));
    assert.ok(html.includes(long));
    assert.doesNotMatch(html, /maxlength/i);
    assert.match(html, /aria-invalid="true"/);
  });

  it('an existing step gets it on the goal page', () => {
    const edit = (minimumVersion: string | null) =>
      renderToStaticMarkup(React.createElement(HardDayEdit, { habit: { id: 'h', minimumVersion }, onSave() {} }));
    assert.match(edit(null), /افزودن روز سخت/);
    assert.match(edit('یک صفحه'), /ویرایش روز سخت/);
    const page = fs.readFileSync(new URL('../../src/features/goals/GoalDetailView.tsx', import.meta.url), 'utf8');
    assert.match(page, /روز سخت: \{h\.minimumVersion\}/);
    assert.match(page, /goalIsOpen \? \(\s*<HardDayEdit/);
  });

  it('never appears on the battlefield tiles', () => {
    const tiles = fs.readFileSync(new URL('../../src/features/goals/GoalsTodayBlock.tsx', import.meta.url), 'utf8');
    assert.doesNotMatch(tiles, /minimumVersion|روز سخت/);
  });

  it('the compact step form says a replacement is needed for leaving something out', () => {
    const html = renderToStaticMarkup(
      React.createElement(ImplementationIntentionFields, { value: {}, onChange() {}, compact: true })
    );
    assert.match(html, /«نکنم» کافی نیست/);
  });

  it('every bank minimum fits a return move with its step name', () => {
    for (const item of HABIT_BANK) {
      assert.equal(
        hardDayMove({ title: item.titleFa, minimum: item.minimumFa }),
        `${item.titleFa}: ${item.minimumFa}`,
        item.id
      );
    }
  });
});
