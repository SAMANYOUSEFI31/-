import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

describe('AdminView presentational tab split (PR6)', () => {
  const root = process.cwd();
  const adminViewPath = path.resolve(root, 'src/features/admin/AdminView.tsx');
  const tabFiles = [
    'src/features/admin/components/AdminAnalyticsTab.tsx',
    'src/features/admin/components/AdminUsersTab.tsx',
    'src/features/admin/components/AdminSubscriptionsTab.tsx',
  ].map((rel) => path.resolve(root, rel));

  it('keeps AdminView as a composer that mounts the three tab modules', () => {
    assert.ok(fs.existsSync(adminViewPath), 'AdminView.tsx must exist');
    const src = fs.readFileSync(adminViewPath, 'utf8');

    assert.match(src, /from '\.\/components\/AdminAnalyticsTab'/);
    assert.match(src, /from '\.\/components\/AdminUsersTab'/);
    assert.match(src, /from '\.\/components\/AdminSubscriptionsTab'/);

    assert.match(src, /<AdminAnalyticsTab[\s\S]*?\/>/);
    assert.match(src, /<AdminUsersTab[\s\S]*?\/>/);
    assert.match(src, /<AdminSubscriptionsTab[\s\S]*?\/>/);

    // Tab bodies should not remain inlined as giant JSX blocks
    assert.equal(src.includes('دیدگاه کلان رشد، سلامت محصول و درآمد'), false);
    assert.equal(src.includes('ایجاد حساب کاربری آزمایشی و تست چندکاربره'), false);
    assert.equal(src.includes('مجموع درآمد واریزی'), false);
  });

  it('exports presentational tab components with behavior-preserving root wrappers', () => {
    for (const filePath of tabFiles) {
      assert.ok(fs.existsSync(filePath), `missing ${path.relative(root, filePath)}`);
      const src = fs.readFileSync(filePath, 'utf8');
      assert.match(src, /export const Admin\w+Tab/);
      assert.match(src, /space-y-4 animate-in fade-in duration-200/);
    }
  });
});
