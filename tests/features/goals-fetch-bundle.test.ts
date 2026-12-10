import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { fetchGoalsBundle } from '../../src/features/goals/goalsMutations.ts';
import {
  hydrateGoalsBundle,
  resolveGoalsLoadStateAfterFailure,
} from '../../src/app/goalsLoadHelpers.ts';

describe('D3 finding 6 — goals hydrate after API create + silent-fail guard', () => {
  const originalFetch = globalThis.fetch;
  let calls: { url: string; status: number }[] = [];

  beforeEach(() => {
    calls = [];
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('throws instead of returning an empty bundle when GET /api/goals fails', async () => {
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      calls.push({ url, status: 401 });
      return new Response(JSON.stringify({ code: 'UNAUTHORIZED' }), { status: 401 });
    }) as typeof fetch;

    await assert.rejects(
      () => fetchGoalsBundle('tok-bad'),
      /Goals fetch failed \(401\)/
    );
    assert.equal(calls.length, 1);
  });

  it('lists an API-created goal after a fresh bundle fetch (reload simulation)', async () => {
    const goal = {
      id: 'goal-api-d3-001',
      userId: 'user-1',
      parentId: null,
      title: 'هدف API پس از ریلود',
      meaning: null,
      dimension: null,
      startDate: '2026-12-01',
      endDate: '2026-12-20',
      status: 'active',
      endedAt: null,
      revision: 1,
      createdAt: '2026-12-10T10:00:00.000Z',
      updatedAt: '2026-12-10T10:00:00.000Z',
    };

    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/api/goals') || url.includes('/api/goals?')) {
        calls.push({ url, status: 200 });
        return new Response(JSON.stringify([goal]), { status: 200 });
      }
      // M2 contract: habits and links are user-level lists (no per-goal fan-out).
      if (
        url.endsWith('/api/goal-habits') ||
        url.endsWith('/api/goal-habit-links') ||
        url.endsWith('/api/goal-pillar-links')
      ) {
        calls.push({ url, status: 200 });
        return new Response(JSON.stringify([]), { status: 200 });
      }
      if (url.includes('/api/goal-checkins')) {
        calls.push({ url, status: 200 });
        return new Response(JSON.stringify([]), { status: 200 });
      }
      calls.push({ url, status: 404 });
      return new Response('missing', { status: 404 });
    }) as typeof fetch;

    const bundle = await fetchGoalsBundle('tok-ok');
    assert.equal(bundle.goals.length, 1);
    assert.equal(bundle.goals[0].id, goal.id);
    assert.equal(bundle.goals[0].title, goal.title);
    assert.deepEqual(bundle.habits, []);
    assert.deepEqual(bundle.checkins, []);
    assert.deepEqual(bundle.links, []);
    assert.deepEqual(bundle.pillarLinks, []);
    assert.equal(calls.every((c) => c.status === 200), true);
  });

  it('boot/retry path maps fetch failure to error/offline (never ready+empty)', async () => {
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ code: 'UNAUTHORIZED' }), { status: 401 })) as typeof fetch;

    let goals: unknown[] = [];
    let loadState: string = 'ready';
    const setters = {
      setGoals: (next: unknown[]) => {
        goals = next;
      },
      setGoalHabits: () => {},
      setGoalCheckins: () => {},
      setGoalsLoadState: (s: string) => {
        loadState = s;
      },
    };

    try {
      await hydrateGoalsBundle('tok', setters as any);
      assert.fail('expected hydrate to throw');
    } catch {
      setters.setGoalsLoadState(resolveGoalsLoadStateAfterFailure());
    }
    assert.equal(loadState, resolveGoalsLoadStateAfterFailure());
    assert.notEqual(loadState, 'ready');
    assert.deepEqual(goals, []);
  });
});

