#!/usr/bin/env node
/**
 * Design-token integrity guard (ADR-033). Fails CI when the token system can drift again.
 *
 *  1. Generated CSS (design-system/tokens.css, pack copies) matches tokens.json.
 *  2. tokens.json integrity: every {alias} resolves, every color token says what it is for.
 *  3. Contrast matrix: every text/icon/border role passes WCAG on every surface and fill (0 failing).
 *  4. Product CSS (src/**.css) holds no raw color and never redefines a design-system token name.
 *  5. Every var(--x) used in src/ and in the DS component CSS resolves to a defined token.
 *  6. Deprecated tokens (warning-*) are not used by the product.
 *  7. Feature/design-system source has no hard-coded color literal or arbitrary color class.
 *  8. Every product role class used in src/ (surface-*, radius-*, bg-/text-/border-/icon-<intent>-*, entity-*,
 *     btn-contract-*, layer-*, …) is defined. Tailwind ignores unknown classes silently, so a renamed role
 *     would otherwise vanish from the UI with no error.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { loadTokens, colorTable, resolveColor, contrastMatrix } from './lib/design-tokens.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rel = (f) => path.relative(root, f).split(path.sep).join('/');
const errors = [];
const fail = (msg) => errors.push(msg);

function walk(dir, re, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name !== 'node_modules' && e.name !== 'dist') walk(full, re, out);
    } else if (re.test(e.name)) out.push(full);
  }
  return out;
}
const stripComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));

// 1. generated files in sync
const check = spawnSync(process.execPath, [path.join(root, 'scripts/build-tokens.mjs'), '--check'], { encoding: 'utf8' });
if (check.status !== 0) fail(`generated token files are stale:\n${check.stderr.trim()}`);

// 2. tokens.json integrity
const tokens = loadTokens();
const table = colorTable(tokens);
const allNames = new Set();
for (const [fam, family] of Object.entries(tokens)) {
  if (!family || !Array.isArray(family.tokens)) continue;
  for (const t of family.tokens) allNames.add(t.name);
}
for (const [fam, family] of Object.entries(tokens)) {
  if (!family || !Array.isArray(family.tokens)) continue;
  for (const t of family.tokens) {
    const raw = typeof t.value === 'object' && t.value ? Object.values(t.value).join(' ') : String(t.value);
    for (const m of raw.matchAll(/\{([a-z0-9.-]+)\}/gi)) {
      if (!allNames.has(m[1])) fail(`tokens.json ${fam}/${t.name}: alias {${m[1]}} does not exist`);
    }
    if (fam === 'color' && !(t.usage && t.usage.trim())) fail(`tokens.json color/${t.name}: missing usage`);
  }
}
for (const name of table.keys()) {
  try { resolveColor(table, name); } catch (e) { fail(`tokens.json color/${name}: ${e.message}`); }
}

// 3. contrast
const failing = contrastMatrix(tokens).filter((r) => !r.pass);
for (const r of failing) fail(`contrast ${r.fg} on ${r.bg}: ${r.ratio.toFixed(2)} < ${r.min}`);

// 4. product CSS: no raw colors, no DS name redefinition
const dsCss = fs.readFileSync(path.join(root, 'design-system/tokens.css'), 'utf8');
const dsDefined = new Set([...dsCss.matchAll(/(?:^|[;{\s])--([\w\\.-]+)\s*:/g)].map((m) => m[1].replace(/\\/g, '')));
const RAW_COLOR = /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab|lab|lch|color)\(/;
const productCss = walk(path.join(root, 'src'), /\.css$/).filter((f) => !rel(f).startsWith('src/design-system/'));
const productDefined = new Set();
for (const f of productCss) {
  const css = stripComments(fs.readFileSync(f, 'utf8'));
  css.split('\n').forEach((line, i) => {
    if (RAW_COLOR.test(line)) fail(`${rel(f)}:${i + 1}: raw color in product CSS (use a DS role token): ${line.trim()}`);
  });
  for (const m of css.matchAll(/(?:^|[;{\s])--([\w-]+)\s*:/g)) {
    if (dsDefined.has(m[1])) fail(`${rel(f)}: redefines design-system token --${m[1]} (change tokens.json instead)`);
    productDefined.add(m[1]);
  }
}

// 5. every var(--x) resolves
const codeFiles = [
  ...walk(path.join(root, 'src'), /\.(tsx?|css)$/),
  path.join(root, 'design-system/components/bundle.css'),
];
const runtimeDefined = new Set();
for (const f of codeFiles) {
  const s = fs.readFileSync(f, 'utf8');
  for (const m of s.matchAll(/['"`]--([\w-]+)['"`]\s*[:,]/g)) runtimeDefined.add(m[1]); // style={{'--x': v}}, setProperty('--x', v)
  for (const m of s.matchAll(/(?:^|[;{\s])--([\w-]+)\s*:/g)) runtimeDefined.add(m[1]);
  for (const m of s.matchAll(/\[--([\w-]+):/g)) runtimeDefined.add(m[1]); // Tailwind [--x:value]
}
const isDefined = (n) => dsDefined.has(n) || productDefined.has(n) || runtimeDefined.has(n) || n.startsWith('tw-');
for (const f of codeFiles) {
  const raw = fs.readFileSync(f, 'utf8');
  const s = f.endsWith('.css') ? raw.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' ')) : raw;
  s.split('\n').forEach((line, i) => {
    // var(--x, fallback) is a component's local knob (e.g. --spec-col); only bare var(--x) must resolve.
    for (const m of line.matchAll(/var\(--([\w-]+)\s*\)/g)) {
      if (!isDefined(m[1])) fail(`${rel(f)}:${i + 1}: var(--${m[1]}) is not a defined token`);
    }
  });
}

// 6. deprecated tokens unused by the product
const DEPRECATED = /(?:--|(?<![\w-]))(?:bg|text|icon|border)-(?:on-)?warning\b/;
for (const f of walk(path.join(root, 'src'), /\.(tsx?|css)$/)) {
  if (rel(f).startsWith('src/design-system/')) continue;
  fs.readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
    if (DEPRECATED.test(line)) fail(`${rel(f)}:${i + 1}: deprecated warning token (use danger or info, ADR-033)`);
  });
}

// 7. hard-coded color literals / arbitrary color classes in source (stroke-[2.5] etc. are widths, not colors)
const COLOR_LITERAL = /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(|\boklch\(/;
const ARBITRARY_COLOR = /(?<![\w-])(?:bg|text|border|from|to|via|ring|outline|fill|stroke|accent|divide|decoration|shadow)-\[(?!var\()(?![\d.]+(?:px|rem)?\])[^\]]+\]/;
for (const f of walk(path.join(root, 'src'), /\.(tsx?|jsx?)$/)) {
  fs.readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
    const t = line.trim();
    if (t.startsWith('//') || t.startsWith('*') || t.startsWith('/*')) return;
    const code = line.replace(/href=["'][^"']*["']/g, '').replace(/\/\/.*$/, '');
    if (COLOR_LITERAL.test(code)) fail(`${rel(f)}:${i + 1}: hard-coded color literal: ${t.slice(0, 120)}`);
    if (ARBITRARY_COLOR.test(code)) fail(`${rel(f)}:${i + 1}: arbitrary color class: ${t.slice(0, 120)}`);
  });
}

// 8. product role classes must be defined
const classCss = [
  'src/styles/tokens.css',
  'src/index.css',
  'src/shared/components/layout/layoutPrimitives.css',
  'design-system/components/bundle.css',
  'design-system/tokens.css',
].map((f) => fs.readFileSync(path.join(root, f), 'utf8')).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
const definedClasses = new Set();
for (const m of classCss.matchAll(/\.((?:[a-zA-Z_-]|\\:)(?:[\w-]|\\:)*)/g)) definedClasses.add(m[1].replace(/\\/g, ''));
const utilities = new Set([...classCss.matchAll(/@utility\s+([\w-]+)/g)].map((m) => m[1]));
const ROLE_CLASS = /(?<![\w:\[-])((?:[a-z-]+:)*)((?:bg|text|border|icon|fill|divide)-(?:brand|danger|success|info|reward|streak|resolved|warning|neutral|role|canvas|surface|card|accent|alert|obsidian|elevated|inner)(?:-[\w-]+)?|(?:surface|radius|entity|btn-contract|focus-ring|layer)-[\w-]+|option-contract|card-link-contract|row-contract|shadow-(?:raised|overlay|subtle|card|dropdown|tactical|elevated)|border-(?:standard|subtle|strong|default))(\/[\d.]+)?(?![\w-])/g;
for (const f of walk(path.join(root, 'src'), /\.tsx?$/)) {
  if (rel(f).startsWith('src/design-system/')) continue;
  fs.readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
    if (!/className|class=|['"`]/.test(line)) return;
    for (const m of line.matchAll(ROLE_CLASS)) {
      const variants = m[1];
      const base = m[2];
      // A product role class is a plain CSS rule, not a Tailwind color: «border-standard/40» is undefined
      // and falls back to currentColor (a white border on dark).
      if (m[3]) { fail(`${rel(f)}:${i + 1}: "${base}${m[3]}" — opacity modifiers do not exist on role classes`); continue; }
      if (/^layer-(?:base|raised|sticky|dropdown|scrim|dialog|popover|toast|tooltip|skip-link)$/.test(base) && utilities.has(base)) continue;
      if (/^(?:radius|layer|shadow)-[\w-]+$/.test(base) && line.includes(`--${base}`)) continue; // var(--radius-x) etc.
      if (!definedClasses.has(base) && !utilities.has(base)) {
        fail(`${rel(f)}:${i + 1}: class "${base}" is not defined by the design system or product layer`);
        continue;
      }
      if (variants && /(?:^|:)(?:group-hover|hover|active):$/.test(variants) && !utilities.has(base)) {
        const v = variants.replace(/:$/, '').split(':').pop();
        if (!definedClasses.has(`${v}:${base}`)) fail(`${rel(f)}:${i + 1}: "${v}:${base}" has no definition (product role classes need an explicit ${v} rule)`);
      }
    }
  });
}

if (errors.length) {
  console.error(`lint-design-tokens: ${errors.length} problem(s)\n`);
  for (const e of errors) console.error(`  ✗ ${e}`);
  process.exit(1);
}
console.log('lint-design-tokens: OK (generated CSS in sync, aliases resolve, contrast 0 failing, product CSS clean, all var() defined)');
