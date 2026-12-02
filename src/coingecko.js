/**
 * CoinGecko API client.
 *
 * Two modes:
 *  - Pro (Analyst) key present: onchain endpoints on pro-api.coingecko.com
 *    (trending pools, new pools on Solana) — true long-tail discovery.
 *  - No key: free public API on api.coingecko.com (markets for the
 *    solana-ecosystem category + trending search). Majors and stablecoins
 *    are filtered out so the agent still focuses on the long tail.
 *
 * Every function returns normalized token records:
 * { id, symbol, name, price, change1h, change24h, volume24h,
 *   liquidityUsd, marketCap, poolAgeHours, sparkline, source, mint }
 */

const PUBLIC_BASE = 'https://api.coingecko.com/api/v3';
const PRO_BASE = 'https://pro-api.coingecko.com/api/v3';

const STABLES = new Set(['usdt', 'usdc', 'dai', 'usds', 'usde', 'pyusd', 'usd1', 'fdusd', 'tusd', 'usdd', 'eurc', 'sofid', 'usdy', 'usdg', 'rlusd', 'buidl', 'susds', 'usdf', 'aeur', 'usdt0']);
const isStable = (sym) => STABLES.has(sym) || /usd/.test(sym);

async function getJson(url, headers = {}) {
  const res = await fetch(url, { headers: { accept: 'application/json', ...headers } });
  if (!res.ok) throw new Error(`CoinGecko ${res.status} for ${url.split('?')[0]}`);
  return res.json();
}

export async function fetchSolPrice() {
  const j = await getJson(`${PUBLIC_BASE}/simple/price?ids=solana&vs_currencies=usd`);
  return j?.solana?.usd ?? null;
}

/** Pro onchain: trending + new pools on Solana. Requires Analyst key. */
export async function fetchOnchainPools(apiKey) {
  const headers = { 'x-cg-pro-api-key': apiKey };
  const urls = [
    `${PRO_BASE}/onchain/networks/solana/trending_pools?page=1`,
    `${PRO_BASE}/onchain/networks/solana/new_pools?page=1`,
  ];
  const seen = new Map();
  for (const url of urls) {
    const j = await getJson(url, headers);
    for (const pool of j?.data ?? []) {
      const a = pool.attributes ?? {};
      const base = pool.relationships?.base_token?.data?.id ?? '';
      const mint = base.replace(/^solana_/, '');
      const name = (a.name ?? '').split('/')[0].trim() || mint.slice(0, 6);
      const rec = {
        id: mint || pool.id,
        symbol: name.toUpperCase().slice(0, 12),
        name,
        price: Number(a.base_token_price_usd) || null,
        change1h: Number(a.price_change_percentage?.h1) || 0,
        change24h: Number(a.price_change_percentage?.h24) || 0,
        volume24h: Number(a.volume_usd?.h24) || 0,
        liquidityUsd: Number(a.reserve_in_usd) || null,
        marketCap: Number(a.market_cap_usd) || null,
        poolAgeHours: a.pool_created_at ? (Date.now() - Date.parse(a.pool_created_at)) / 3.6e6 : null,
        sparkline: [],
        source: 'coingecko-onchain',
        mint: mint || null,
      };
      if (rec.price && !seen.has(rec.id)) seen.set(rec.id, rec);
    }
  }
  return [...seen.values()];
}

/** Public fallback: solana-ecosystem markets, majors/stables removed. */
export async function fetchPublicMarkets() {
  const url = `${PUBLIC_BASE}/coins/markets?vs_currency=usd&category=solana-ecosystem`
    + '&order=market_cap_desc&per_page=100&page=1&sparkline=true&price_change_percentage=1h,24h';
  const rows = await getJson(url);
  return rows
    .filter((r) => r.id !== 'solana' && r.id !== 'wrapped-solana' && !isStable((r.symbol || '').toLowerCase()))
    .slice(10, 50) // skip the biggest names — we scout the long tail
    .map((r) => ({
      id: r.id,
      symbol: (r.symbol || '').toUpperCase(),
      name: r.name,
      price: r.current_price,
      change1h: r.price_change_percentage_1h_in_currency ?? 0,
      change24h: r.price_change_percentage_24h_in_currency ?? 0,
      volume24h: r.total_volume ?? 0,
      liquidityUsd: null, // not exposed by the public markets endpoint
      marketCap: r.market_cap ?? null,
      poolAgeHours: null,
      sparkline: r.sparkline_in_7d?.price ?? [],
      source: 'coingecko-public',
      mint: null,
    }));
}

/** Coin detail → Solana mint address (best effort, rate-limit friendly). */
export async function fetchCoinMint(id) {
  const j = await getJson(`${PUBLIC_BASE}/coins/${encodeURIComponent(id)}?localization=false&tickers=false&market_data=false&community_data=false&developer_data=false`);
  return j?.platforms?.solana || null;
}
