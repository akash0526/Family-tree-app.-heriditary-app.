import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { createRateLimiter, inviteRateLimit } from '../lib/rate-limit.ts';

const clock = (start = 1_000_000) => {
  let now = start;
  return { now: () => now, advance: (ms: number) => { now += ms; return now; } };
};

test('a window admits the configured number of attempts and then refuses', () => {
  const time = clock();
  const limiter = createRateLimiter({ limit: 3, windowMs: 60_000 });
  assert.deepEqual([1, 2, 3, 4].map(() => limiter.check('user-a', time.now()).allowed), [true, true, true, false]);
  assert.equal(limiter.check('user-b', time.now()).allowed, true, 'keys are independent');
});

test('the window resets, and a refusal reports how long to wait', () => {
  const time = clock();
  const limiter = createRateLimiter({ limit: 2, windowMs: 1_000 });
  limiter.check('a', time.now());
  limiter.check('a', time.now());
  const refused = limiter.check('a', time.now());
  assert.equal(refused.allowed, false);
  assert.equal(refused.retryAfterMs, 1_000);

  time.advance(999);
  assert.equal(limiter.check('a', time.now()).allowed, false);
  time.advance(1);
  const reopened = limiter.check('a', time.now());
  assert.deepEqual(reopened, { allowed: true, remaining: 1, retryAfterMs: 0 });
});

test('tracked keys stay bounded as traffic moves on', () => {
  const time = clock();
  const limiter = createRateLimiter({ limit: 1, windowMs: 1_000, maxKeys: 4 });
  for (let key = 0; key < 3; key += 1) limiter.check(`user-${key}`, time.now());
  assert.equal(limiter.size(), 3);

  // Past the window the old keys are dropped instead of accumulating forever: this is the
  // unbounded-Map growth that the inline implementation had.
  time.advance(1_000);
  limiter.check('late-comer', time.now());
  assert.ok(limiter.size() <= 4, `size stayed bounded (${limiter.size()})`);

  // Even a caller that never lets a window expire cannot grow it past maxKeys.
  const frozen = clock();
  const strict = createRateLimiter({ limit: 1, windowMs: 60_000, maxKeys: 5 });
  for (let key = 0; key < 500; key += 1) strict.check(`spoofed-${key}`, frozen.now());
  assert.equal(strict.size(), 5);
});

test('invite limits are stated honestly and refuse only after a burst', () => {
  assert.deepEqual(inviteRateLimit, { limit: 5, windowMs: 60_000, maxKeys: 10_000 });
  const time = clock();
  const limiter = createRateLimiter(inviteRateLimit);
  assert.deepEqual(Array.from({ length: 6 }, () => limiter.check('same-account', time.now()).allowed),
    [true, true, true, true, true, false]);
});

test('nonsensical limits are rejected at construction', () => {
  assert.throws(() => createRateLimiter({ limit: 0, windowMs: 1_000 }), /positive/);
  assert.throws(() => createRateLimiter({ limit: 5, windowMs: 0 }), /positive/);
});
