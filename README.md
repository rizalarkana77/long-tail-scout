# 🦎 Long Tail Scout

**An autonomous AI agent that scouts long-tail Solana tokens with the CoinGecko API and manages a $10,000 paper portfolio — no human in the loop.**

Built for the **Long Tail Hackathon** (CoinGecko API × Superteam, AI Agents track).

Every cycle the agent:

1. **Discovers** Solana long-tail tokens — trending & new pools via the CoinGecko onchain API (Analyst/Pro key), or the `solana-ecosystem` market category via the free public API.
2. **Verifies** each candidate on-chain: resolves its Solana mint from CoinGecko and confirms the mint's supply through a public Solana RPC (`getTokenSupply`). Tokens without a verified Solana mint are never bought in public-API mode.
3. **Scores** every token 0–100 (liquidity/size, volume, momentum, age, risk penalties).
4. **Decides & acts**: rebalances a $10,000 paper portfolio into the top-scored tokens, enforces a −25% stop-loss, and logs every decision with a human-readable reason.
5. **Publishes** a JSON snapshot that powers a live dashboard: scored token feed, portfolio PnL vs a SOL benchmark, equity curve, and the agent's decision log.

> Market data: **Data by Coingecko API**

## Quick start

Requires Node.js ≥ 20. No dependencies, no build step.

```bash
# 1. Run one agent cycle (works with no API key — public API + Solana RPC)
npm run scout

# 2. Run the agent continuously (every 5 minutes)
npm run agent

# 3. Open the dashboard
npm run serve          # → http://localhost:8787

# 4. Offline demo with built-in fixture data
npm run demo && npm run serve

# Tests
npm test
```

### With a CoinGecko Analyst (Pro) key

Copy `env.example` to `.env` and set your key — the agent automatically switches to the onchain endpoints for true long-tail pool discovery:

```bash
cp env.example .env
# edit .env → COINGECKO_API_KEY=your-key
npm run scout
```

**Never commit `.env`** — it is git-ignored, and no API key exists anywhere in this repo.

## How it works

```
CoinGecko API ──► discovery ──► scoring ──► paper portfolio ──► data/state.json ──► dashboard
Solana RPC ─────► mint/supply verification ┘        │
                                                    └─► decision log (every trade + reason)
```

| Piece | File | What it does |
|---|---|---|
| API client | `src/coingecko.js` | Pro onchain pools (`x-cg-pro-api-key`) with automatic fallback to the free public API |
| Scoring | `src/scoring.js` | 0–100 token score (formula below) |
| Portfolio | `src/portfolio.js` | $10k paper portfolio: max 5 positions, equal weight, 10% cash buffer, −25% stop-loss |
| Solana RPC | `src/solana.js` | `getTokenSupply` mint verification via public mainnet RPC |
| Agent | `src/agent.js` | One full cycle: discover → verify → score → rebalance → snapshot |
| CLI | `src/cli.js` | `--once` single cycle, or loop every `SCOUT_INTERVAL_MINUTES` (default 5) |
| Dashboard | `docs/` | Static HTML/CSS/JS, canvas charts, zero build step |

### CoinGecko endpoints used

| Mode | Endpoint | Purpose |
|---|---|---|
| Pro | `GET pro-api.coingecko.com/api/v3/onchain/networks/solana/trending_pools` | Trending Solana pools (price, liquidity, volume, pool age) |
| Pro | `GET pro-api.coingecko.com/api/v3/onchain/networks/solana/new_pools` | Brand-new Solana pools |
| Public | `GET api.coingecko.com/api/v3/coins/markets?category=solana-ecosystem&sparkline=true` | Solana-ecosystem markets with 1h/24h change + 7d sparkline |
| Public | `GET api.coingecko.com/api/v3/coins/{id}` | Resolve the token's Solana mint address |
| Public | `GET api.coingecko.com/api/v3/simple/price?ids=solana` | SOL price for the benchmark |

### Scoring formula (0–100)

| Component | Range | How |
|---|---|---|
| Base | 10 | Every priced token |
| Size / liquidity | 0–30 | log₁₀ scale on pool liquidity (onchain) or market cap (public): $10k → 0, ~$300M → 30 |
| Volume 24h | 0–25 | log₁₀ scale: $1k → 0, ~$30M → 25 |
| Momentum | 0–25 | 1h change (0–10, −5%→0, +10%→10) + 24h change (0–15, −10%→0, +30%→15) |
| Age / maturity | 0–10 | Pool age, log scale: <1h → ~0, 7 days → 10 (unknown age = neutral 5) |
| Risk penalties | −0…40 | Liquidity/mcap <$10k: −20 · <$50k: −10 · volume >3× mcap (wash): −10 · 24h move >100% (parabolic): −10 · 1h drop <−15%: −8 |

### Portfolio rules

- **Buy** tokens scoring ≥ 60, highest first, max 5 positions, equal-weight, 10% of equity always kept in cash.
- **Sell** when a position's score falls below 45, when it drops out of the feed, or at a −25% stop-loss. A token sold in a cycle cannot be re-bought in the same cycle.
- **Benchmark**: holding SOL with the same $10,000 from inception.
- Every BUY / ADD / TRIM / SELL is written to the decision log with its reason.

## Dashboard

`npm run serve` → http://localhost:8787 — scored token feed with sparklines and risk flags, portfolio panel (equity, PnL, SOL benchmark, equity-curve chart, open positions), and the agent's full decision log. A hosted demo with fixture data is on GitHub Pages (see repo About). Every data panel carries the attribution **"Data by Coingecko API"**.

The agent's public Solana identity (read-only, paper trading only): `35zvpEnvQ6aQSAN7DCbUC5pZruyCrZrqVJJkvmfyfb46`.

## Disclaimer

Long Tail Scout is a **paper-trading research agent**. It never signs transactions, never touches real funds, and its scores are heuristics — not financial advice. Token data by Coingecko API.

## License

MIT
