/* Small chart helpers. Everything is plain SVG/HTML, no external libraries, so the demo works offline. */
const COLOR = { cy: '#22d3ee', vi: '#a78bfa', mg: '#f472b6', am: '#fbbf24', em: '#34d399', ro: '#fb7185' };
const RISK_COLOR = { Low: '#34d399', Medium: '#fbbf24', High: '#fb7185' };
const riskOf = f => (f > 60 ? 'High' : f > 20 ? 'Medium' : 'Low');

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmtTime = d => d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const fmtDT = d => d.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
const fmtNum = n => (n >= 1e6 ? (n / 1e6).toFixed(n % 1e6 ? 1 : 0) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(n % 1e3 ? 1 : 0) + 'K' : String(n));

function badge(risk) { return `<span class="badge" style="--c:${RISK_COLOR[risk]}">${risk}</span>`; }

/* horizontal bars. items: [{label, value, color, key}] */
function hbars(items, { act = '', max, fmt = v => v } = {}) {
  const m = max || Math.max(1, ...items.map(i => i.value));
  return items.map(i => `
    <div class="hbar ${act ? '' : 'static'}" ${act ? `data-act="${act}" data-key="${esc(i.key ?? i.label)}"` : ''}>
      <div class="nm">${esc(i.label)}</div>
      <div class="tr"><div class="fl" style="--c:${i.color};width:${(i.value / m) * 100}%"></div></div>
      <div class="vl">${fmt(i.value)}</div>
    </div>`).join('');
}

/* donut. parts: [{label, value, color}] */
function donut(parts, centerTop, centerBottom) {
  const total = parts.reduce((s, p) => s + p.value, 0) || 1;
  const R = 78, C = 2 * Math.PI * R;
  let off = 0;
  const arcs = parts.map(p => {
    const len = (p.value / total) * C;
    const s = `<circle cx="110" cy="110" r="${R}" fill="none" stroke="${p.color}" stroke-width="26"
      stroke-dasharray="${Math.max(0, len - 3)} ${C}" stroke-dashoffset="${-off}" transform="rotate(-90 110 110)"
      data-tip="${esc(p.label)}: <b>${p.value}</b> (${Math.round((p.value / total) * 100)}%)" style="cursor:default"/>`;
    off += len; return s;
  }).join('');
  return `<svg viewBox="0 0 220 220" width="100%" style="max-width:260px;display:block;margin:0 auto">
    <circle cx="110" cy="110" r="${R}" fill="none" stroke="rgba(255,255,255,.06)" stroke-width="26"/>
    ${arcs}
    <text x="110" y="112" text-anchor="middle" font-size="40" font-weight="800" fill="#fff" font-family="DejaVu Sans Mono,monospace">${centerTop}</text>
    <text x="110" y="136" text-anchor="middle" font-size="13" fill="#a9b4d6">${centerBottom}</text></svg>
    <div class="legend" style="justify-content:center;margin-top:14px">${parts.map(p => `<span style="--c:${p.color}"><i></i>${p.label} · ${p.value}</span>`).join('')}</div>`;
}

