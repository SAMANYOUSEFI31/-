import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CollisionError,
  ForbiddenDeleteError,
  NotFoundError,
  ValidationError,
  isPrismaUniqueConflict,
  isRepoError,
} from '../../server/db/index.js';

describe('D3 typed repository errors', () => {
  it('exposes stable codes and HTTP status for route mapping', () => {
    const notFound = new NotFoundError('Goal not found');
    assert.equal(notFound.code, 'NOT_FOUND');
    assert.equal(notFound.status, 404);
    assert.ok(isRepoError(notFound));

    const collision = new CollisionError('GOAL_ID_COLLISION', 'Goal ID collision');
    assert.equal(collision.code, 'GOAL_ID_COLLISION');
    assert.equal(collision.status, 409);

    const validation = new ValidationError('Habit title required');
    assert.equal(validation.code, 'VALIDATION_ERROR');
    assert.equal(validation.status, 400);

    const placement = new ValidationError('bad place', {
      code: 'GOAL_PLACEMENT_INVALID',
      issues: [{ code: 'OVERLAP', message: 'overlap' }],
    });
    assert.equal(placement.code, 'GOAL_PLACEMENT_INVALID');
    assert.deepEqual(placement.issues, [{ code: 'OVERLAP', message: 'overlap' }]);

    const forbidden = new ForbiddenDeleteError();
    assert.equal(forbidden.code, 'HARD_DELETE_FORBIDDEN');
    assert.equal(forbidden.status, 400);
  });

  it('detects Prisma unique conflicts without any', () => {
    assert.equal(isPrismaUniqueConflict({ code: 'P2002' }), true);
    assert.equal(isPrismaUniqueConflict({ message: 'Unique constraint failed' }), true);
    assert.equal(isPrismaUniqueConflict({ code: 'P2025' }), false);
    assert.equal(isPrismaUniqueConflict(null), false);
  });
});
