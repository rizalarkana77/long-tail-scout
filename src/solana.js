/** Minimal Solana JSON-RPC helpers (public mainnet endpoint by default). */

async function rpc(url, method, params) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  if (!res.ok) throw new Error(`Solana RPC ${res.status}`);
  const j = await res.json();
  if (j.error) throw new Error(`Solana RPC error: ${j.error.message}`);
  return j.result;
}

/** Total supply of an SPL mint — sanity check that the mint is real. */
export async function getTokenSupply(rpcUrl, mint) {
  const r = await rpc(rpcUrl, 'getTokenSupply', [mint]);
  return { amount: r?.value?.amount ?? null, decimals: r?.value?.decimals ?? null, uiAmount: r?.value?.uiAmount ?? null };
}

export async function getSolBalance(rpcUrl, address) {
  const r = await rpc(rpcUrl, 'getBalance', [address]);
  return (r?.value ?? 0) / 1e9;
}
