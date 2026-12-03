/* State, data loading, routing and interactions. */
const S = {
  alerts: [], results: {}, page: 'overview',
  risks: new Set(['High', 'Medium', 'Low']), rule: 'all', q: '',
  spacing: 'even', sort: { key: 'times', dir: -1 },
  ruleMode: 'a', mlMode: 'weighted', cmpMetric: 'precision', node: 'kafka',
  replayTimer: null
};

const $ = id => document.getElementById(id);
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 1900); }

/* ---------- load ---------- */
async function load(manual) {
  let ok = true;
  try {
    const r = await fetch('alerts.json', { cache: 'no-store' });
    if (!r.ok) throw new Error(r.status);
    const raw = await r.json();
    S.alerts = (Array.isArray(raw) ? raw : []).map((a, i) => {
      const d = new Date(a.detected_at && a.detected_at.$date ? a.detected_at.$date : a.detected_at);
      return { ...a, src_ip: String(a.src_ip), failures: +a.failures || 0, rule: String(a.rule ?? 'A'), t: isNaN(d) ? i * 60000 : d.getTime(), _id: i, risk: riskOf(+a.failures || 0) };
    });
  } catch (e) { ok = false; S.alerts = []; }
  try { S.results = await (await fetch('results.json?t=' + Date.now())).json(); } catch (e) { S.results = S.results.rules ? S.results : fallbackResults(); }
  const c = $('conn');
  c.className = 'conn' + (ok ? '' : ' bad');
  c.querySelector('span').textContent = ok ? `Connected · ${S.alerts.length} alerts` : 'Cannot reach alerts.json';
  $('loaded').textContent = 'Updated ' + new Date().toLocaleTimeString();
  if (manual) toast(ok ? `Updated: ${S.alerts.length} alerts` : 'Could not read alerts.json. Is serve.py running?');
  render();
}
function fallbackResults() {
  return { dataset: { rows: 2830000, attack_types: 13, trees: 100 }, rules: { rule_a_recall: 66.5, all_rules_recall: 95.3, rule_a_false_positives: 11, all_rules_false_positives: 20, slow_distributed_missed_by_a: '301 of 301' },
    ml: { baseline: { accuracy: .985, weighted_f1: .984, macro_f1: .665 }, weighted: { accuracy: .972, weighted_f1: .979, macro_f1: .732 } }, rules_vs_ml: [] };
}

