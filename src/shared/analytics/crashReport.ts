/**
 * A crash leaves one counted trace (ADR-053): the app hides the first crash with a silent reload
 * (ADR-045, ADR-050), so without this nobody, the owner included, would ever learn of it.
 *
 * It rides the product-event pipeline on purpose: same opt-out, same signed-in rule, no free text,
 * kept in the local buffer across the silent reload and sent with the next batch. No third party.
 */
import { trackProductEvent } from './emitter';

export type CrashWhere = 'frame' | 'section';

const REPORTED_KEY = 'bushido_crash_reported_v1';
const MAX_PER_SESSION = 5;

/** Words that are code, not something the user wrote: quoted text and numbers are dropped. */
export function crashMessageShape(message: unknown): string {
  return String(message ?? '')
    .replace(/(["'`«]).*?(["'`»])/g, '…')
    .replace(/\d+/g, '#')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 64);
}

/** The first frame of the stack as `file:line:col`: a build file name, never a page address. */
export function crashFrame(stack: unknown): string {
  const lines = String(stack ?? '').split('\n');
  for (const line of lines) {
    const match = line.match(/([\w.-]+\.(?:js|mjs|tsx?))(?:\?[^:)\s]*)?:(\d+):(\d+)/);
    if (match) return `${match[1]}:${match[2]}:${match[3]}`.slice(0, 64);
  }
  return '';
}

function readReported(): string[] {
  try {
    const raw = window.sessionStorage.getItem(REPORTED_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function writeReported(list: string[]): void {
  try {
    window.sessionStorage.setItem(REPORTED_KEY, JSON.stringify(list));
  } catch {
    // Private mode: a repeat may be counted twice, which is harmless.
  }
}

/**
 * Counts one crash. The same crash is counted once per browser session (the silent reload would
 * otherwise count it twice), and a crash loop at most five times. Never throws.
 */
export function reportCrash(where: CrashWhere, section: string | null, error: unknown): void {
  try {
    const err = error as { name?: unknown; message?: unknown; stack?: unknown } | null;
    const name = typeof err?.name === 'string' ? err.name.slice(0, 64) : 'Error';
    const message = crashMessageShape(err?.message);
    const at = crashFrame(err?.stack);
    const key = [where, section ?? '', name, message, at].join('|');
    const reported = readReported();
    if (reported.includes(key) || reported.length >= MAX_PER_SESSION) return;
    writeReported([...reported, key]);
    trackProductEvent({
      name: 'app_crash',
      props: { where, section: section ?? '', error: name, message, at }
    });
  } catch {
    // never break the recovery path
  }
}
