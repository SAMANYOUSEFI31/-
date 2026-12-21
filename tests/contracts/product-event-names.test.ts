/**
 * Every product event name the client sends must pass the server schema. A name with an
 * unknown prefix is rejected by POST /api/events/batch, so the event is silently lost
 * (الف۳: `season_story_saved` needed the `season_` prefix).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ANALYTICS_CONFIG } from '../../shared/config/analyticsConfig.js';

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

describe('product event names', () => {
  it('every literal event name in src passes the server name rules', () => {
    const names = new Set<string>();
    for (const file of walk('src')) {
      const src = fs.readFileSync(file, 'utf8');
      for (const m of src.matchAll(/name:\s*(?:\w+\s*\?\s*)?'([a-z0-9_]+)'(?:\s*:\s*'([a-z0-9_]+)')?/g)) {
        if (!/trackProductEvent/.test(src)) continue;
        names.add(m[1]);
        if (m[2]) names.add(m[2]);
      }
    }
    assert.ok(names.has('season_story_saved'), 'scan found the story event');
    for (const name of names) {
      assert.match(name, ANALYTICS_CONFIG.nameRegex, name);
      assert.ok(
        ANALYTICS_CONFIG.allowedNamePrefixes.some((p) => name.startsWith(p)),
        `prefix of ${name} is not allowed on the server`
      );
    }
  });
});
