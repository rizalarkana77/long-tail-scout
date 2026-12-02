const $ = (id) => document.getElementById(id);
const fmt$ = (n) => n == null ? '–' : '$' + Number(n).toLocaleString(undefined, { maximumFractionDigits: 2 });
const fmtPct = (n) => n == null ? '–' : (n >= 0 ? '+' : '') + Number(n).toFixed(1) + '%';
const cls = (n) => n >= 0 ? 'pos' : 'neg';

async function load() {
  for (const url of ['data/state.json', 'data/demo.json']) {
    try { const r = await fetch(url); if (r.ok) return await r.json(); } catch {}
  }
  return null;
}

function sparkline(canvas, data, color = '#3fb68b') {
  if (!canvas || !data?.length) return;
  const ctx = canvas.getContext('2d');
  const w = canvas.width = canvas.clientWidth * 2, h = canvas.height = canvas.clientHeight * 2;
  const min = Math.min(...data), max = Math.max(...data), range = max - min || 1;
  ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.beginPath();
  data.forEach((v, i) => {
    const x = (i / (data.length - 1)) * w, y = h - ((v - min) / range) * (h - 8) - 4;
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  });
  ctx.stroke();
}

function equityChart(canvas, curve) {
  if (!canvas || !curve?.length) return;
  const ctx = canvas.getContext('2d');
  const w = canvas.width = canvas.clientWidth * 2, h = canvas.height = canvas.clientHeight * 2;
  const all = curve.flatMap((p) => [p.equity, p.benchmark]);
  const min = Math.min(...all) * 0.995, max = Math.max(...all) * 1.005, range = max - min || 1;
  const line = (key, color) => {
    ctx.strokeStyle = color; ctx.lineWidth = 2.5; ctx.beginPath();
    curve.forEach((p, i) => {
      const x = curve.length === 1 ? w / 2 : (i / (curve.length - 1)) * w;
      const y = h - ((p[key] - min) / range) * (h - 16) - 8;
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    });
    ctx.stroke();
  };
  line('benchmark', '#8b9bab');
  line('equity', '#3fb68b');
  ctx.fillStyle = '#8b9bab'; ctx.font = '22px sans-serif';
  ctx.fillText('— portfolio', 12, 26); ctx.fillText('— SOL benchmark', 12, 54);
}

(async () => {
  const s = await load();
  if (!s) { document.body.insertAdjacentHTML('beforeend', '<p style="padding:2rem">No snapshot found. Run <code>npm run scout</code> first.</p>'); return; }

  $('mode').textContent = 'mode: ' + s.mode;
  $('updated').textContent = 'updated: ' + new Date(s.generatedAt).toLocaleString();
  $('wallet').textContent = 'agent wallet: ' + (s.agentWallet ? s.agentWallet.slice(0, 6) + '…' + s.agentWallet.slice(-4) : '–');

  const p = s.portfolio;
  $('equity').textContent = fmt$(p.equity);
  $('pnl').innerHTML = `<span class="${cls(p.pnlPct)}">${fmtPct(p.pnlPct)} (${fmt$(p.pnlUsd)})</span>`;
  $('bench').innerHTML = `<span class="${cls(p.benchmarkPnlPct)}">${fmtPct(p.benchmarkPnlPct)}</span>`;
  $('cash').textContent = fmt$(p.cash);
  $('solprice').textContent = fmt$(s.solPrice);

  equityChart($('equity-chart'), s.equityCurve);

  $('positions').querySelector('tbody').innerHTML = p.positions.length
    ? p.positions.map((x) => `<tr><td>${x.symbol}</td><td>${fmt$(x.valueUsd)}</td><td>${fmt$(x.entryPrice)}</td><td>${fmt$(x.price)}</td><td class="${cls(x.pnlPct)}">${fmtPct(x.pnlPct)}</td><td>${x.entryScore ?? '–'}</td></tr>`).join('')
    : '<tr><td colspan="6" style="color:var(--muted)">No open positions — agent is holding cash.</td></tr>';

  $('feed').innerHTML = s.tokens.slice(0, 24).map((t, i) => `
    <div class="card">
      <h3>${t.symbol} <span style="float:right">${t.score}/100</span></h3>
      <div>${t.name}</div>
      <div class="price">${fmt$(t.price)} · 1h <span class="${cls(t.change1h)}">${fmtPct(t.change1h)}</span> · 24h <span class="${cls(t.change24h)}">${fmtPct(t.change24h)}</span></div>
      <div class="price" style="color:var(--muted)">vol ${fmt$(t.volume24h)}${t.liquidityUsd ? ' · liq ' + fmt$(t.liquidityUsd) : ''}${t.marketCap ? ' · mcap ' + fmt$(t.marketCap) : ''}</div>
      <div class="scorebar"><i class="${t.score >= 60 ? '' : t.score >= 45 ? 'mid' : 'low'}" style="width:${t.score}%"></i></div>
      <canvas data-spark="${i}"></canvas>
      ${t.flags?.length ? `<div class="flags">⚠ ${t.flags.join(' · ')}</div>` : ''}
    </div>`).join('');
  document.querySelectorAll('[data-spark]').forEach((c) => {
    const t = s.tokens[Number(c.dataset.spark)];
    sparkline(c, t.sparkline?.slice(-48), t.change24h >= 0 ? '#3fb68b' : '#e5534b');
  });

  $('decisions').innerHTML = s.decisionLog.length
    ? s.decisionLog.slice(0, 30).map((d) => `<li><span class="badge ${d.action}">${d.action}</span> <strong>${d.symbol}</strong> ${fmt$(d.usd)} @ ${fmt$(d.price)} — ${d.reason} <span style="color:var(--muted)">(${new Date(d.at).toLocaleString()})</span></li>`).join('')
    : '<li style="color:var(--muted)">No decisions yet.</li>';
})();
