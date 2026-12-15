/**
 * Pure helpers over design-system/tokens.json (ADR-033 §A5).
 * Resolves aliases, composites translucent colors, and computes the WCAG 2.x
 * contrast matrix and OKLab hue distances that the DS documents and CI enforces.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const TOKENS_PATH = path.join(root, 'design-system/tokens.json');

export function loadTokens() {
  return JSON.parse(fs.readFileSync(TOKENS_PATH, 'utf8'));
}

/** Map of color token name → raw value ('#hex' | 'rgba(...)' | '{alias}'). */
export function colorTable(tokens, theme = 'dark') {
  const table = new Map();
  for (const t of tokens.color.tokens) table.set(t.name, typeof t.value === 'object' ? t.value[theme] : t.value);
  return table;
}

/** Resolve a color token to { r, g, b, a } (0–255, alpha 0–1). */
export function resolveColor(table, name, depth = 0) {
  if (depth > 10) throw new Error(`alias cycle at ${name}`);
  const raw = table.get(name);
  if (raw === undefined) throw new Error(`unknown color token: ${name}`);
  const alias = /^\{([a-z0-9.-]+)\}$/i.exec(raw);
  if (alias) return resolveColor(table, alias[1], depth + 1);
  return parseColor(raw);
}

export function parseColor(raw) {
  const hex = /^#([0-9a-f]{6})$/i.exec(raw);
  if (hex) {
    const n = parseInt(hex[1], 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, a: 1 };
  }
  const rgba = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/i.exec(raw);
  if (rgba) return { r: +rgba[1], g: +rgba[2], b: +rgba[3], a: rgba[4] === undefined ? 1 : +rgba[4] };
  throw new Error(`unsupported color: ${raw}`);
}

/** Paint `top` over an opaque `bottom`. */
export function over(top, bottom) {
  const a = top.a;
  return {
    r: top.r * a + bottom.r * (1 - a),
    g: top.g * a + bottom.g * (1 - a),
    b: top.b * a + bottom.b * (1 - a),
    a: 1,
  };
}

const lin = (c) => {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};

export function luminance(c) {
  return 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
}

export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

export function oklab(c) {
  const [r, g, b] = [lin(c.r), lin(c.g), lin(c.b)];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** OKLab Euclidean distance × 100 (≈2 is the just-noticeable difference). */
export function hueDistance(a, b) {
  const [x, y] = [oklab(a), oklab(b)];
  return 100 * Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
}

export const SURFACES = ['surface-page', 'surface-raised', 'surface-nested', 'surface-overlay'];
export const FILLS = ['bg-neutral-subtle', 'bg-neutral-subtle-hover', 'bg-selected', 'bg-input', 'interaction-hover'];

/** Every opaque background a foreground token can sit on. */
export function backgrounds(table) {
  const out = [];
  for (const s of SURFACES) {
    if (!table.has(s)) continue;
    const base = resolveColor(table, s);
    out.push({ name: s, color: base });
    for (const f of FILLS) out.push({ name: `${f}/${s}`, color: over(resolveColor(table, f), base) });
  }
  return out;
}

export const INTENTS = ['brand', 'danger', 'success', 'info', 'reward', 'streak', 'resolved'];

/** Foreground tokens with their required minimum ratio. */
export function foregroundRules(table) {
  const rules = [];
  const add = (name, min) => table.has(name) && rules.push({ name, min });
  ['text-default', 'text-subtle', 'text-subtlest', 'text-link'].forEach((n) => add(n, 4.5));
  INTENTS.forEach((i) => add(`text-${i}`, 4.5));
  ['icon-default', 'icon-subtle'].forEach((n) => add(n, 3));
  INTENTS.forEach((i) => add(`icon-${i}`, 3));
  ['border-input', 'border-focus', 'border-selected'].forEach((n) => add(n, 3));
  INTENTS.forEach((i) => add(`border-${i}`, 3));
  return rules;
}

/**
 * Full contrast matrix. Returns rows { fg, bg, ratio, min, pass }.
 * Includes: every foreground on every background; every intent text/icon on
 * its own subtle fill over each surface; every text-on-* on its bold fill states.
 */
export function contrastMatrix(tokens) {
  const table = colorTable(tokens);
  const bgs = backgrounds(table);
  const rows = [];
  for (const rule of foregroundRules(table)) {
    const fgRaw = resolveColor(table, rule.name);
    for (const bg of bgs) {
      const fg = over(fgRaw, bg.color);
      const ratio = contrast(fg, bg.color);
      rows.push({ fg: rule.name, bg: bg.name, ratio, min: rule.min, pass: ratio >= rule.min - 1e-9 });
    }
  }
  for (const intent of INTENTS) {
    const subtle = `bg-${intent}-subtle`;
    if (!table.has(subtle)) continue;
    for (const s of SURFACES) {
      if (!table.has(s)) continue;
      const bg = over(resolveColor(table, subtle), resolveColor(table, s));
      for (const [fgName, min] of [[`text-${intent}`, 4.5], [`icon-${intent}`, 3]]) {
        if (!table.has(fgName)) continue;
        const ratio = contrast(over(resolveColor(table, fgName), bg), bg);
        rows.push({ fg: fgName, bg: `${subtle}/${s}`, ratio, min, pass: ratio >= min - 1e-9 });
      }
    }
  }
  for (const intent of ['neutral', ...INTENTS]) {
    const on = `text-on-${intent}`;
    if (!table.has(on)) continue;
    for (const state of ['', '-hover', '-pressed']) {
      const bold = `bg-${intent}-bold${state}`;
      if (!table.has(bold)) continue;
      const bg = resolveColor(table, bold);
      const ratio = contrast(resolveColor(table, on), bg);
      rows.push({ fg: on, bg: bold, ratio, min: 4.5, pass: ratio >= 4.5 - 1e-9 });
    }
  }
  return rows;
}

/** Hue distances between the text tokens of every pair of intents. */
export function intentDistances(tokens) {
  const table = colorTable(tokens);
  const out = [];
  const present = INTENTS.filter((i) => table.has(`icon-${i}`));
  for (let i = 0; i < present.length; i++) {
    for (let j = i + 1; j < present.length; j++) {
      const a = resolveColor(table, `icon-${present[i]}`);
      const b = resolveColor(table, `icon-${present[j]}`);
      out.push({ a: present[i], b: present[j], distance: hueDistance(a, b) });
    }
  }
  return out;
}
