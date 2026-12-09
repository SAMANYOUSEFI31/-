import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

describe('Auth / Archives / Profile presentational splits (PR7)', () => {
  it('AuthModal composes login/register/forgot/secret panels', () => {
    const shell = fs.readFileSync(path.resolve(process.cwd(), 'src/features/auth/AuthModal.tsx'), 'utf8');
    for (const name of ['AuthLoginPanel', 'AuthRegisterPanel', 'AuthForgotPanel', 'AuthSecretDevPanel']) {
      assert.match(shell, new RegExp(`from '\\./components/${name}'`));
      assert.match(shell, new RegExp(`<${name}[\\s\\S]*?/>`));
      assert.ok(fs.existsSync(path.resolve(process.cwd(), `src/features/auth/components/${name}.tsx`)));
    }
    assert.ok(!shell.includes('حساب کاربری ندارید؟'));
  });

  it('ArchivesView composes verdict/logs/modals panels', () => {
    const shell = fs.readFileSync(path.resolve(process.cwd(), 'src/features/archives/ArchivesView.tsx'), 'utf8');
    for (const name of ['ArchivesVerdictPanel', 'ArchivesLogsPanel', 'ArchivesCycleModals']) {
      assert.match(shell, new RegExp(`from '\\./components/${name}'`));
      assert.match(shell, new RegExp(`<${name}[\\s\\S]*?/>`));
      assert.ok(fs.existsSync(path.resolve(process.cwd(), `src/features/archives/components/${name}.tsx`)));
    }
    assert.ok(!shell.includes('صدور حکم دادگاه'));
  });

  it('ProfileSettingsView composes account/settings/habits/support sections', () => {
    const shell = fs.readFileSync(
      path.resolve(process.cwd(), 'src/features/profile/ProfileSettingsView.tsx'),
      'utf8'
    );
    for (const name of [
      'ProfileAccountSection',
      'ProfileSystemSection',
      'ProfileHabitsSection',
      'ProfileSupportSection',
    ]) {
      assert.match(shell, new RegExp(`from '\\./components/${name}'`));
      assert.match(shell, new RegExp(`<${name}[\\s\\S]*?/>`));
      assert.ok(fs.existsSync(path.resolve(process.cwd(), `src/features/profile/components/${name}.tsx`)));
    }
    assert.ok(!shell.includes('id="guide-install-device-card"'));
  });
});
