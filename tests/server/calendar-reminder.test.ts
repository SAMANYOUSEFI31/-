/**
 * N6 (ADR-042 §7 stage 1): the evening calendar reminder. The .ics is read back with an
 * independent parser (ical.js); the route is account-free, stateless and never trusts Host.
 */
import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import ICAL from 'ical.js';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { EveningReminderSection } from '../../src/features/profile/components/EveningReminderSection.js';
import {
  buildEveningReminderIcs,
  buildGoogleCalendarUrl,
  reminderRange,
  REMINDER_TITLE,
} from '../../shared/calendar/eveningReminder.js';
import { resolvePublicAppUrl } from '../../server/config/appUrl.js';
import { clearRateLimitStore } from '../../server/middleware/security.js';
import { app } from '../../server.js';
import type { Cycle } from '../../shared/types.js';

const NOW = new Date('2026-12-22T10:00:00Z');

function occurrences(ics: string): string[] {
  const calendar = new ICAL.Component(ICAL.parse(ics));
  const event = new ICAL.Event(calendar.getFirstSubcomponent('vevent')!);
  const iterator = event.iterator();
  const out: string[] = [];
  for (let next = iterator.next(); next && out.length < 200; next = iterator.next()) {
    out.push(next.toString());
  }
  return out;
}

describe('evening reminder builder', () => {
  const input = { time: '21:30', from: '2026-12-22', until: '2027-01-20', appUrl: 'https://app.example.ir', now: NOW };

  it('repeats once per day from `from` to `until`, both included, at floating local time', () => {
    const list = occurrences(buildEveningReminderIcs(input));
    assert.equal(list.length, 30);
    assert.equal(list[0], '2026-12-22T21:30:00');
    assert.equal(list[29], '2027-01-20T21:30:00');
    assert.equal(occurrences(buildEveningReminderIcs({ ...input, until: input.from })).length, 1);
  });

  it('uses CRLF, folds at 75 octets without splitting Persian characters, and keeps a stable UID', () => {
    const ics = buildEveningReminderIcs({ ...input, appUrl: `https://app.example.ir/${'مسیر'.repeat(40)}` });
    assert.ok(ics.endsWith('\r\n'));
    assert.ok(!ics.replace(/\r\n/g, '').includes('\n'));
    for (const line of ics.split('\r\n')) assert.ok(Buffer.byteLength(line, 'utf8') <= 75, line);
    assert.ok(!ics.includes('\uFFFD'));
    const vevent = new ICAL.Component(ICAL.parse(ics)).getFirstSubcomponent('vevent')!;
    assert.equal(vevent.getFirstPropertyValue('summary'), REMINDER_TITLE);
    assert.equal(vevent.getFirstPropertyValue('description'), `https://app.example.ir/${'مسیر'.repeat(40)}`);
    const later = buildEveningReminderIcs({ ...input, now: new Date('2026-12-25T00:00:00Z') });
    const uid = (s: string) => /UID:(.*)\r\n/.exec(s)![1];
    assert.equal(uid(later), uid(buildEveningReminderIcs(input)));
    assert.notEqual(uid(buildEveningReminderIcs({ ...input, time: '22:00' })), uid(later));
  });

  it('has a UTC DTSTAMP, no TZID, a five-minute duration and a display alarm at the start', () => {
    const ics = buildEveningReminderIcs(input);
    assert.match(ics, /DTSTAMP:20261222T100000Z\r\n/);
    assert.match(ics, /DTSTART:20261222T213000\r\n/);
    assert.match(ics, /RRULE:FREQ=DAILY;UNTIL=20270120T213000\r\n/);
    assert.match(ics, /DURATION:PT5M\r\n/);
    assert.match(ics, /BEGIN:VALARM\r\nACTION:DISPLAY\r\n[^]*TRIGGER:PT0S\r\n/);
    assert.ok(!ics.includes('TZID'));
  });

  it('escapes text and omits the description when the app URL is unknown', () => {
    const escaped = buildEveningReminderIcs({ ...input, appUrl: 'https://a.example/x;y,z\\\nBEGIN:VEVENT' });
    assert.equal(escaped.match(/\r\nBEGIN:VEVENT/g)!.length, 1);
    assert.ok(escaped.replace(/\r\n /g, '').includes('x\\;y\\,z\\\\\\nBEGIN:VEVENT'));
    assert.ok(!/\r\nDESCRIPTION:http/.test(buildEveningReminderIcs({ ...input, appUrl: null })));
  });

  it('builds the Google template link with a UTC UNTIL and only the app address', () => {
    const url = new URL(buildGoogleCalendarUrl({
      ...input,
      timeZone: 'Asia/Tehran',
      untilUtc: new Date('2027-01-20T18:00:00Z'),
    }));
    assert.equal(url.origin + url.pathname, 'https://calendar.google.com/calendar/render');
    assert.equal(url.searchParams.get('action'), 'TEMPLATE');
    assert.equal(url.searchParams.get('text'), REMINDER_TITLE);
    assert.equal(url.searchParams.get('dates'), '20261222T213000/20261222T213500');
    assert.equal(url.searchParams.get('ctz'), 'Asia/Tehran');
    assert.equal(url.searchParams.get('recur'), 'RRULE:FREQ=DAILY;UNTIL=20270120T180000Z');
    assert.equal(url.searchParams.get('details'), 'https://app.example.ir');
    assert.equal([...url.searchParams.keys()].length, 6);
  });

  it('offers a range only for a live season that covers today', () => {
    const cycle = (over: Partial<Cycle>): Cycle => ({
      id: 'c1', title: 't', targetTheme: 'm', startDate: '2026-12-01', endDate: '2026-12-30', ...over,
    });
    assert.deepEqual(reminderRange([cycle({})], '2026-12-22'), { from: '2026-12-22', until: '2026-12-30' });
    assert.equal(reminderRange([], '2026-12-22'), null);
    assert.equal(reminderRange([cycle({ isArchived: true })], '2026-12-22'), null);
    assert.equal(reminderRange([cycle({})], '2026-12-31'), null);
    assert.equal(reminderRange([cycle({ startDate: '2027-01-01', endDate: '2027-01-30' })], '2026-12-22'), null);
  });

  it('reads the app address from server configuration only', () => {
    assert.equal(resolvePublicAppUrl({ APP_ORIGIN: 'https://app.example.ir/, https://b.example' }), 'https://app.example.ir');
    assert.equal(resolvePublicAppUrl({ VERCEL_ENV: 'production', VERCEL_PROJECT_PRODUCTION_URL: 'p.vercel.app' }), 'https://p.vercel.app');
    assert.equal(resolvePublicAppUrl({ VERCEL_ENV: 'preview', VERCEL_BRANCH_URL: 'b.vercel.app', VERCEL_PROJECT_PRODUCTION_URL: 'p.vercel.app' }), 'https://b.vercel.app');
    assert.equal(resolvePublicAppUrl({ APP_ORIGIN: 'javascript:alert(1)' }), null);
    assert.equal(resolvePublicAppUrl({}), null);
  });
});

