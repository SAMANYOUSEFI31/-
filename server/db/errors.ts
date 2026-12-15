/**
 * Typed repository errors for goals / reviews / events (S3–S5).
 * Routes map via `.code` (stable) and may also use `instanceof`.
 */

export type RepoErrorCode =
  | 'NOT_FOUND'
  | 'GOAL_ID_COLLISION'
  | 'REVIEW_ID_COLLISION'
  | 'VALIDATION_ERROR'
  | 'CYCLE_OVERLAP'
  | 'GOAL_PLACEMENT_INVALID'
  | 'BANK_ITEM_NOT_FOUND'
  | 'HARD_DELETE_FORBIDDEN'
  | 'FORBIDDEN_DELETE';

export class RepoError extends Error {
  readonly code: RepoErrorCode;
  readonly status: number;
  readonly issues?: { code: string; message: string }[];

  constructor(
    code: RepoErrorCode,
    message: string,
    options?: { status?: number; issues?: { code: string; message: string }[] }
  ) {
    super(message);
    this.name = 'RepoError';
    this.code = code;
    this.status = options?.status ?? defaultStatus(code);
    if (options?.issues) this.issues = options.issues;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

function defaultStatus(code: RepoErrorCode): number {
  switch (code) {
    case 'NOT_FOUND':
      return 404;
    case 'GOAL_ID_COLLISION':
    case 'REVIEW_ID_COLLISION':
      return 409;
    case 'HARD_DELETE_FORBIDDEN':
    case 'FORBIDDEN_DELETE':
    case 'VALIDATION_ERROR':
    case 'CYCLE_OVERLAP':
    case 'GOAL_PLACEMENT_INVALID':
    case 'BANK_ITEM_NOT_FOUND':
      return 400;
    default:
      return 400;
  }
}

/** Entity missing for the authenticated user (or globally). */
export class NotFoundError extends RepoError {
  constructor(message = 'Not found') {
    super('NOT_FOUND', message, { status: 404 });
    this.name = 'NotFoundError';
  }
}

/** Idempotent id already owned by another user. */
export class CollisionError extends RepoError {
  constructor(
    code: 'GOAL_ID_COLLISION' | 'REVIEW_ID_COLLISION',
    message: string
  ) {
    super(code, message, { status: 409 });
    this.name = 'CollisionError';
  }
}

/** Input failed domain / placement / bank validation. */
export class ValidationError extends RepoError {
  constructor(
    message: string,
    options?: {
      code?: 'VALIDATION_ERROR' | 'CYCLE_OVERLAP' | 'GOAL_PLACEMENT_INVALID' | 'BANK_ITEM_NOT_FOUND';
      status?: number;
      issues?: { code: string; message: string }[];
    }
  ) {
    super(options?.code ?? 'VALIDATION_ERROR', message, {
      status: options?.status ?? 400,
      issues: options?.issues,
    });
    this.name = 'ValidationError';
  }
}

/** Hard delete (or other destructive path) blocked by product policy. */
export class ForbiddenDeleteError extends RepoError {
  constructor(
    message = 'Hard delete via API is not allowed',
    code: 'HARD_DELETE_FORBIDDEN' | 'FORBIDDEN_DELETE' = 'HARD_DELETE_FORBIDDEN'
  ) {
    super(code, message, { status: 400 });
    this.name = 'ForbiddenDeleteError';
  }
}

export function isRepoError(err: unknown): err is RepoError {
  return err instanceof RepoError;
}

/** Narrow Prisma unique-constraint failures without `any`. */
export function isPrismaUniqueConflict(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = (err as { code?: unknown }).code;
  if (code === 'P2002') return true;
  const message = String((err as { message?: unknown }).message || '');
  return message.includes('Unique constraint failed') || message.includes('P2002');
}