/* ---------- render ---------- */
function buildNav() {
  $('nav').innerHTML = NAV.map(n => n.group ? `<div class="navlabel">${n.group}</div>` :
    `<button class="navitem ${S.page === n.id ? 'on' : ''}" data-act="go" data-key="${n.id}">${ico(n.icon)}<span>${n.label}</span>${n.id === 'attackers' && S.alerts.length ? `<span class="count">${new Set(S.alerts.map(a => a.src_ip)).size}</span>` : ''}</button>`).join('');
}
function render() {
  stopReplay();
  const focused = document.activeElement && document.activeElement.id === 'search';
  const caret = focused ? document.activeElement.selectionStart : 0;
  buildNav();
  $('view').innerHTML = `<div class="page">${PAGES[S.page]()}</div>`;
  document.querySelectorAll('.kpi .val[data-end]').forEach(el => countUp(el, +el.dataset.end));
  if (focused && $('search')) { $('search').focus(); $('search').setSelectionRange(caret, caret); }
}
function go(p) { S.page = p; location.hash = p; render(); window.scrollTo({ top: 0 }); }
function countUp(el, end) {
  const t0 = performance.now();
  (function tick(n) { const p = Math.min(1, (n - t0) / 800); el.textContent = Math.round(end * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(tick); })(t0);
}

/* ---------- replay (demo feature) ---------- */
function stopReplay() {
  clearInterval(S.replayTimer); S.replayTimer = null;
  const b = $('replayBtn'); if (b) b.textContent = '▶ Replay attack';
  const c = $('replayCount'); if (c) c.textContent = '';
}
function toggleReplay() {
  if (S.replayTimer) { stopReplay(); document.querySelectorAll('.dot').forEach(d => d.classList.remove('hid')); return; }
  const dots = [...document.querySelectorAll('.dot')].sort((a, b) => a.dataset.ord - b.dataset.ord);
  if (!dots.length) return;
  dots.forEach(d => d.classList.add('hid'));
  $('replayBtn').textContent = '■ Stop';
  let i = 0; const step = Math.max(1, Math.ceil(dots.length / 90));
  S.replayTimer = setInterval(() => {
    for (let k = 0; k < step && i < dots.length; k++, i++) dots[i].classList.remove('hid');
    $('replayCount').textContent = `${i} of ${dots.length} alerts so far`;
    if (i >= dots.length) { clearInterval(S.replayTimer); S.replayTimer = null; $('replayBtn').textContent = '↻ Replay again'; }
  }, 70);
}

/* ---------- drawer ---------- */
function openDrawer(ip) { $('tip').classList.remove('on'); $('drawer').innerHTML = drawerHTML(ip); $('drawer').classList.add('on'); $('scrim').classList.add('on'); }
function closeDrawer() { $('drawer').classList.remove('on'); $('scrim').classList.remove('on'); }

/* ---------- events ---------- */
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const act = el.dataset.act, key = el.dataset.key;
  switch (act) {
    case 'go': closeDrawer(); go(key); break;
    case 'refresh': load(true); break;
    case 'risk': S.risks.has(key) ? S.risks.delete(key) : S.risks.add(key); if (!S.risks.size) S.risks.add(key); render(); break;
    case 'spacing': S.spacing = key; render(); break;
    case 'replay': toggleReplay(); break;
    case 'ip': openDrawer(key); break;
    case 'alert': openDrawer(S.alerts[+el.dataset.id].src_ip); break;
    case 'close': closeDrawer(); break;
    case 'sort': S.sort = { key, dir: S.sort.key === key ? -S.sort.dir : (key === 'ip' ? 1 : -1) }; render(); break;
    case 'rulemode': S.ruleMode = key; render(); break;
    case 'mlmode': S.mlMode = key; render(); break;
    case 'cmp': S.cmpMetric = key; render(); break;
    case 'node': S.node = key; render(); break;
  }
});
$('scrim').addEventListener('click', closeDrawer);
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeDrawer(); });
document.addEventListener('change', e => { if (e.target.dataset.act === 'rule') { S.rule = e.target.value; render(); } });
document.addEventListener('input', e => { if (e.target.id === 'search') { S.q = e.target.value; render(); } });

/* tooltips */
const tip = $('tip');
document.addEventListener('mousemove', e => {
  const dot = e.target.closest && e.target.closest('.dot');
  const t = e.target.closest && e.target.closest('[data-tip]');
  let html = '';
  if (dot) {
    const a = S.alerts[+dot.dataset.id];
    html = `<b>${esc(a.src_ip)}</b><br>${badge(a.risk)}<br><b>${a.failures}</b> wrong passwords in 60 s<br>Rule ${esc(a.rule)} · ${fmtDT(new Date(a.t))}<br><span style="color:#6f7aa3">Click for details</span>`;
  } else if (t) html = t.dataset.tip;
  if (!html) { tip.classList.remove('on'); return; }
  tip.innerHTML = html; tip.classList.add('on');
  const w = tip.offsetWidth, h = tip.offsetHeight;
  tip.style.left = Math.min(innerWidth - w - 12, e.clientX + 16) + 'px';
  tip.style.top = Math.min(innerHeight - h - 12, e.clientY + 16) + 'px';
});

/* start */
S.page = (location.hash.slice(1) in PAGES) ? location.hash.slice(1) : 'overview';
window.addEventListener('hashchange', () => { const p = location.hash.slice(1); if (p in PAGES && p !== S.page) { S.page = p; render(); } });
load(false);
