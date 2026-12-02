import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { config } from './env.js';
import { fetchOnchainPools, fetchPublicMarkets, fetchSolPrice, fetchCoinMint } from './coingecko.js';
import { getTokenSupply } from './solana.js';
import { scoreToken } from './scoring.js';
import { PaperPortfolio } from './portfolio.js';
import { FIXTURE_TOKENS, FIXTURE_SOL_PRICE } from './fixture.js';

export const AGENT_WALLET = '35zvpEnvQ6aQSAN7DCbUC5pZruyCrZrqVJJkvmfyfb46';
const STATE_PATH = join(config.root, 'data', 'state.json');
const HISTORY_PATH = join(config.root, 'data', 'history.json');

function readJson(path, fallback) {
  try { return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : fallback; }
  catch { return fallback; }
}
function writeJson(path, obj) {
  mkdirSync(join(config.root, 'data'), { recursive: true });
  writeFileSync(path, JSON.stringify(obj, null, 2));
}

async function collectTokens({ demo }) {
  if (demo) return { tokens: FIXTURE_TOKENS, solPrice: FIXTURE_SOL_PRICE, mode: 'demo-fixture' };
  const solPrice = await fetchSolPrice().catch(() => null);
  if (config.apiKey) {
    try {
      const tokens = await fetchOnchainPools(config.apiKey);
      if (tokens.length) return { tokens, solPrice, mode: 'live-onchain (Pro key)' };
    } catch (e) {
      console.warn(`[scout] onchain endpoints failed (${e.message}) — falling back to public API`);
    }
  }
  const tokens = await fetchPublicMarkets();
  return { tokens, solPrice, mode: 'live-public' };
}

/**
 * Onchain enrichment: resolve the Solana mint + verify supply via Solana RPC.
 * In public-API mode the solana-ecosystem category also lists multi-chain
 * tokens, so only tokens with a confirmed Solana mint are buyable; onchain
 * mode tokens come from Solana pools directly and are always buyable.
 */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function enrich(scored, mode) {
  let budget = 10; // coin-detail calls for the top candidates only
  for (const t of scored) {
    t.buyable = mode !== 'live-public';
    if (budget <= 0) continue;
    try {
      if (!t.mint && t.source === 'coingecko-public') {
        budget--;
        try { t.mint = await fetchCoinMint(t.id); }
        catch { // public API rate limit → back off and retry twice
          await sleep(4000); t.mint = await fetchCoinMint(t.id).catch(() => null);
          if (!t.mint) { await sleep(6000); t.mint = await fetchCoinMint(t.id).catch(() => null); }
        }
        await sleep(2000); // stay friendly to the free public API
      }
      if (t.mint) {
        const supply = await getTokenSupply(config.rpcUrl, t.mint);
        t.supplyUi = supply.uiAmount;
        t.mintVerified = supply.amount != null;
        t.buyable = t.mintVerified;
      } else if (t.source === 'coingecko-public') {
        t.flags.push('no Solana mint found');
      }
    } catch { /* enrichment is optional */ }
  }
}

export async function runCycle({ demo = false } = {}) {
  const now = new Date().toISOString();
  const { tokens, solPrice, mode } = await collectTokens({ demo });

  const scored = tokens
    .filter((t) => t.price > 0)
    .map((t) => ({ ...t, ...scoreToken(t) }))
    .sort((a, b) => b.score - a.score);

  if (!demo) await enrich(scored, mode);

  const prev = readJson(STATE_PATH, null);
  const portfolio = new PaperPortfolio(prev?.portfolioState ?? null);
  if (portfolio.benchmarkSolPrice == null && solPrice) portfolio.benchmarkSolPrice = solPrice;

  const decisions = portfolio.rebalance(scored, now);
  const prices = Object.fromEntries(scored.map((t) => [t.id, t.price]));
  const snap = portfolio.snapshot(prices, solPrice);

  const history = readJson(HISTORY_PATH, { equityCurve: [], decisionLog: [] });
  history.equityCurve.push({ at: now, equity: snap.equity, benchmark: snap.benchmarkSolUsd });
  history.decisionLog = [...decisions, ...history.decisionLog].slice(0, 200);
  writeJson(HISTORY_PATH, history);

  const state = {
    generatedAt: now,
    mode,
    agentWallet: AGENT_WALLET,
    solPrice,
    tokens: scored,
    portfolio: snap,
    portfolioState: portfolio.toState(),
    equityCurve: history.equityCurve.slice(-96),
    decisionLog: history.decisionLog,
    lastCycleDecisions: decisions,
  };
  writeJson(STATE_PATH, state);
  return state;
}
