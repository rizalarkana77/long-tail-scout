import { loadEnv, config } from './env.js';
import { runCycle } from './agent.js';

loadEnv();
const args = new Set(process.argv.slice(2));
const demo = args.has('--demo');
const once = args.has('--once');

function report(state) {
  const p = state.portfolio;
  console.log(`\n[scout] cycle @ ${state.generatedAt} — mode: ${state.mode}`);
  console.log(`[scout] SOL $${state.solPrice ?? 'n/a'} · tokens scored: ${state.tokens.length}`);
  console.log('[scout] top 5:');
  for (const t of state.tokens.slice(0, 5)) {
    console.log(`  ${String(t.score).padStart(3)}  ${t.symbol.padEnd(8)} $${t.price}  24h ${t.change24h?.toFixed(1)}%  vol $${Math.round(t.volume24h).toLocaleString()}`);
  }
  console.log(`[scout] portfolio: equity $${p.equity.toLocaleString()} (PnL ${p.pnlPct}% vs SOL benchmark ${p.benchmarkPnlPct}%) · cash $${p.cash.toLocaleString()} · positions ${p.positions.length}`);
  for (const d of state.lastCycleDecisions) {
    console.log(`  → ${d.action} ${d.symbol} $${d.usd} @ $${d.price} — ${d.reason}`);
  }
  if (!state.lastCycleDecisions.length) console.log('  → no trades this cycle');
}

async function cycle() {
  try { report(await runCycle({ demo })); }
  catch (e) { console.error(`[scout] cycle failed: ${e.message}`); }
}

await cycle();
if (!once) {
  const ms = config.intervalMinutes * 60_000;
  console.log(`[scout] agent loop running every ${config.intervalMinutes} min — Ctrl+C to stop`);
  setInterval(cycle, ms);
}
