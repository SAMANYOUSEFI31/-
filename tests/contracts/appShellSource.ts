import fs from 'node:fs';
import path from 'node:path';

/**
 * Source of the app shell: `src/App.tsx` plus the hooks and hosts it composes in `src/app/`.
 * Wiring checks read this instead of `App.tsx` alone, so moving code into an `src/app/` hook
 * does not hide it from them.
 */
export function readAppShellSource(root = process.cwd()): string {
  const appDir = path.join(root, 'src/app');
  const parts = [fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8')];
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(ts|tsx)$/.test(entry.name)) parts.push(fs.readFileSync(full, 'utf8'));
    }
  };
  walk(appDir);
  return parts.join('\n');
}
