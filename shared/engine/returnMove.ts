/**
 * «حرکت بازگشت» (ADR-042 §1): one short move the user accepted for a single day, stored on that
 * day's DailyLog. It is never a fact of the day: isFactlessLog and every L1 count ignore it.
 */
export const RETURN_MOVE_MAX_CHARS = 120;

/**
 * Local marker for «the user removed the move and the server has not confirmed it yet». The server
 * answers null for «no move», so a local null means «nothing to say» and is not sent; otherwise a
 * device that never saw the move would erase it with its next pillar tick.
 */
export const RETURN_MOVE_CLEARED = '';

export interface ReturnMoveFields {
  returnMove?: string | null;
  returnMoveDone?: boolean | null;
}

function clean(value: string | null | undefined): string | null {
  return value?.trim() || null;
}

/** Stored values after a write: absent = keep, null = clear, a different move starts undone. */
export function mergeReturnMove(
  existing: ReturnMoveFields | null | undefined,
  incoming: ReturnMoveFields
): { returnMove: string | null; returnMoveDone: boolean | null } {
  const before = clean(existing?.returnMove);
  const returnMove = incoming.returnMove === undefined ? before : clean(incoming.returnMove);
  if (!returnMove) return { returnMove: null, returnMoveDone: null };
  if (incoming.returnMoveDone !== undefined) return { returnMove, returnMoveDone: incoming.returnMoveDone };
  return { returnMove, returnMoveDone: returnMove === before ? existing?.returnMoveDone ?? null : null };
}

/** The log as the client sends it: a move, an explicit removal, or no mention of either field. */
export function withReturnMoveIntent<T extends ReturnMoveFields>(log: T): T {
  const { returnMove, returnMoveDone, ...rest } = log;
  if (returnMove === RETURN_MOVE_CLEARED) return { ...rest, returnMove: null } as unknown as T;
  if (!returnMove) return rest as unknown as T;
  return { ...rest, returnMove, returnMoveDone: returnMoveDone ?? null } as unknown as T;
}
