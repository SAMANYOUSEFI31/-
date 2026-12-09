import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  isEditableKeyboardTarget,
  resolveAltDigitTabShortcut,
} from '../../src/shared/layout/appKeyboardShortcuts.ts';

const root = process.cwd();

describe('Keyboard shortcuts + Admin dual-pane (BA-24 PR5)', () => {
  it('resolves Alt+digit to canonical tabs and gates admin', () => {
    assert.equal(
      resolveAltDigitTabShortcut({ altKey: true, ctrlKey: false, metaKey: false, code: 'Digit1', key: '1' }),
      'battlefield'
    );
    assert.equal(
      resolveAltDigitTabShortcut({ altKey: true, ctrlKey: false, metaKey: false, code: 'Digit2', key: '2' }),
      'dashboard'
    );
    assert.equal(
      resolveAltDigitTabShortcut({ altKey: true, ctrlKey: false, metaKey: false, code: 'Digit3', key: '3' }),
      'profile'
    );
    assert.equal(
      resolveAltDigitTabShortcut({ altKey: true, ctrlKey: false, metaKey: false, code: 'Digit4', key: '4' }),
      'archives'
    );
    assert.equal(
      resolveAltDigitTabShortcut(
        { altKey: true, ctrlKey: false, metaKey: false, code: 'Digit0', key: '0' },
        { allowAdmin: true }
      ),
      'admin'
    );
    assert.equal(
      resolveAltDigitTabShortcut(
        { altKey: true, ctrlKey: false, metaKey: false, code: 'Digit0', key: '0' },
        { allowAdmin: false }
      ),
      null
    );
    assert.equal(
      resolveAltDigitTabShortcut({ altKey: false, ctrlKey: false, metaKey: false, code: 'Digit1', key: '1' }),
      null
    );
    assert.equal(
      resolveAltDigitTabShortcut({ altKey: true, ctrlKey: true, metaKey: false, code: 'Digit1', key: '1' }),
      null
    );
  });

  it('treats form fields as editable keyboard targets', () => {
    assert.equal(isEditableKeyboardTarget(null), false);
    assert.equal(
      isEditableKeyboardTarget({
        tagName: 'DIV',
        isContentEditable: false,
        closest: () => null,
      } as unknown as EventTarget),
      false
    );
    assert.equal(
      isEditableKeyboardTarget({
        tagName: 'INPUT',
        isContentEditable: false,
        closest: () => null,
      } as unknown as EventTarget),
      true
    );
    assert.equal(
      isEditableKeyboardTarget({
        tagName: 'DIV',
        isContentEditable: true,
        closest: () => null,
      } as unknown as EventTarget),
      true
    );
  });

  it('App wires useAppKeyboardShortcuts', () => {
    const app = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8');
    assert.match(app, /useAppKeyboardShortcuts/);
    assert.match(app, /allowAdmin/);
  });

  it('Admin users tab exposes expanded dual-pane master/detail', () => {
    const usersTab = fs.readFileSync(
      path.join(root, 'src/features/admin/components/AdminUsersTab.tsx'),
      'utf8'
    );
    const adminView = fs.readFileSync(
      path.join(root, 'src/features/admin/AdminView.tsx'),
      'utf8'
    );
    assert.match(usersTab, /admin-users-dual-pane/);
    assert.match(usersTab, /admin-users-list-pane/);
    assert.match(usersTab, /admin-users-detail-pane/);
    assert.match(usersTab, /useWindowSizeClass/);
    assert.match(usersTab, /sizeClass === 'expanded'/);
    assert.match(adminView, /layout-view-wide/);
    assert.doesNotMatch(adminView, /max-w-5xl mx-auto/);
  });
});
