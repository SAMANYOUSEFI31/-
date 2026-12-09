import type express from 'express';

/**
 * Shared If-Match / expectedRevision parser for cycle & daily-log mutations.
 * Keep concurrency semantics stable; cycle-journey product events should hook
 * at handler boundaries (see registerCyclesRoutes / registerLogsRoutes), not here.
 */
export function parseExpectedRevision(req: express.Request): number | undefined {
  if (typeof req.body?.expectedRevision === 'number' && Number.isInteger(req.body.expectedRevision) && req.body.expectedRevision > 0) {
    return req.body.expectedRevision;
  }
  if (typeof req.body?.revision === 'number' && Number.isInteger(req.body.revision) && req.body.revision > 0) {
    return req.body.revision;
  }
  const queryRev = req.query.expectedRevision ?? req.query.revision;
  if (typeof queryRev === 'string' && /^\d+$/.test(queryRev)) {
    const num = parseInt(queryRev, 10);
    if (num > 0) return num;
  }
  const ifMatch = req.headers['if-match'];
  if (typeof ifMatch === 'string') {
    const cleanMatch = ifMatch.replace(/^"|"$/g, '').trim();
    if (/^\d+$/.test(cleanMatch)) {
      const num = parseInt(cleanMatch, 10);
      if (num > 0) return num;
    }
  }
  const xExpectedRevision = req.headers['x-expected-revision'];
  if (typeof xExpectedRevision === 'string' && /^\d+$/.test(xExpectedRevision)) {
    const num = parseInt(xExpectedRevision, 10);
    if (num > 0) return num;
  }
  return undefined;
}
