import fs from 'node:fs';
import path from 'node:path';

/**
 * Source of the battlefield screen: `BattlefieldView.tsx` first, then the hooks and components
 * beside it. Wiring checks read this instead of the view alone, so moving code between these
 * files does not hide it from them.
 */
export function readBattlefieldSource(root = process.cwd()): string {
  const dir = path.join(root, 'src/features/battlefield');
  const list = (sub: string) =>
    fs
      .readdirSync(path.join(dir, sub))
      .filter((name) => /\.(ts|tsx)$/.test(name) && name !== 'BattlefieldView.tsx')
      .sort()
      .map((name) => path.join(dir, sub, name));
  return [path.join(dir, 'BattlefieldView.tsx'), ...list(''), ...list('components')]
    .map((file) => fs.readFileSync(file, 'utf8'))
    .join('\n');
}
