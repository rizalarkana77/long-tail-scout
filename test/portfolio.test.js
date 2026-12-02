import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PaperPortfolio, START_CAPITAL } from '../src/portfolio.js';

const tok = (id, score, price = 1) => ({ id, symbol: id.toUpperCase(), score, price });

test('buys top-scored tokens up to max positions, keeps cash buffer', () => {
  const p = new PaperPortfolio();
  const scored = [tok('a', 90), tok('b', 85), tok('c', 80), tok('d', 75), tok('e', 70), tok('f', 65), tok('g', 40)];
  const decisions = p.rebalance(scored);
  assert.equal(Object.keys(p.positions).length, 5);
  assert.ok(!p.positions.g, 'below-threshold token must not be bought');
  assert.ok(p.cash >= START_CAPITAL * 0.09, `cash buffer kept, cash=${p.cash}`);
  assert.equal(decisions.filter((d) => d.action === 'BUY').length, 5);
  assert.ok(decisions.every((d) => d.reason.length > 0));
});

test('stop-loss sells a position down 25%', () => {
  const p = new PaperPortfolio();
  p.rebalance([tok('a', 90, 10)]);
  assert.ok(p.positions.a);
  const decisions = p.rebalance([tok('a', 90, 7)]); // −30%
  assert.ok(!p.positions.a, 'position closed');
  assert.ok(decisions.some((d) => d.action === 'SELL' && d.reason.includes('stop-loss')));
});

test('score collapse below 45 triggers sell', () => {
  const p = new PaperPortfolio();
  p.rebalance([tok('a', 90, 10)]);
  const decisions = p.rebalance([tok('a', 30, 10)]);
  assert.ok(!p.positions.a);
  assert.ok(decisions.some((d) => d.reason.includes('score fell')));
});

test('equity tracks price moves and benchmark uses SOL', () => {
  const p = new PaperPortfolio();
  p.benchmarkSolPrice = 100;
  p.rebalance([tok('a', 90, 10)]);
  const snap = p.snapshot({ a: 12 }, 110); // token +20%, SOL +10%
  assert.ok(snap.equity > START_CAPITAL);
  assert.equal(snap.benchmarkSolUsd, 11_000);
  assert.ok(snap.pnlPct > snap.benchmarkPnlPct);
});

test('state round-trips through toState/constructor', () => {
  const p = new PaperPortfolio();
  p.rebalance([tok('a', 90, 10)]);
  const p2 = new PaperPortfolio(p.toState());
  assert.deepEqual(Object.keys(p2.positions), ['a']);
  assert.equal(p2.cash, p.cash);
});
