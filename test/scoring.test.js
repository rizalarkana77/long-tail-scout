import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scoreToken } from '../src/scoring.js';

const base = { id: 'x', symbol: 'X', price: 1, change1h: 0, change24h: 0, volume24h: 1_000_000, liquidityUsd: null, marketCap: 50_000_000, poolAgeHours: null };

test('healthy mid-cap token scores in buy range', () => {
  const { score } = scoreToken({ ...base, change1h: 3, change24h: 15 });
  assert.ok(score >= 60, `expected >=60, got ${score}`);
});

test('thin liquidity is penalized and flagged', () => {
  const { score, flags } = scoreToken({ ...base, marketCap: 5_000, volume24h: 500 });
  assert.ok(score < 45, `expected <45, got ${score}`);
  assert.ok(flags.some((f) => f.includes('thin')));
});

test('parabolic pump gets risk penalty', () => {
  const calm = scoreToken({ ...base, change24h: 20 }).score;
  const pumped = scoreToken({ ...base, change24h: 150 });
  assert.ok(pumped.flags.some((f) => f.includes('parabolic')));
  assert.ok(pumped.score < calm + 5);
});

test('brand-new pool scores lower on age than a mature pool', () => {
  const fresh = scoreToken({ ...base, poolAgeHours: 0.2 }).breakdown.age;
  const mature = scoreToken({ ...base, poolAgeHours: 500 }).breakdown.age;
  assert.ok(fresh < mature);
});

test('score is always within 0..100', () => {
  const extreme = scoreToken({ ...base, change1h: 999, change24h: 999, volume24h: 1e12, marketCap: 1e12 });
  assert.ok(extreme.score >= 0 && extreme.score <= 100);
  const dead = scoreToken({ ...base, change1h: -99, change24h: -99, volume24h: 0, marketCap: 1 });
  assert.ok(dead.score >= 0 && dead.score <= 100);
});
