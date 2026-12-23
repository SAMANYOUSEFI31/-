import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { crashFrame, crashMessageShape, reportCrash } from '../../src/shared/analytics/crashReport.js';
import {
  configureAnalytics,
  loadAnalyticsBuffer,
  resetAnalyticsBufferMemoryForTests,
  resetAnalyticsEmitterForTests,
} from '../../src/shared/analytics/index.js';
import { SUPPORT_CONTACT_CHANNELS } from '../../src/data/moreTabData.js';
import { ProfileSupportSection } from '../../src/features/profile/components/ProfileSupportSection.js';

const read = (...p: string[]) => fs.readFileSync(path.join(process.cwd(), ...p), 'utf8');

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    get length() { return data.size; },
    key: (i: number) => [...data.keys()][i] ?? null,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
    clear: () => data.clear(),
  };
}

test('A crash leaves one counted trace, with no text the user wrote (ADR-053)', async (t) => {
  await t.test('quoted text and numbers never leave the device', () => {
    assert.equal(
      crashMessageShape('Unexpected token \'س\', "سلام دنیا 0912" is not valid JSON'),
      'Unexpected token …, … is not valid JSON'
    );
    assert.equal(crashMessageShape("Cannot read properties of undefined (reading 'title')"), 'Cannot read properties of undefined (reading …)');
    assert.ok(crashMessageShape('x'.repeat(300)).length <= 64);
  });

  await t.test('the place is a build file and line, never a page address', () => {
    const stack = 'TypeError: x\n    at Foo (https://app.example/assets/GoalsView-Ab12.js?v=1:3:1405)\n    at bar';
    assert.equal(crashFrame(stack), 'GoalsView-Ab12.js:3:1405');
    assert.equal(crashFrame('no frames'), '');
  });

  await t.test('counted once per session even across the silent reload, and only when signed in', () => {
    const g = globalThis as unknown as { window?: unknown; document?: unknown };
    const previousWindow = g.window;
    g.window = { localStorage: memoryStorage(), sessionStorage: memoryStorage(), addEventListener() {} };
    try {
      resetAnalyticsBufferMemoryForTests();
      resetAnalyticsEmitterForTests();
      const error = Object.assign(new TypeError("Cannot read 'a' of 12"), {
        stack: 'TypeError\n at x (/assets/index-Q1.js:1:200)',
      });

      reportCrash('frame', null, new Error('guest'));
      assert.equal(loadAnalyticsBuffer().length, 0, 'a guest sends nothing');

      configureAnalytics({ isAuthenticated: true, authToken: 't', analyticsOptOut: false, featureFlags: { analyticsEvents: true } as never });
      reportCrash('section', 'goals', error);
      reportCrash('section', 'goals', error);
      const events = loadAnalyticsBuffer().filter((e) => e.name === 'app_crash');
      assert.equal(events.length, 1);
      assert.deepEqual(events[0].props, {
        where: 'section',
        section: 'goals',
        error: 'TypeError',
        message: 'Cannot read … of #',
        at: 'index-Q1.js:1:200',
      });

      configureAnalytics({ analyticsOptOut: true });
      reportCrash('frame', null, new Error('other'));
      assert.equal(loadAnalyticsBuffer().filter((e) => e.name === 'app_crash').length, 0, 'opt-out is respected');
    } finally {
      resetAnalyticsEmitterForTests();
      g.window = previousWindow;
    }
  });

  await t.test('both boundaries report before they recover', () => {
    assert.match(read('src/shared/components/feedback/ErrorBoundary.tsx'), /reportCrash\('frame'/);
    assert.match(read('src/shared/components/feedback/SectionBoundary.tsx'), /reportCrash\('section'/);
    assert.match(read('docs/current/analytics-kpi.md'), /app_crash/);
  });
});

test('Support shows only channels the owner holds (ADR-053)', async (t) => {
  await t.test('no made-up handle or domain is shown', () => {
    const text = JSON.stringify(SUPPORT_CONTACT_CHANNELS);
    assert.doesNotMatch(text, /BushidoSupport|BushidoDiscipline|bushido\.app/);
  });

  await t.test('an empty list says so in one calm line', () => {
    if (SUPPORT_CONTACT_CHANNELS.length > 0) return;
    const html = renderToStaticMarkup(createElement(ProfileSupportSection));
    assert.match(html, /support-not-ready/);
    assert.doesNotMatch(html, /href=/);
  });

  await t.test('every channel that is added has a working link', () => {
    for (const ch of SUPPORT_CONTACT_CHANNELS) {
      assert.ok(ch.value.trim().length > 0);
      assert.match(ch.link ?? '', /^(https:\/\/|mailto:)/);
    }
  });
});
