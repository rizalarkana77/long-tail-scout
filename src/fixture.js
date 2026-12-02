/** Built-in fixture tokens for demo mode (no API key / offline). */
const spark = (base, drift, vol, n = 24) => {
  const out = [];
  let v = base;
  for (let i = 0; i < n; i++) { v *= 1 + drift + Math.sin(i * 1.7) * vol; out.push(Math.round(v * 1e6) / 1e6); }
  return out;
};

export const FIXTURE_TOKENS = [
  { id: 'demo-orca-like', symbol: 'ORCX', name: 'Orca-like DEX (demo)', price: 1.42, change1h: 2.1, change24h: 11.4, volume24h: 8_400_000, liquidityUsd: null, marketCap: 96_000_000, poolAgeHours: null, sparkline: spark(1.2, 0.006, 0.01), source: 'fixture', mint: null },
  { id: 'demo-jito-like', symbol: 'JITX', name: 'Liquid staking (demo)', price: 2.05, change1h: 0.8, change24h: 5.2, volume24h: 12_900_000, liquidityUsd: null, marketCap: 210_000_000, poolAgeHours: null, sparkline: spark(1.9, 0.003, 0.008), source: 'fixture', mint: null },
  { id: 'demo-new-pool', symbol: 'NEWP', name: 'Fresh launch pool (demo)', price: 0.0031, change1h: 18.5, change24h: 64.0, volume24h: 420_000, liquidityUsd: 85_000, marketCap: 3_100_000, poolAgeHours: 0.6, sparkline: spark(0.002, 0.03, 0.05), source: 'fixture', mint: 'DemoMint1111111111111111111111111111111111' },
  { id: 'demo-thin', symbol: 'THIN', name: 'Thin liquidity (demo)', price: 0.00042, change1h: -3.2, change24h: 8.9, volume24h: 9_800, liquidityUsd: 4_200, marketCap: 180_000, poolAgeHours: 30, sparkline: spark(0.0004, 0.002, 0.03), source: 'fixture', mint: null },
  { id: 'demo-meme', symbol: 'MEMEX', name: 'Meme momentum (demo)', price: 0.018, change1h: 6.4, change24h: 28.7, volume24h: 3_700_000, liquidityUsd: 1_900_000, marketCap: 24_000_000, poolAgeHours: 400, sparkline: spark(0.012, 0.012, 0.02), source: 'fixture', mint: null },
  { id: 'demo-rwa', symbol: 'RWAX', name: 'Tokenized stock (demo)', price: 148.2, change1h: 0.3, change24h: 1.1, volume24h: 640_000, liquidityUsd: null, marketCap: 58_000_000, poolAgeHours: null, sparkline: spark(146, 0.0006, 0.002), source: 'fixture', mint: null },
  { id: 'demo-wash', symbol: 'WASH', name: 'Wash-volume suspect (demo)', price: 0.77, change1h: 1.0, change24h: 140.0, volume24h: 9_000_000, liquidityUsd: 60_000, marketCap: 2_000_000, poolAgeHours: 12, sparkline: spark(0.3, 0.05, 0.04), source: 'fixture', mint: null },
];

export const FIXTURE_SOL_PRICE = 72.25;
