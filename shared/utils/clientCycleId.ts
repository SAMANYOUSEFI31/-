/**
 * Client-side cycle ids. Time alone can collide when two creates land in the
 * same millisecond; a random component keeps the id unique.
 */
export function makeClientCycleId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `cycle-${crypto.randomUUID()}`;
  }
  return `cycle-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
