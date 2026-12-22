/**
 * ADR-043: the paid lesson text never ships in the public client bundle. Closing an API route is
 * not enough while the same text sits in a file everyone downloads, so the text lives in
 * server/bootcamp/guideLessons.ts and no client or shared file may contain or import it.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { guideProgramFor } from '../../server/bootcamp/guideLessons.js';
import { GUIDE_PROGRAM, isGuideLesson } from '../../shared/offer/guideProgram.js';

const files = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? files(p) : /\.(ts|tsx|js|json|html)$/.test(e.name) ? [p] : [];
  });

describe('paid guide lessons stay on the server', () => {
  const full = guideProgramFor('full');

  it('full access has every lesson, preview only the first', () => {
    assert.ok(full.days.every(isGuideLesson));
    assert.deepEqual(guideProgramFor('preview').days.filter(isGuideLesson).map((d) => d.dayIndex), [1]);
    assert.deepEqual(guideProgramFor('landing'), full);
    assert.deepEqual(GUIDE_PROGRAM.days.filter(isGuideLesson).map((d) => d.dayIndex), [1]);
  });

  it('no client or shared file contains the text or imports the server module', () => {
    const client = ['src', 'shared', 'public'].flatMap(files).map((f) => [f, fs.readFileSync(f, 'utf8')] as const);
    assert.ok(client.length > 200);
    for (const [file, text] of client) {
      assert.doesNotMatch(text, /from ['"][^'"]*(server\/bootcamp|guideLessons)/, file);
      for (const day of full.days) {
        if (day.isPreview || !isGuideLesson(day)) continue;
        const [summary, extra] = day.body.split('\n\n');
        assert.ok(!text.includes(summary) && !text.includes(extra), `${file} contains lesson ${day.dayIndex}`);
      }
    }
  });
});
