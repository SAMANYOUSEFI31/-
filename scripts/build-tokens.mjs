#!/usr/bin/env node
/**
 * Design tokens build (ADR-033 §A1).
 *
 * design-system/tokens.json is the only source of design values. This script
 * generates design-system/tokens.css (and the copy inside pack-for-ai-studio/)
 * from it. Never edit the generated CSS by hand.
 *
 *   node scripts/build-tokens.mjs           write the CSS files
 *   node scripts/build-tokens.mjs --check   exit 1 if a CSS file or pack copy is out of date
 *
 * It also copies components/bundle.css and bundle.js into pack-for-ai-studio/ so the
 * portable pack can never drift from the source.
 *
 * Format (Claude Design "families" format): every family is
 * { tokens: [{ name, value, usage }], note }. Color values are per theme
 * ({ dark: '#hex' | '{alias}' }); an alias `{name}` becomes `var(--name)`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(root, 'design-system/tokens.json');
const OUTS = [
  path.join(root, 'design-system/tokens.css'),
  path.join(root, 'design-system/pack-for-ai-studio/tokens.css'),
];
const THEME = 'dark';
const FAMILY_ORDER = ['color', 'spacing', 'sizing', 'radius', 'border', 'shadow', 'layer', 'opacity', 'motion', 'layout', 'font'];

export function loadTokens(file = SRC) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

/** Resolve one token value to its CSS text. */
function cssValue(value) {
  const v = typeof value === 'object' && value !== null ? value[THEME] : value;
  if (typeof v !== 'string') throw new Error(`token value must be a string, got ${JSON.stringify(value)}`);
  return v.replace(/\{([a-z0-9.-]+)\}/gi, (_, ref) => `var(--${ref})`);
}

function cssName(name) {
  return name.replace(/\./g, '\\.');
}

// CSS variables can't be used in media conditions. Resolve the named thresholds at
// build time and keep the responsive values themselves as semantic aliases.
function responsiveCss(layout, names) {
  const thresholds = new Map(layout.tokens.filter(t => t.name.startsWith('breakpoint-')).map(t => [t.name, t.value]));
  const roles = layout.tokens.filter(t => t.at);
  for (const role of roles) {
    for (const [key, value] of Object.entries(role.at)) {
      if (!thresholds.has(key)) throw new Error(`unknown breakpoint ${key} on ${role.name}`);
      for (const [, alias] of value.matchAll(/\{([\w.-]+)\}/g)) {
        if (!names.has(alias)) throw new Error(`unknown alias ${alias} on ${role.name} at ${key}`);
      }
    }
  }
  const lines = [];
  const emit = (query, list, value) => {
    lines.push(`@media ${query}{:root{`);
    for (const role of list) lines.push(`--${cssName(role.name)}:${cssValue(value(role))};`);
    lines.push('}}');
  };
  for (const [key, width] of [...thresholds].sort((a, b) => parseFloat(a[1]) - parseFloat(b[1]))) {
    const changes = roles.filter(t => key in t.at);
    if (changes.length) emit(`(min-width:${width})`, changes, t => t.at[key]);
  }
  // Short touch landscape uses the smallest compact profile, even above md.
  const height = layout.tokens.find(t => t.name === 'layout-compact-landscape-max-height').value;
  emit(`(pointer:coarse) and (orientation:landscape) and (max-height:${height})`, roles, t => t.value);
  return lines;
}

export function buildCss(tokens) {
  const lines = [];
  lines.push('/* Bushido tokens (dark). GENERATED from tokens.json by scripts/build-tokens.mjs. Do not edit. */');
  for (const f of tokens.type.fonts) {
    lines.push(
      `@font-face{font-family:'${f.family}';src:url('${f.file}') format('woff2');font-weight:${f.weight};font-style:normal;font-display:swap}`
    );
  }
  lines.push(':root{color-scheme:dark;');
  const seen = new Set();
  for (const fam of FAMILY_ORDER) {
    const family = tokens[fam];
    if (!family) continue;
    for (const t of family.tokens) {
      if (seen.has(t.name)) throw new Error(`duplicate token name: ${t.name}`);
      seen.add(t.name);
      lines.push(`--${cssName(t.name)}:${cssValue(t.value)};`);
    }
  }
  for (const [k, v] of Object.entries(tokens.type.families)) {
    if (seen.has(`font-${k}`)) throw new Error(`duplicate token name: font-${k}`);
    lines.push(`--font-${k}:${v};`);
  }
  lines.push('}');
  lines.push(...responsiveCss(tokens.layout, seen));
  lines.push('html{font-family:var(--font-sans);background:var(--surface-page);color:var(--text-default)}');
  for (const g of tokens.type.groups) {
    for (const s of g.styles) {
      const family = s.family || g.family || 'sans';
      const extra = s.fontVariantNumeric ? `;font-variant-numeric:${s.fontVariantNumeric}` : '';
      lines.push(
        `.${s.name}{font-family:var(--font-${family});font-size:${s.fontSize};line-height:${s.lineHeight};font-weight:${s.fontWeight};letter-spacing:${s.letterSpacing || 0}${extra}}`
      );
    }
  }
  return `${lines.join('\n')}\n`;
}

/** Files copied verbatim into the portable pack (source → copy). */
const PACK_COPIES = [
  ['design-system/components/bundle.css', 'design-system/pack-for-ai-studio/bundle.css'],
  ['design-system/components/bundle.js', 'design-system/pack-for-ai-studio/bundle.js'],
];

function main() {
  const check = process.argv.includes('--check');
  const css = buildCss(loadTokens());
  const outputs = OUTS.map((out) => [out, css]);
  for (const [src, dst] of PACK_COPIES) outputs.push([path.join(root, dst), fs.readFileSync(path.join(root, src), 'utf8')]);
  let stale = 0;
  for (const [out, content] of outputs) {
    const rel = path.relative(root, out);
    const prev = fs.existsSync(out) ? fs.readFileSync(out, 'utf8') : '';
    if (prev === content) continue;
    if (check) {
      console.error(`tokens: ${rel} is out of date with its source (run npm run tokens:build)`);
      stale += 1;
    } else {
      fs.writeFileSync(out, content);
      console.log(`tokens: wrote ${rel}`);
    }
  }
  if (check && stale) process.exit(1);
  if (check) console.log('tokens: generated CSS and pack copies match their sources');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
