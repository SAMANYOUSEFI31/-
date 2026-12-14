/**
 * Keyed serial writer with latest-intent coalescing (ADR-030 §1).
 *
 * Problem it solves: a day log is written as one whole record with an optimistic
 * revision. Rapid taps (same habit or several habits) used to start overlapping
 * requests that all carried the same base revision, so all but one were rejected
 * (409/428/400) and the UI rolled back with an error toast.
 *
 * Contract:
 * - Per key (owner:date) at most ONE task runs at a time; later tasks wait.
 * - Every task carries the FULL desired state, so when a task's turn comes and a
 *   newer task for the same key is already waiting, the older one is skipped
 *   (`isLatest()` is false). Net effect: one request in flight + the newest intent.
 * - A rejected task never blocks the chain.
 */
export interface KeyedLatestTaskContext {
  /** True while no newer task has been submitted for the same key. */
  isLatest: () => boolean;
  /** True when this task started a fresh chain (nothing was running or waiting for the key). */
  startedChain: boolean;
}

export interface KeyedLatestWriter {
  submit: (key: string, task: (ctx: KeyedLatestTaskContext) => Promise<void>) => Promise<void>;
  /** Number of keys with a running or waiting task. */
  activeKeyCount: () => number;
}

export function createKeyedLatestWriter(): KeyedLatestWriter {
  const tails = new Map<string, Promise<void>>();
  const generations = new Map<string, number>();

  return {
    submit(key, task) {
      const startedChain = !tails.has(key);
      const generation = (generations.get(key) || 0) + 1;
      generations.set(key, generation);

      const previous = tails.get(key) || Promise.resolve();
      const run = previous
        .catch(() => undefined)
        .then(() => task({ isLatest: () => generations.get(key) === generation, startedChain }));

      const tail: Promise<void> = run
        .catch(() => undefined)
        .then(() => {
          if (tails.get(key) === tail) {
            tails.delete(key);
            generations.delete(key);
          }
        });
      tails.set(key, tail);
      return run;
    },
    activeKeyCount: () => tails.size,
  };
}
