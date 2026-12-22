import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const glossaryPath = path.join(root, 'docs/design/glossary-banned.json');

type Allow = { file: string; reason: string };
type Banned = {
  id: string;
  pattern: string;
  message: string;
  allow?: Allow[];
};
type RequiredPhrase = {
  id: string;
  pattern: string;
  mustAppearIn: string[];
  message: string;
};
type Glossary = {
  bannedPhrases: Banned[];
  requiredPhrases: RequiredPhrase[];
  proposedGoalWhyLabel: string;
};

function walkSrc(dir = path.join(root, 'src'), out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkSrc(full, out);
    else if (/\.(tsx?|jsx?)$/.test(entry.name)) out.push(full);
  }
  return out;
}

describe('Glossary banned / ambiguous UI words (D2, principle 18)', () => {
  const glossary = JSON.parse(fs.readFileSync(glossaryPath, 'utf8')) as Glossary;
  const files = [
    ...walkSrc(),
    ...walkSrc(path.join(root, 'shared')),
    ...['index.html', 'public/manifest.json'].map((f) => path.join(root, f)),
  ];
  const serverFiles = walkSrc(path.join(root, 'server'));

  it('server texts and default names carry no first-version brand words (ADR-041 §8)', () => {
    const ban = glossary.bannedPhrases.find((b) => b.id === 'first-version-brand-words');
    assert.ok(ban);
    const re = new RegExp(ban.pattern);
    assert.deepEqual(serverFiles.filter((f) => re.test(fs.readFileSync(f, 'utf8'))), []);
  });

  it('loads glossary-banned.json with debt + meaning/why entries', () => {
    const ids = new Set(glossary.bannedPhrases.map((b) => b.id));
    assert.ok(ids.has('debt-product-copy'));
    assert.ok(ids.has('goal-why-collision-label'));
    assert.ok(glossary.proposedGoalWhyLabel.includes('چرایی این بازه'));
    assert.ok(
      glossary.requiredPhrases.some((r) => r.pattern.includes('معنا یا چرایی فصل'))
    );
    assert.ok(
      glossary.requiredPhrases.some((r) => r.id === 'goal-why-label')
    );
  });

  it('fails on banned UI phrases (D2 allowlists cleared)', () => {
    const failures: string[] = [];

    for (const ban of glossary.bannedPhrases) {
      const re = new RegExp(ban.pattern);
      const allowFiles = new Set((ban.allow || []).map((a) => a.file));

      for (const abs of files) {
        const rel = path.relative(root, abs).split(path.sep).join('/');
        const text = fs.readFileSync(abs, 'utf8');
        if (!re.test(text)) continue;
        if (allowFiles.has(rel)) continue;
        failures.push(`[${ban.id}] ${rel}: ${ban.message}`);
      }

      for (const a of ban.allow || []) {
        const abs = path.join(root, a.file);
        assert.ok(fs.existsSync(abs), `allowlist file missing for ${ban.id}: ${a.file}`);
        const text = fs.readFileSync(abs, 'utf8');
        assert.ok(
          re.test(text),
          `[${ban.id}] allowlisted hit gone in ${a.file} — remove allow entry (${a.reason})`
        );
      }
    }

    assert.equal(failures.length, 0, failures.join('\n'));
  });

  it('keeps cycle meaning and goal why labels distinct and present', () => {
    for (const req of glossary.requiredPhrases) {
      const re = new RegExp(req.pattern);
      for (const rel of req.mustAppearIn) {
        const text = fs.readFileSync(path.join(root, rel), 'utf8');
        assert.ok(re.test(text), `${req.id}: ${req.message} — missing in ${rel}`);
      }
    }

    const goalsLabels = fs.readFileSync(
      path.join(root, 'src/features/goals/goalsLabels.ts'),
      'utf8'
    );
    assert.match(goalsLabels, /never «معنا یا چرایی فصل»/);
    assert.match(goalsLabels, /GOAL_WHY_LABEL_FA/);
    assert.match(goalsLabels, /CYCLE_MEANING_LABEL_FA/);
  });
});
