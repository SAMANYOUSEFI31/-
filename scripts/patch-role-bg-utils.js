/**
 * HISTORICAL one-off (finding 7 / D3).
 *
 * Originally lived at repo-root `patch.js`. It tried to append `.bg-role-primary`
 * / `.bg-role-secondary` next to `.text-role-primary` in `src/styles/tokens.css`.
 *
 * Why relocated (not deleted): keep archaeology for "what was this file?" without
 * implying it is part of build/CI. Do NOT run during normal development — role
 * utilities belong in the design-token source of truth (`DESIGN_SYSTEM.md` /
 * `tokens.css`), not a destructive string replace.
 *
 * Confirmed: `bushido_local_db.json` remains git-ignored (see `.gitignore`).
 */
const fs = require('fs');
let css = fs.readFileSync('src/styles/tokens.css', 'utf8');
css = css.replace(
  '.text-role-primary {\n  color: var(--color-text-primary) !important;\n}',
  '.text-role-primary {\n  color: var(--color-text-primary) !important;\n}\n\n.bg-role-primary {\n  background-color: var(--color-text-primary) !important;\n}\n\n.bg-role-secondary {\n  background-color: var(--color-text-secondary) !important;\n}'
);
fs.writeFileSync('src/styles/tokens.css', css);
