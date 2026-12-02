import { BUY_THRESHOLD, SELL_THRESHOLD } from './scoring.js';

/**
 * $10,000 paper portfolio. Rules (documented in README):
 *  - Hold at most MAX_POSITIONS tokens, equal-weight among them,
 *    keeping CASH_BUFFER of equity in cash.
 *  - Buy: score ≥ BUY_THRESHOLD (60), highest scores first.
 *  - Sell: score < SELL_THRESHOLD (45) OR position PnL ≤ −25% (stop-loss).
 *  - Rebalance to equal weight every cycle; every action is logged
 *    with a human-readable reason.
 * Benchmark: holding SOL from inception with the same $10,000.
 */
export const START_CAPITAL = 10_000;
export const MAX_POSITIONS = 5;
export const CASH_BUFFER = 0.10;
export const STOP_LOSS = -0.25;

export class PaperPortfolio {
  constructor(state = null) {
    this.cash = state?.cash ?? START_CAPITAL;
    this.positions = state?.positions ?? {}; // id → {symbol, qty, entryPrice, entryScore, openedAt}
    this.benchmarkSolPrice = state?.benchmarkSolPrice ?? null;
    this.createdAt = state?.createdAt ?? new Date().toISOString();
  }

  equity(prices) {
    let v = this.cash;
    for (const [id, p] of Object.entries(this.positions)) {
      const px = prices[id] ?? p.entryPrice;
      v += p.qty * px;
    }
    return v;
  }

  positionPnl(id, price) {
    const p = this.positions[id];
    if (!p || !price) return 0;
    return price / p.entryPrice - 1;
  }

  benchmarkValue(solPrice) {
    if (!this.benchmarkSolPrice || !solPrice) return START_CAPITAL;
    return (START_CAPITAL / this.benchmarkSolPrice) * solPrice;
  }

  /**
   * One rebalance pass. `scored` = tokens with {id, symbol, price, score}.
   * Returns decision entries [{action, id, symbol, usd, price, reason}].
   */
  rebalance(scored, now = new Date().toISOString()) {
    const decisions = [];
    const byId = new Map(scored.map((t) => [t.id, t]));
    const prices = Object.fromEntries(scored.map((t) => [t.id, t.price]));

    // 1) Exits: stop-loss or score collapse (or token vanished from feed).
    const soldThisCycle = new Set();
    for (const id of Object.keys(this.positions)) {
      const p = this.positions[id];
      const t = byId.get(id);
      const price = t?.price ?? p.entryPrice;
      const pnl = this.positionPnl(id, price);
      let reason = null;
      if (!t) reason = 'token dropped out of the scout feed';
      else if (pnl <= STOP_LOSS) reason = `stop-loss hit (${(pnl * 100).toFixed(1)}%)`;
      else if (t.score < SELL_THRESHOLD) reason = `score fell to ${t.score} (< ${SELL_THRESHOLD})`;
      if (reason) {
        const usd = p.qty * price;
        this.cash += usd;
        decisions.push({ action: 'SELL', id, symbol: p.symbol, usd: round2(usd), price, reason, at: now });
        delete this.positions[id];
        soldThisCycle.add(id); // no same-cycle re-entry after an exit
      }
    }

    // 2) Target set: current survivors + best new candidates, equal weight.
    const candidates = scored
      .filter((t) => t.price > 0 && t.score >= BUY_THRESHOLD && t.buyable !== false && !soldThisCycle.has(t.id))
      .sort((a, b) => b.score - a.score)
      .slice(0, MAX_POSITIONS);
    const targetIds = new Set(candidates.map((t) => t.id));
    // Keep survivors that still qualify even if a hotter token appeared.
    for (const id of Object.keys(this.positions)) {
      if (targetIds.size < MAX_POSITIONS) targetIds.add(id);
    }

    const equityNow = this.equity(prices);
    const targetEach = targetIds.size ? (equityNow * (1 - CASH_BUFFER)) / targetIds.size : 0;

    // 3) Trim overweight positions first (frees cash for buys).
    for (const id of [...targetIds]) {
      const p = this.positions[id];
      if (!p) continue;
      const price = prices[id] ?? p.entryPrice;
      const value = p.qty * price;
      if (value > targetEach * 1.15) {
        const sellUsd = value - targetEach;
        p.qty -= sellUsd / price;
        this.cash += sellUsd;
        decisions.push({ action: 'TRIM', id, symbol: p.symbol, usd: round2(sellUsd), price, reason: 'rebalance to equal weight', at: now });
      }
    }

    // 4) Buys / top-ups toward target weight.
    for (const id of targetIds) {
      const t = byId.get(id);
      const price = prices[id];
      if (!price) continue;
      const p = this.positions[id];
      const value = p ? p.qty * price : 0;
      const need = Math.min(targetEach - value, this.cash);
      if (need > 25) {
        const qty = need / price;
        if (p) { p.qty += qty; }
        else this.positions[id] = { symbol: t?.symbol ?? id, qty, entryPrice: price, entryScore: t?.score ?? null, openedAt: now };
        this.cash -= need;
        decisions.push({
          action: p ? 'ADD' : 'BUY', id, symbol: t?.symbol ?? id, usd: round2(need), price,
          reason: p ? 'rebalance to equal weight' : `score ${t?.score} ≥ ${BUY_THRESHOLD}`, at: now,
        });
      }
    }
    return decisions;
  }

  snapshot(prices, solPrice) {
    const equity = this.equity(prices);
    const bench = this.benchmarkValue(solPrice);
    return {
      cash: round2(this.cash),
      equity: round2(equity),
      pnlUsd: round2(equity - START_CAPITAL),
      pnlPct: round2(((equity / START_CAPITAL) - 1) * 100),
      benchmarkSolUsd: round2(bench),
      benchmarkPnlPct: round2(((bench / START_CAPITAL) - 1) * 100),
      positions: Object.entries(this.positions).map(([id, p]) => {
        const price = prices[id] ?? p.entryPrice;
        return {
          id, symbol: p.symbol, qty: p.qty, entryPrice: p.entryPrice, price,
          valueUsd: round2(p.qty * price), pnlPct: round2(this.positionPnl(id, price) * 100),
          entryScore: p.entryScore, openedAt: p.openedAt,
        };
      }),
    };
  }

  toState() {
    return { cash: this.cash, positions: this.positions, benchmarkSolPrice: this.benchmarkSolPrice, createdAt: this.createdAt };
  }
}

export const round2 = (n) => Math.round(n * 100) / 100;
