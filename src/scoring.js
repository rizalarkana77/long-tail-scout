/**
 * Token scoring, 0–100. Documented in README ("Scoring formula").
 *
 *  Size / liquidity      0–30   log10 scale on liquidityUsd (onchain) or marketCap (public)
 *  Volume 24h            0–25   log10 scale
 *  Momentum              0–25   1h change (0–10) + 24h change (0–15), saturating
 *  Age / maturity        0–10   pools <1h old score 0; ramps to full at 7 days
 *  Base                  10     every priced token starts here
 *  Risk penalties       −0..40  thin liquidity, wash-volume anomaly, parabolic pumps
 */
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const logScore = (v, max, floor, ceil) => {
  if (!v || v <= 0) return 0;
  return clamp(((Math.log10(v) - floor) / (ceil - floor)) * max, 0, max);
};

export function scoreToken(t) {
  const flags = [];
  const sizeUsd = t.liquidityUsd ?? t.marketCap;
  const size = logScore(sizeUsd, 30, 4, 8.5); // $10k → 0, ~$300M → 30
  const volume = logScore(t.volume24h, 25, 3, 7.5); // $1k → 0, ~$30M → 25

  const mom1h = clamp(((t.change1h ?? 0) + 5) / 15, 0, 1) * 10; // −5%→0, +10%→10
  const mom24h = clamp(((t.change24h ?? 0) + 10) / 40, 0, 1) * 15; // −10%→0, +30%→15
  const momentum = mom1h + mom24h;

  let age = 5; // unknown age (public API) → neutral
  if (t.poolAgeHours != null) {
    age = clamp(Math.log10(Math.max(t.poolAgeHours, 0.01) / 1) / Math.log10(168), 0, 1) * 10;
    if (t.poolAgeHours < 1) flags.push('brand-new pool (<1h)');
  }

  let penalty = 0;
  if (sizeUsd != null && sizeUsd < 10_000) { penalty += 20; flags.push('very thin liquidity/market cap (<$10k)'); }
  else if (sizeUsd != null && sizeUsd < 50_000) { penalty += 10; flags.push('thin liquidity/market cap (<$50k)'); }
  if (t.marketCap && t.volume24h > 3 * t.marketCap) { penalty += 10; flags.push('anomalous volume (>3× market cap)'); }
  if ((t.change24h ?? 0) > 100) { penalty += 10; flags.push('parabolic 24h move (>100%)'); }
  if ((t.change1h ?? 0) < -15) { penalty += 8; flags.push('sharp 1h drop (<−15%)'); }

  const score = Math.round(clamp(10 + size + volume + momentum + age - penalty, 0, 100));
  return {
    score,
    breakdown: {
      size: Math.round(size * 10) / 10,
      volume: Math.round(volume * 10) / 10,
      momentum: Math.round(momentum * 10) / 10,
      age: Math.round(age * 10) / 10,
      penalty,
    },
    flags,
  };
}

export const BUY_THRESHOLD = 60;
export const SELL_THRESHOLD = 45;