/* tiny bar sparkline */
function spark(values, color, w = 110, h = 30) {
  const m = Math.max(1, ...values), bw = w / values.length;
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${values.map((v, i) =>
    `<rect x="${i * bw + 1}" y="${h - (v / m) * (h - 3) - 2}" width="${Math.max(2, bw - 3)}" height="${(v / m) * (h - 3) + 2}" rx="2" fill="${color}" opacity=".85"/>`).join('')}</svg>`;
}

/* The signature chart: one row per attacker, one bubble per alert.
   mode 'time' = real clock position, 'even' = alerts evenly spaced (readable when attacks come in separate bursts). */
function timeline(alerts, ips, mode) {
  const rowH = 54, left = 190, right = 34, top = 16, W = 1100;
  const H = top + ips.length * rowH + 52;
  const sorted = [...alerts].sort((a, b) => a.t - b.t);
  sorted.forEach((a, i) => (a._o = i));
  const t0 = sorted[0].t, t1 = sorted[sorted.length - 1].t, span = Math.max(1, t1 - t0);
  const pad = 26;
  const x = a => left + pad + (mode === 'even' ? a._o / Math.max(1, sorted.length - 1) : (a.t - t0) / span) * (W - left - right - pad * 2);
  const row = new Map(ips.map((ip, i) => [ip.ip, i]));
  let g = '';
  ips.forEach((ip, i) => {
    const y = top + i * rowH + rowH / 2;
    g += `<line x1="${left}" x2="${W - right}" y1="${y}" y2="${y}" stroke="rgba(150,165,255,.14)" stroke-dasharray="3 7"/>
          <g class="ytick" data-act="ip" data-key="${esc(ip.ip)}"><text x="${left - 16}" y="${y + 5}" text-anchor="end" font-size="15" font-weight="700" fill="#dbe3ff" font-family="DejaVu Sans Mono,monospace">${esc(ip.ip)}</text></g>`;
  });
  const ticks = 6;
  for (let k = 0; k <= ticks; k++) {
    const frac = k / ticks, px = left + pad + frac * (W - left - right - pad * 2);
    const label = new Date(mode === 'even' ? sorted[Math.round(frac * (sorted.length - 1))].t : t0 + frac * span);
    g += `<line x1="${px}" x2="${px}" y1="${top}" y2="${H - 38}" stroke="rgba(150,165,255,.08)"/>
          <text x="${px}" y="${H - 12}" text-anchor="middle" font-size="13" fill="#6f7aa3">${fmtDT(label)}</text>`;
  }
  const dots = sorted.map(a => {
    const cy = top + row.get(a.src_ip) * rowH + rowH / 2;
    const r = 6 + Math.sqrt(a.failures) * 1.45;
    const c = RISK_COLOR[a.risk];
    return `<circle class="dot" cx="${x(a).toFixed(1)}" cy="${cy}" r="${r.toFixed(1)}" fill="${c}" fill-opacity=".62" stroke="${c}" stroke-width="1.6"
      data-id="${a._id}" data-ord="${a._o}" data-act="alert"/>`;
  }).join('');
  return `<div class="tl-wrap"><svg id="tlsvg" viewBox="0 0 ${W} ${H}" width="100%" style="min-width:760px">${g}${dots}</svg></div>`;
}

/* multi-series line chart. series: [{name,color,points:[{x,y}]}] */
function lineChart(series, { xfmt = v => v, yfmt = v => v, ylabel = '' } = {}) {
  const W = 760, H = 330, L = 70, R = 24, T = 20, B = 52;
  const xs = [...new Set(series.flatMap(s => s.points.map(p => p.x)))].sort((a, b) => a - b);
  const ymax = Math.max(...series.flatMap(s => s.points.map(p => p.y))) * 1.12 || 1;
  const px = v => L + (xs.length === 1 ? 0.5 : xs.indexOf(v) / (xs.length - 1)) * (W - L - R);
  const py = v => T + (1 - v / ymax) * (H - T - B);
  let g = '';
  for (let i = 0; i <= 4; i++) {
    const yv = (ymax * i) / 4, y = py(yv);
    g += `<line x1="${L}" x2="${W - R}" y1="${y}" y2="${y}" stroke="rgba(150,165,255,.13)"/><text x="${L - 10}" y="${y + 4}" text-anchor="end" font-size="12" fill="#6f7aa3">${yfmt(+yv.toFixed(1))}</text>`;
  }
  xs.forEach(v => { g += `<text x="${px(v)}" y="${H - 22}" text-anchor="middle" font-size="12" fill="#a9b4d6">${xfmt(v)}</text>`; });
  g += `<text x="${(L + W - R) / 2}" y="${H - 2}" text-anchor="middle" font-size="12" fill="#6f7aa3">events processed</text>`;
  g += `<text x="14" y="${T + 10}" font-size="12" fill="#6f7aa3">${ylabel}</text>`;
  series.forEach(s => {
    const pts = [...s.points].sort((a, b) => a.x - b.x);
    g += `<polyline fill="none" stroke="${s.color}" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round" points="${pts.map(p => `${px(p.x)},${py(p.y)}`).join(' ')}"/>`;
    pts.forEach(p => { g += `<circle cx="${px(p.x)}" cy="${py(p.y)}" r="6" fill="${s.color}" stroke="#070816" stroke-width="2.5" data-tip="${esc(s.name)}<br>${xfmt(p.x)} events → <b>${yfmt(p.y)}</b>"/>`; });
  });
  return `<svg viewBox="0 0 ${W} ${H}" width="100%">${g}</svg>
    <div class="legend" style="margin-top:8px">${series.map(s => `<span style="--c:${s.color}"><i></i>${esc(s.name)}</span>`).join('')}</div>`;
}
