import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import type { Request, Response, NextFunction } from 'express';
import {
  createRateLimiter,
  composeRateLimiters,
  authRateLimiter,
  authIpRateLimiter,
  authIdentifierRateLimiter,
  clearRateLimitStore,
  getRateLimitStoreSize,
  AUTH_RATE_LIMIT_POLICY
} from '../../server/middleware/security.js';

type MockRes = Response & {
  statusCode: number;
  body: any;
  headers: Record<string, string>;
};

function createMockReq(overrides: Partial<Request> & { ip?: string; body?: any; path?: string } = {}): Request {
  return {
    ip: '203.0.113.10',
    path: '/login',
    body: {},
    socket: { remoteAddress: '203.0.113.10' },
    ...overrides
  } as unknown as Request;
}

function createMockRes(): MockRes {
  const res = {
    statusCode: 200,
    body: null,
    headers: {} as Record<string, string>,
    headersSent: false,
    writableEnded: false,
    setHeader(name: string, value: string) {
      this.headers[name.toLowerCase()] = String(value);
      return this;
    },
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: any) {
      this.body = payload;
      this.headersSent = true;
      this.writableEnded = true;
      return this;
    }
  };
  return res as MockRes;
}

function invoke(
  limiter: (req: Request, res: Response, next: NextFunction) => void,
  req: Request
): Promise<{ res: MockRes; nextCalled: boolean }> {
  const res = createMockRes();
  let nextCalled = false;
  return new Promise((resolve) => {
    limiter(req, res, () => {
      nextCalled = true;
      resolve({ res, nextCalled });
    });
    // Rate-limited responses never call next(); settle on next tick.
    setImmediate(() => {
      if (!nextCalled) resolve({ res, nextCalled });
    });
  });
}

describe('Security: dual auth rate-limit hardening', () => {
  beforeEach(() => {
    clearRateLimitStore();
  });

  it('publishes dual-bucket policy constants', () => {
    assert.equal(AUTH_RATE_LIMIT_POLICY.windowMs, 15 * 60 * 1000);
    assert.equal(AUTH_RATE_LIMIT_POLICY.identifierMax, 10);
    assert.equal(AUTH_RATE_LIMIT_POLICY.ipMax, 40);
    assert.ok(AUTH_RATE_LIMIT_POLICY.ipMax > AUTH_RATE_LIMIT_POLICY.identifierMax);
  });

  it('IP-scoped limiter blocks spray across rotating identifiers', async () => {
    const limiter = createRateLimiter({
      windowMs: 60_000,
      max: 3,
      scope: 'ip',
      bucket: 'test-ip-spray'
    });

    for (let i = 0; i < 3; i += 1) {
      const ok = await invoke(
        limiter,
        createMockReq({ body: { phoneNumber: `0912000000${i}` } })
      );
      assert.equal(ok.nextCalled, true, `attempt ${i + 1} should pass`);
      assert.notEqual(ok.res.statusCode, 429);
    }

    const blocked = await invoke(
      limiter,
      createMockReq({ body: { phoneNumber: '09129999999' } })
    );
    assert.equal(blocked.nextCalled, false);
    assert.equal(blocked.res.statusCode, 429);
    assert.equal(blocked.res.body.code, 'RATE_LIMIT_EXCEEDED');
    assert.ok(blocked.res.headers['retry-after']);
  });

  it('compound limiter isolates buckets per identifier on the same IP', async () => {
    const limiter = createRateLimiter({
      windowMs: 60_000,
      max: 2,
      scope: 'compound',
      bucket: 'test-compound'
    });

    assert.equal(
      (await invoke(limiter, createMockReq({ body: { phoneNumber: '09121111111' } }))).nextCalled,
      true
    );
    assert.equal(
      (await invoke(limiter, createMockReq({ body: { phoneNumber: '09121111111' } }))).nextCalled,
      true
    );
    const blockedSame = await invoke(
      limiter,
      createMockReq({ body: { phoneNumber: '09121111111' } })
    );
    assert.equal(blockedSame.res.statusCode, 429);

    const otherId = await invoke(
      limiter,
      createMockReq({ body: { phoneNumber: '09122222222' } })
    );
    assert.equal(otherId.nextCalled, true);
    assert.notEqual(otherId.res.statusCode, 429);
  });

  it('composed authRateLimiter enforces identifier ceiling before IP ceiling', async () => {
    clearRateLimitStore();
    const phone = '09123334455';

    for (let i = 0; i < AUTH_RATE_LIMIT_POLICY.identifierMax; i += 1) {
      const result = await invoke(
        authRateLimiter,
        createMockReq({ path: '/api/auth/login', body: { phoneNumber: phone } })
      );
      assert.equal(result.nextCalled, true, `login attempt ${i + 1}`);
    }

    const blocked = await invoke(
      authRateLimiter,
      createMockReq({ path: '/api/auth/login', body: { phoneNumber: phone } })
    );
    assert.equal(blocked.res.statusCode, 429);
    assert.equal(blocked.nextCalled, false);
  });

  it('composed authRateLimiter blocks IP spray even when each identifier is under its own cap', async () => {
    clearRateLimitStore();

    for (let i = 0; i < AUTH_RATE_LIMIT_POLICY.ipMax; i += 1) {
      const phone = `0912${String(1000000 + i).slice(-7)}`;
      const result = await invoke(
        authRateLimiter,
        createMockReq({ path: '/api/auth/login', body: { phoneNumber: phone } })
      );
      assert.equal(result.nextCalled, true, `spray attempt ${i + 1} for ${phone}`);
    }

    const blocked = await invoke(
      authRateLimiter,
      createMockReq({
        path: '/api/auth/login',
        body: { phoneNumber: '09128887766' }
      })
    );
    assert.equal(blocked.res.statusCode, 429);
    assert.equal(blocked.res.body.code, 'RATE_LIMIT_EXCEEDED');
  });

  it('composeRateLimiters short-circuits after the first 429', async () => {
    const first = createRateLimiter({
      windowMs: 60_000,
      max: 1,
      scope: 'ip',
      bucket: 'compose-first'
    });
    let secondHits = 0;
    const second = (_req: Request, _res: Response, next: NextFunction) => {
      secondHits += 1;
      next();
    };
    const composed = composeRateLimiters(first, second);

    assert.equal((await invoke(composed, createMockReq())).nextCalled, true);
    assert.equal(secondHits, 1);

    const blocked = await invoke(composed, createMockReq());
    assert.equal(blocked.res.statusCode, 429);
    assert.equal(secondHits, 1, 'second limiter must not run after 429');
  });

  it('clearRateLimitStore resets buckets', async () => {
    const limiter = createRateLimiter({
      windowMs: 60_000,
      max: 1,
      scope: 'ip',
      bucket: 'clear-test'
    });
    await invoke(limiter, createMockReq());
    assert.ok(getRateLimitStoreSize() >= 1);
    clearRateLimitStore();
    assert.equal(getRateLimitStoreSize(), 0);
    assert.equal((await invoke(limiter, createMockReq())).nextCalled, true);
  });

  it('exports dedicated IP and identifier auth limiters', () => {
    assert.equal(typeof authIpRateLimiter, 'function');
    assert.equal(typeof authIdentifierRateLimiter, 'function');
    assert.equal(typeof authRateLimiter, 'function');
  });
});
