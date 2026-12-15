#!/usr/bin/env node
/**
 * Design alignment ratchet (D1).
 *
 * Scans src/ for design-rule violations, subtracts allowlisted hits, then
 * compares per-rule × per-directory counts to docs/design/guards/baseline.json.
 *
 * Exit codes:
 *   0 — within baseline (prints lowers when counts drop)
 *   1 — regression (count increased) or strict-zero failure on changed files
 *   2 — usage / IO error
 *
 * Flags:
 *   --write-baseline  Rewrite baseline from current (allowlisted) counts
 *   --json            Machine-readable summary on stdout
 *   --verbose         Print every remaining violation
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const SRC = path.join(root, 'src');
const ALLOW_PATH = path.join(root, 'docs/design/guards/allowlist.json');
const BASELINE_PATH = path.join(root, 'docs/design/guards/baseline.json');

const EXTS = new Set(['.ts', '.tsx', '.css', '.js', '.jsx']);

/** @typedef {{ rule: string, file: string, line: number, text: string, match: string }} Hit */

const RULES = [
  {
    id: 'raw_hex',
    description: 'Raw #hex outside token source files',
    re: /#[0-9a-fA-F]{3,8}\b/g,
  },
  {
    id: 'raw_rgb',
    description: 'Raw rgb()/rgba() outside token source files',
    re: /rgba?\([^)]*\)/g,
  },
  {
    id: 'arbitrary_tw',
    description: 'Tailwind arbitrary values (*-[…])',
    re: /(?<![a-zA-Z0-9-])[a-zA-Z][a-zA-Z0-9]*(?:-[a-zA-Z0-9]+)*-\[[^\]]+\]/g,
  },
  {
    id: 'default_palette',
    description: 'Default numbered palette — every color must be a DS role class (ADR-033, no exceptions)',
    re: /(?<![a-zA-Z-])(?:text|bg|border|from|to|via|ring|fill|stroke)-(?:amber|emerald|orange|red|rose|violet|purple|blue|sky|indigo|cyan|teal|lime|green|yellow|fuchsia|pink|slate|gray|neutral|stone|zinc)-\d{2,3}\b/g,
  },
  {
    id: 'physical_margin',
    description: 'Physical margin utilities (ml/mr)',
    re: /(?<![a-zA-Z-])-?m[lr]-(?:\[|[0-9]|auto|px)/g,
  },
  {
    id: 'physical_padding',
    description: 'Physical padding utilities (pl/pr)',
    re: /(?<![a-zA-Z-])-?p[lr]-(?:\[|[0-9]|auto|px)/g,
  },
  {
    id: 'physical_inset',
    description: 'Physical inset left-*/right-* (not border/text)',
    re: /(?<![a-zA-Z-])(?:-)?(?:left|right)-(?:\[|[0-9]|auto|full|px|1\/)/g,
  },
  {
    id: 'physical_border',
    description: 'Physical border-l / border-r',
    re: /(?<![a-zA-Z-])border-[lr](?:-(?:\[[^\]]+\]|[a-zA-Z0-9./-]+))?\b/g,
  },
  {
    id: 'text_right',
    description: 'Physical text-right (AGENTS body allow via pattern)',
    re: /(?<![a-zA-Z-])text-right\b/g,
  },
  {
    id: 'text_left',
    description: 'Physical text-left (LTR pockets allow via pattern)',
    re: /(?<![a-zA-Z-])text-left\b/g,
  },
  {
    id: 'z_index',
    description: 'Global stacking must use layer-* (DS layer scale); only local z-0/z-10/z-20/-z-10 inside a component (ADR-033)',
    re: /(?<![a-zA-Z-])z-(?:(?:[3-9]\d|\d{3,})\b|\[[^\]]+\])/g,
  },
  {
    id: 'outline_none',
    description: 'outline-none without a visible focus-ring replacement',
    re: /(?<![a-zA-Z-])(?:focus(?::-visible)?:)?outline-none\b/g,
  },
  {
    id: 'non_token_transition',
    description: 'Non-token transitions (transition-all / transition-[…])',
    re: /(?<![a-zA-Z-])transition-(?:all|\[[^\]]+\])/g,
  },
  {
    id: 'icon_margin_nudge',
    description: 'Manual margin nudge on PascalCase icon components (w+h icon size)',
    re: /<(?:Icon|[A-Z][A-Za-z0-9]*)\b[^>]*className\s*=\s*(?:\{`|\{'|\{"|`|'|")[^`'"]*\bw-(?:3(?:\.5)?|4|5|6)\b[^`'"]*\bh-(?:3(?:\.5)?|4|5|6)\b[^`'"]*\b-?(?:mt|mb|ml|mr)-(?:\[|[0-9])/g,
  },
  {
    id: 'half_step_spacing',
    description: 'Off-scale half-step spacing (6/10/14px: *-1.5, *-2.5, *-3.5) — scale is 4/8/12/16/24/32 (ADR-030 §7)',
    re: /(?<![a-zA-Z0-9-])(?:-)?(?:p|px|py|pt|pb|ps|pe|m|mx|my|mt|mb|ms|me|gap|gap-x|gap-y|space-x|space-y)-(?:1|2|3)\.5\b/g,
  },
  {
    id: 'phantom_logical_inset',
    description: 'inset-inline-* is not a Tailwind utility (renders nothing); use inset-x-*, start-*, end-* (ADR-030 §2)',
    re: /(?<![a-zA-Z0-9-])-?inset-inline-[a-z0-9]+(?![a-z0-9-]*\s*:)/g,
  },
  {
    id: 'touch_target_under_44',
    description: 'Explicit min-h-[Npx] / min-w-[Npx] with N < 44',
    re: /min-[hw]-\[(\d+)px\]/g,
  },
];

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'dist') continue;
      walk(full, out);
    } else if (EXTS.has(path.extname(entry.name))) {
      out.push(full);
    }
  }
  return out;
}

function relPosix(abs) {
  return path.relative(root, abs).split(path.sep).join('/');
}

function topDir(rel) {
  const parts = rel.split('/');
  if (parts[0] !== 'src') return parts[0] || '.';
  if (parts.length === 1) return 'src';
  // src/App.tsx → app-root; src/features/... → features
  if (parts.length === 2) return 'app-root';
  return parts[1];
}

function stripLineCommentNoise(line) {
  const trimmed = line.trim();
  if (
    trimmed.startsWith('//') ||
    trimmed.startsWith('*') ||
    trimmed.startsWith('/*') ||
    trimmed.startsWith('<!--')
  ) {
    return null;
  }
  return line;
}

function loadJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function compileAllowPatterns(allow) {
  /** @type {Record<string, Array<{ re: RegExp, nearby: RegExp|null, reason: string }>>} */
  const out = {};
  const table = allow.ruleAllowPatterns || {};
  for (const [rule, list] of Object.entries(table)) {
    out[rule] = (list || []).map((item) => ({
      re: new RegExp(item.pattern, 'i'),
      nearby: item.nearby ? new RegExp(item.nearby, 'i') : null,
      reason: item.reason || '',
    }));
  }
  return out;
}

function isTokenSource(rel, allow) {
  return (allow.tokenSourceFiles || []).includes(rel);
}

function entryAllows(allow, hit) {
  return (allow.entries || []).some(
    (e) =>
      e.file === hit.file &&
      e.rule === hit.rule &&
      (!e.lineContains || hit.text.includes(e.lineContains))
  );
}

function patternAllows(patterns, hit) {
  const list = patterns[hit.rule] || [];
  for (const p of list) {
    if (!p.re.test(hit.match) && !p.re.test(hit.text)) continue;
    if (p.nearby && !p.nearby.test(hit.text)) continue;
    return true;
  }
  return false;
}

/**
 * Principle-1 allow: h-[1lh] / w-[1lh] icon boxes are the contract, not debt.
 */
function isPrincipleLhBox(match) {
  return /^(?:[a-z]+:)*(?:min-)?[hw]-\[1lh\]$/.test(match);
}

function isAllowedHit(allow, patterns, hit) {
  if (hit.rule === 'arbitrary_tw' && isPrincipleLhBox(hit.match)) return true;
  if (hit.rule === 'raw_hex' || hit.rule === 'raw_rgb') {
    if (isTokenSource(hit.file, allow)) return true;
  }
  if (hit.rule === 'touch_target_under_44') {
    const n = Number(hit.match.replace(/\D/g, ''));
    // Parser stores full match; extract via groups below — also allow ==44
    if (Number.isFinite(n) && n >= 44) return true;
  }
  if (entryAllows(allow, hit)) return true;
  if (patternAllows(patterns, hit)) return true;
  return false;
}

function scanFile(abs, allow, patterns) {
  const rel = relPosix(abs);
  const raw = fs.readFileSync(abs, 'utf8');
  const lines = raw.split('\n');
  /** @type {Hit[]} */
  const hits = [];

  for (let i = 0; i < lines.length; i++) {
    const line = stripLineCommentNoise(lines[i]);
    if (line === null) continue;
    const lineNo = i + 1;

    for (const rule of RULES) {
      rule.re.lastIndex = 0;
      let m;
      while ((m = rule.re.exec(line)) !== null) {
        if (rule.id === 'touch_target_under_44') {
          const n = Number(m[1]);
          if (!Number.isFinite(n) || n >= 44) continue;
        }
        /** @type {Hit} */
        const hit = {
          rule: rule.id,
          file: rel,
          line: lineNo,
          text: line.trim(),
          match: m[0],
        };
        if (!isAllowedHit(allow, patterns, hit)) {
          hits.push(hit);
        }
      }
    }
  }
  return hits;
}

function aggregate(hits) {
  /** @type {Record<string, number>} */
  const byRule = {};
  /** @type {Record<string, Record<string, number>>} */
  const byDirRule = {};
  /** @type {Record<string, number>} */
  const byFile = {};

  for (const h of hits) {
    byRule[h.rule] = (byRule[h.rule] || 0) + 1;
    const dir = topDir(h.file);
    if (!byDirRule[dir]) byDirRule[dir] = {};
    byDirRule[dir][h.rule] = (byDirRule[dir][h.rule] || 0) + 1;
    byFile[h.file] = (byFile[h.file] || 0) + 1;
  }
  return { byRule, byDirRule, byFile, total: hits.length };
}

function changedFiles(baseRef) {
  const attempts = [
    ['diff', '--name-only', `${baseRef}...HEAD`],
    ['diff', '--name-only', `${baseRef}..HEAD`],
    ['diff', '--name-only', '--cached'],
    ['diff', '--name-only', 'HEAD'],
  ];
  for (const args of attempts) {
    const res = spawnSync('git', args, { cwd: root, encoding: 'utf8' });
    if (res.status === 0 && res.stdout.trim()) {
      return res.stdout
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
    }
  }
  // Unstaged + untracked fallback for local runs before first commit
  const status = spawnSync('git', ['status', '--porcelain'], {
    cwd: root,
    encoding: 'utf8',
  });
  if (status.status === 0) {
    return status.stdout
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => l.replace(/^[A-Z?]{1,2}\s+/, '').replace(/^.* -> /, ''));
  }
  return [];
}

function writeBaseline(agg, hits) {
  const payload = {
    version: 1,
    generatedAt: new Date().toISOString(),
    generator: 'scripts/check-design.mjs',
    total: agg.total,
    byRule: Object.fromEntries(
      Object.keys(Object.fromEntries(RULES.map((r) => [r.id, 0])))
        .concat(Object.keys(agg.byRule))
        .filter((v, i, a) => a.indexOf(v) === i)
        .sort()
        .map((id) => [id, agg.byRule[id] || 0])
    ),
    byDirectory: Object.fromEntries(
      Object.keys(agg.byDirRule)
        .sort()
        .map((dir) => [
          dir,
          Object.fromEntries(
            Object.keys(agg.byDirRule[dir])
              .sort()
              .map((rule) => [rule, agg.byDirRule[dir][rule]])
          ),
        ])
    ),
    notes:
      'Ratchet: CI fails only when a byRule or byDirectory[dir][rule] count increases. Lower counts print a hint to refresh this file with --write-baseline.',
  };
  // Ensure every rule id is present at top level
  for (const r of RULES) {
    if (payload.byRule[r.id] === undefined) payload.byRule[r.id] = 0;
  }
  fs.mkdirSync(path.dirname(BASELINE_PATH), { recursive: true });
  fs.writeFileSync(BASELINE_PATH, `${JSON.stringify(payload, null, 2)}\n`);
  return payload;
}

function compareRatchet(baseline, agg) {
  /** @type {string[]} */
  const regressions = [];
  /** @type {string[]} */
  const lowers = [];

  const baseRules = baseline.byRule || {};
  const allRules = new Set([...Object.keys(baseRules), ...Object.keys(agg.byRule)]);
  for (const rule of [...allRules].sort()) {
    const prev = baseRules[rule] || 0;
    const next = agg.byRule[rule] || 0;
    if (next > prev) {
      regressions.push(`rule ${rule}: ${prev} → ${next} (+${next - prev})`);
    } else if (next < prev) {
      lowers.push(`rule ${rule}: ${prev} → ${next} (−${prev - next}) — run with --write-baseline to lock the lower count`);
    }
  }

  const baseDirs = baseline.byDirectory || {};
  const allDirs = new Set([...Object.keys(baseDirs), ...Object.keys(agg.byDirRule)]);
  for (const dir of [...allDirs].sort()) {
    const prevMap = baseDirs[dir] || {};
    const nextMap = agg.byDirRule[dir] || {};
    const rules = new Set([...Object.keys(prevMap), ...Object.keys(nextMap)]);
    for (const rule of [...rules].sort()) {
      const prev = prevMap[rule] || 0;
      const next = nextMap[rule] || 0;
      if (next > prev) {
        regressions.push(`dir ${dir}/${rule}: ${prev} → ${next} (+${next - prev})`);
      } else if (next < prev) {
        lowers.push(
          `dir ${dir}/${rule}: ${prev} → ${next} (−${prev - next}) — run with --write-baseline to lock the lower count`
        );
      }
    }
  }

  return { regressions, lowers };
}

function main() {
  const args = new Set(process.argv.slice(2));
  const write = args.has('--write-baseline');
  const asJson = args.has('--json');
  const verbose = args.has('--verbose');

  if (!fs.existsSync(ALLOW_PATH)) {
    console.error(`Missing allowlist: ${ALLOW_PATH}`);
    process.exit(2);
  }
  const allow = loadJson(ALLOW_PATH);
  const patterns = compileAllowPatterns(allow);

  const files = walk(SRC);
  /** @type {Hit[]} */
  const hits = [];
  for (const f of files) {
    hits.push(...scanFile(f, allow, patterns));
  }
  const agg = aggregate(hits);

  if (write) {
    const payload = writeBaseline(agg, hits);
    console.log(
      `Wrote baseline (${payload.total} violations across ${Object.keys(payload.byRule).length} rules) → ${relPosix(BASELINE_PATH)}`
    );
    if (asJson) console.log(JSON.stringify({ ok: true, total: payload.total, byRule: payload.byRule }, null, 2));
    process.exit(0);
  }

  if (!fs.existsSync(BASELINE_PATH)) {
    console.error(`Missing baseline: ${BASELINE_PATH} (run with --write-baseline)`);
    process.exit(2);
  }
  const baseline = loadJson(BASELINE_PATH);
  const { regressions, lowers } = compareRatchet(baseline, agg);

  // Strict zero for changed files under configured prefixes
  /** @type {string[]} */
  const strictFails = [];
  const strictCfg = allow.strictZeroOnChanged || {};
  if (strictCfg.enabled) {
    const changed = changedFiles(strictCfg.baseRef || 'origin/main');
    const prefixes = strictCfg.pathPrefixes || [];
    const watched = changed.filter((f) => prefixes.some((p) => f === p || f.startsWith(p)));
    const hitFiles = new Map();
    for (const h of hits) {
      if (!hitFiles.has(h.file)) hitFiles.set(h.file, []);
      hitFiles.get(h.file).push(h);
    }
    for (const f of watched) {
      const fileHits = hitFiles.get(f) || [];
      if (fileHits.length > 0) {
        strictFails.push(
          `${f}: ${fileHits.length} violation(s) — changed files under goals/reviews/battlefield/nav contract must be zero (D1/D2)`
        );
      }
    }
    // Any brand-new src file introduced in this branch must also be clean
    for (const f of changed) {
      if (!f.startsWith('src/')) continue;
      if (watched.includes(f)) continue;
      // New shared/docs-adjacent contract helpers must stay clean
      if (f.includes('navAlignmentContract')) {
        const fileHits = hitFiles.get(f) || [];
        if (fileHits.length > 0) {
          strictFails.push(`${f}: ${fileHits.length} violation(s) — new contract file must be clean`);
        }
      }
    }
  }

  const ok = regressions.length === 0 && strictFails.length === 0;

  if (asJson) {
    console.log(
      JSON.stringify(
        {
          ok,
          total: agg.total,
          baselineTotal: baseline.total,
          byRule: agg.byRule,
          regressions,
          lowers,
          strictFails,
        },
        null,
        2
      )
    );
  } else {
    console.log(`check-design: ${agg.total} remaining violations (baseline ${baseline.total})`);
    const ruleSummary = RULES.map((r) => `${r.id}=${agg.byRule[r.id] || 0}`).join(' ');
    console.log(`  byRule: ${ruleSummary}`);
    if (lowers.length) {
      console.log('\nCounts decreased (safe — refresh baseline when ready):');
      for (const l of lowers) console.log(`  ↓ ${l}`);
    }
    if (regressions.length) {
      console.error('\nRatchet regressions (counts increased):');
      for (const r of regressions) console.error(`  ↑ ${r}`);
    }
    if (strictFails.length) {
      console.error('\nStrict-zero failures on changed files:');
      for (const s of strictFails) console.error(`  ✗ ${s}`);
    }
    if (verbose) {
      console.log('\nViolations:');
      for (const h of hits.slice(0, 500)) {
        console.log(`  ${h.file}:${h.line} [${h.rule}] ${h.match}`);
      }
      if (hits.length > 500) console.log(`  … ${hits.length - 500} more`);
    }
    if (ok) {
      console.log('check-design: OK (within ratchet baseline)');
    } else {
      console.error('check-design: FAILED');
    }
  }

  process.exit(ok ? 0 : 1);
}

main();