describe('GET /api/calendar/evening.ics', () => {
  const originalEnv = { ...process.env };
  let server: http.Server;
  let port = 0;
  const query = 'time=21%3A30&from=2026-12-22&until=2027-01-20';

  const get = (path: string, headers: Record<string, string> = {}) =>
    new Promise<{ status: number; headers: http.IncomingHttpHeaders; body: string }>((resolve, reject) => {
      http.get({ host: '127.0.0.1', port, path, headers }, (res) => {
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => (body += chunk));
        res.on('end', () => resolve({ status: res.statusCode!, headers: res.headers, body }));
      }).on('error', reject);
    });

  before(async () => {
    process.env.APP_ENV = 'test';
    process.env.NODE_ENV = 'test';
    process.env.APP_ORIGIN = 'https://app.example.ir';
    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    port = (server.address() as { port: number }).port;
  });
  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    process.env = { ...originalEnv };
  });
  beforeEach(() => clearRateLimitStore());

  it('serves the calendar file without a session and ignores a forged Host', async () => {
    const res = await get(`/api/calendar/evening.ics?${query}`, { host: 'evil.example', 'x-forwarded-host': 'evil.example' });
    assert.equal(res.status, 200);
    assert.equal(res.headers['content-type'], 'text/calendar; charset=utf-8');
    assert.equal(res.headers['content-disposition'], 'inline; filename="bushido.ics"');
    assert.ok(!res.body.includes('evil.example'));
    assert.ok(res.body.includes('https://app.example.ir'));
    assert.equal(occurrences(res.body).length, 30);
  });

  it('keeps the Vercel ?path= contract', async () => {
    for (const path of [`/api?path=calendar/evening.ics&${query}`, `/api/calendar/evening.ics?path=calendar/evening.ics&${query}`]) {
      assert.equal((await get(path)).status, 200, path);
    }
  });

  it('rejects bad, inverted, oversized and injected parameters', async () => {
    const bad = [
      '',
      'time=24%3A00&from=2026-12-22&until=2026-12-30',
      'time=9%3A00&from=2026-12-22&until=2026-12-30',
      'time=21%3A30&from=2026-02-30&until=2026-03-30',
      'time=21%3A30&from=2026-12-30&until=2026-12-22',
      'time=21%3A30&from=2026-01-01&until=2026-04-02',
      'time=21%3A30%0D%0ABEGIN%3AVEVENT&from=2026-12-22&until=2026-12-30',
      'time=21%3A30&from=2026-12-22%0D%0AX&until=2026-12-30',
      `${query}&title=hello`,
      `${query}&time=22%3A00`,
    ];
    for (const q of bad) assert.equal((await get(`/api/calendar/evening.ics?${q}`)).status, 400, q);
  });

  it('touches no database, and the service worker never caches /api', () => {
    const route = fs.readFileSync('server/routes/calendar.routes.ts', 'utf8');
    assert.ok(!/from ['"][^'"]*(db|auth)[^'"]*['"]/.test(route));
    assert.match(fs.readFileSync('server.ts', 'utf8'), /isStatelessApiPath\(req\.path\)/);
    const sw = fs.readFileSync('public/sw.js', 'utf8');
    const apiBranch = sw.slice(sw.indexOf("url.pathname.startsWith('/api/')"), sw.indexOf('// 2. Navigation'));
    assert.ok(!apiBranch.includes('caches.'));
  });
});

describe('«یادآور شبانه» section', () => {
  const render = (range: { from: string; until: string } | null) =>
    renderToStaticMarkup(createElement(EveningReminderSection, { range }));

  it('has no button or time field without a live season', () => {
    const html = render(null);
    assert.ok(html.includes('با شروع فصل فعال می‌شود'));
    assert.ok(!/<a |<select|<button/.test(html));
  });
});
