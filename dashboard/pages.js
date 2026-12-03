/* Page renderers. Each returns an HTML string; app.js mounts it and wires the clicks. */
const ICON = {
  home: 'M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  users: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM9 12l2 2 4-4',
  brain: 'M12 3a4 4 0 0 0-4 4 4 4 0 0 0-3 6 4 4 0 0 0 4 5 3 3 0 0 0 6 0 4 4 0 0 0 4-5 4 4 0 0 0-3-6 4 4 0 0 0-4-4zM12 3v18',
  flow: 'M3 12h6l3-7 3 14 3-7h3',
  flask: 'M9 3h6M10 3v6L4 19a2 2 0 0 0 2 3h12a2 2 0 0 0 2-3l-6-10V3'
};
const ico = n => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${ICON[n]}"/></svg>`;

const NAV = [
  { group: 'LIVE DATA' },
  { id: 'overview', label: 'Overview', icon: 'home' },
  { id: 'attackers', label: 'Attackers', icon: 'users' },
  { group: 'HOW WE DETECT' },
  { id: 'detection', label: 'Detection rules', icon: 'shield' },
  { id: 'ml', label: 'Rules vs ML', icon: 'brain' },
  { id: 'pipeline', label: 'Pipeline', icon: 'flow' },
  { group: 'RESEARCH' },
  { id: 'experiments', label: 'Experiments', icon: 'flask' }
];

const panel = (title, info, body, head = '') =>
  `<section class="panel"><header><h3>${title}</h3>${head}</header>${info ? `<p class="info">${info}</p>` : ''}${body}</section>`;
const head = (title, sub, extra = '') => `<div class="head"><div><h1>${title}</h1><p>${sub}</p></div>${extra}</div>`;
const empty = html => `<div class="empty">${html}</div>`;

/* ---------- data helpers ---------- */
function visible() {
  return S.alerts.filter(a => S.risks.has(a.risk) && (S.rule === 'all' || a.rule === S.rule) && (!S.q || a.src_ip.includes(S.q.trim())));
}
function ipStats(list) {
  const m = new Map();
  [...list].sort((a, b) => a.t - b.t).forEach(a => {
    if (!m.has(a.src_ip)) m.set(a.src_ip, { ip: a.src_ip, times: 0, worst: 0, first: a.t, last: a.t, fails: [], rules: new Set() });
    const e = m.get(a.src_ip);
    e.times++; e.worst = Math.max(e.worst, a.failures); e.last = a.t; e.fails.push(a.failures); e.rules.add(a.rule);
  });
  return [...m.values()].map(e => ({ ...e, risk: riskOf(e.worst) })).sort((a, b) => b.times - a.times || b.worst - a.worst);
}

function filterBar() {
  const rules = [...new Set(S.alerts.map(a => a.rule))];
  return `<div class="filters">
    ${['High', 'Medium', 'Low'].map(r => `<button class="chip ${S.risks.has(r) ? 'on' : ''}" style="--c:${RISK_COLOR[r]}" data-act="risk" data-key="${r}"><i></i>${r} risk</button>`).join('')}
    ${rules.length > 1 ? `<select data-act="rule">${['all', ...rules].map(r => `<option value="${esc(r)}" ${S.rule === r ? 'selected' : ''}>${r === 'all' ? 'All rules' : 'Rule: ' + esc(r)}</option>`).join('')}</select>` : ''}
    <span class="spacer"></span>
    <input class="input" id="search" placeholder="Search an IP address…" value="${esc(S.q)}" style="width:230px">
  </div>`;
}

/* ---------- OVERVIEW ---------- */
function pageOverview() {
  if (!S.alerts.length) return head('Overview', 'Live view of password-guessing attacks caught by Spark.') +
    panel('Nothing detected yet', '', empty('No alerts in the database yet.<br>Start the producer and the streaming detector, then press <b>Refresh data</b>.'));
  const list = visible(), ips = ipStats(list);
  let body = head('Threat overview', 'Every bubble below is one alert raised by Spark. Click a bubble or an IP to see who it is and what it did.') + filterBar();
  if (!list.length) return body + panel('No alerts match these filters', '', empty('Turn a risk level back on or clear the search box.'));

  const worst = list.reduce((m, a) => (a.failures > m.failures ? a : m), list[0]);
  const high = list.filter(a => a.risk === 'High').length;
  body += `<div class="hero ${high ? '' : 'calm'}"><div class="pulse">${ico('shield')}</div>
    <p><b>${ips.length} computer${ips.length > 1 ? 's' : ''}</b> tried to break in by guessing passwords, and Spark caught them <b>${list.length} times</b>.
    The fastest was <em class="mono">${esc(worst.src_ip)}</em> with <em>${worst.failures} wrong passwords in one minute</em>,
    ${(worst.failures / 10).toFixed(1)}× the alert limit of 10.</p></div>`;

  body += `<div class="grid g4" style="margin-bottom:20px">
    ${[['Attacking computers', ips.length, 'Different IP addresses that were flagged', '--k:#22d3ee'],
       ['Alerts raised', list.length, 'Times a computer crossed the limit', '--k:#a78bfa'],
       ['Fastest attack', worst.failures, 'Wrong passwords in one minute', '--k:#f472b6'],
       ['High-risk alerts', high, 'More than 60 guesses a minute: look first', '--k:#fb7185']]
      .map(([l, v, s, c]) => `<div class="kpi" style="${c}"><div class="lab">${l}</div><div class="val" data-end="${v}">0</div><div class="sub">${s}</div></div>`).join('')}
  </div>`;

  body += panel('Attack timeline', 'Each row is one attacker. Each bubble is one alert. <b>Bigger bubble = more password guesses.</b> Hover for details, click to open the attacker.',
    `<div class="legend" style="margin-bottom:10px">
       ${['High', 'Medium', 'Low'].map(r => `<span style="--c:${RISK_COLOR[r]}"><i></i>${r}</span>`).join('')}
       <span style="margin-left:auto;color:var(--dim)" id="replayCount"></span></div>` +
    timeline(list, ips, S.spacing),
    `<div style="display:flex;gap:10px;flex-wrap:wrap">
       <div class="seg"><button class="${S.spacing === 'even' ? 'on' : ''}" data-act="spacing" data-key="even">Even spacing</button><button class="${S.spacing === 'time' ? 'on' : ''}" data-act="spacing" data-key="time">Real time</button></div>
       <button class="btn hot" data-act="replay" id="replayBtn">▶ Replay attack</button></div>`);

  const top = ips.slice(0, 6).map(i => ({ label: i.ip, value: i.times, color: RISK_COLOR[i.risk], key: i.ip }));
  const byRisk = ['Low', 'Medium', 'High'].map(r => ({ label: r, value: list.filter(a => a.risk === r).length, color: RISK_COLOR[r] }));
  const rc = {}; list.forEach(a => (rc[a.rule] = (rc[a.rule] || 0) + 1));
  const rules = Object.entries(rc).map(([k, v], i) => ({ label: k, value: v, color: [COLOR.cy, COLOR.vi, COLOR.mg, COLOR.am][i % 4] }));
  body += `<div class="grid g3">
    ${panel('Most persistent attackers', 'Ranked by how often they were caught. Click one.', hbars(top, { act: 'ip' }))}
    ${panel('How serious are the alerts?', 'Low up to 20 guesses/min, Medium 21 to 60, High above 60.', donut(byRisk, list.length, 'alerts'))}
    ${panel('Which rule caught them?', 'Spark can apply several detection rules at once.', hbars(rules))}
  </div>`;
  return body;
}

/* ---------- ATTACKERS ---------- */
function pageAttackers() {
  if (!S.alerts.length) return head('Attackers', 'Every computer that was flagged.') + panel('No data', '', empty('No alerts yet.'));
  const list = visible();
  const k = S.sort.key, dir = S.sort.dir;
  const ips = ipStats(list).sort((a, b) => {
    const va = k === 'ip' ? a.ip : k === 'risk' ? a.worst : a[k], vb = k === 'ip' ? b.ip : k === 'risk' ? b.worst : b[k];
    return (va > vb ? 1 : va < vb ? -1 : 0) * dir;
  });
  const th = (key, label) => `<th data-act="sort" data-key="${key}">${label}${k === key ? (dir > 0 ? ' ▲' : ' ▼') : ''}</th>`;
  return head('Attackers', 'One row per computer. Click a row to see its full story. Click a column title to sort.') + filterBar() +
    panel(`${ips.length} attacker${ips.length === 1 ? '' : 's'}`, '', ips.length ? `<table>
      <thead><tr>${th('ip', 'IP address')}${th('risk', 'Risk')}${th('times', 'Times caught')}${th('worst', 'Fastest / min')}<th>Pattern</th>${th('first', 'First seen')}${th('last', 'Last seen')}</tr></thead>
      <tbody>${ips.map(i => `<tr class="row" data-act="ip" data-key="${esc(i.ip)}">
        <td class="ip">${esc(i.ip)}</td><td>${badge(i.risk)}</td><td>${i.times}</td><td class="mono">${i.worst}</td>
        <td>${spark(i.fails, RISK_COLOR[i.risk])}</td><td>${fmtDT(new Date(i.first))}</td><td>${fmtDT(new Date(i.last))}</td></tr>`).join('')}</tbody></table>`
      : empty('No attackers match these filters.'));
}

/* ---------- DRAWER (one attacker) ---------- */
function drawerHTML(ip) {
  const list = S.alerts.filter(a => a.src_ip === ip).sort((a, b) => a.t - b.t);
  if (!list.length) return '';
  const st = ipStats(list)[0];
  const meaning = st.risk === 'High'
    ? `This computer guessed up to <b>${st.worst} passwords in one minute</b>, ${(st.worst / 10).toFixed(1)}× the alert limit. A person typing cannot go that fast, so it is almost certainly an automated cracking tool. Block it first.`
    : st.risk === 'Medium'
    ? `This computer guessed up to <b>${st.worst} passwords in one minute</b>. That is above the alert limit of 10 but below the fastest attackers. Keep watching it.`
    : `This computer only just crossed the limit (<b>${st.worst} guesses a minute</b>). It may be a misconfigured script or a very careful attacker.`;
  return `<button class="x" data-act="close">×</button>
    ${badge(st.risk)}<h2>${esc(ip)}</h2>
    <div class="say">${meaning}</div>
    <div class="stat3"><div><b>${st.times}</b><span>Times caught</span></div><div><b>${st.worst}</b><span>Fastest / min</span></div><div><b>${st.rules.size}</b><span>Rules hit</span></div></div>
    <h3 style="margin:22px 0 4px">Password guesses in each alert</h3>
    <p class="info" style="color:var(--dim);font-size:.9rem;margin-bottom:10px">Each bar is one alert, oldest to newest.</p>
    ${spark(st.fails, RISK_COLOR[st.risk], 440, 80)}
    <div style="margin-top:20px">
      <div class="kv"><span>First seen</span><b>${fmtDT(new Date(st.first))}</b></div>
      <div class="kv"><span>Last seen</span><b>${fmtDT(new Date(st.last))}</b></div>
      <div class="kv"><span>Rules that caught it</span><b>${[...st.rules].map(esc).join(', ')}</b></div>
    </div>`;
}

/* ---------- DETECTION ---------- */
function pageDetection() {
  const r = S.results.rules, a = S.ruleMode === 'a';
  const rules = [
    ['A', 'Fast brute force', COLOR.cy, '10+ failed logins from one IP in 60 seconds', 'Catches the classic attack: a tool hammering passwords as fast as it can.', 'Feeds this dashboard'],
    ['B', 'Slow brute force', COLOR.vi, '20+ failed logins from one IP in 10 minutes', 'Catches attackers who slow down on purpose to stay under Rule A.', ''],
    ['C', 'Distributed attack', COLOR.mg, '20+ failures on one account from 5+ IPs in 60 seconds', 'Catches botnets: many computers each guessing a little, all at the same account.', ''],
    ['P', 'Port scan', COLOR.am, '15+ different ports touched by one IP in a time window', 'Catches the “knocking on every door” step that often comes before an attack.', '']
  ];
  return head('Detection rules', 'The exact logic Spark uses to decide that something is an attack. No black box.') +
    `<div class="grid g4" style="margin-bottom:20px">${rules.map(([l, n, c, cond, why, tag]) => `
      <div class="rule" style="--c:${c}">${tag ? `<span class="badge tag" style="--c:#34d399">${tag}</span>` : ''}
        <div class="letter">${l}</div><h4>${n}</h4><div class="cond">${cond}</div><p>${why}</p></div>`).join('')}</div>` +
    panel('Why more than one rule?', 'Flip the switch to see what happens when we use only Rule A, and when we add Rules B and C.',
      `<div class="grid g21" style="align-items:center">
        <div>
          <div class="bignum" style="color:${a ? COLOR.am : COLOR.em}">${a ? r.rule_a_recall : r.all_rules_recall}%</div>
          <div style="color:var(--dim);margin-top:6px">of real attacks caught (recall)</div>
          <div class="meter"><i style="width:${a ? r.rule_a_recall : r.all_rules_recall}%"></i></div>
          <div style="display:flex;gap:26px;color:var(--dim)">
            <span>False alarms<br><b class="mono" style="color:var(--ink);font-size:1.5rem">${a ? r.rule_a_false_positives : r.all_rules_false_positives}</b></span>
            ${a ? `<span>Slow and spread-out attacks caught<br><b class="mono" style="color:var(--ro);font-size:1.5rem">0 of ${r.slow_distributed_missed_by_a.split(' ').pop()}</b></span>` : ''}
          </div>
        </div>
        <div>
          <div class="note"><span>💡</span><div>Rule A alone is perfect against fast attacks but is <b>blind to slow and distributed ones</b>.
          Adding Rules B and C lifts recall from ${r.rule_a_recall}% to ${r.all_rules_recall}% for only
          ${r.all_rules_false_positives - r.rule_a_false_positives} extra false alarms.</div></div>
        </div></div>`,
      `<div class="seg"><button class="${a ? 'on' : ''}" data-act="rulemode" data-key="a">Rule A only</button><button class="${!a ? 'on' : ''}" data-act="rulemode" data-key="all">Rules A + B + C</button></div>`);
}

/* ---------- RULES vs ML ---------- */
function pageML() {
  const m = S.results.ml, d = S.results.dataset, cur = m[S.mlMode], metric = S.cmpMetric;
  const mrows = [['Accuracy', cur.accuracy], ['Weighted F1', cur.weighted_f1], ['Macro F1', cur.macro_f1]];
  const cmp = S.results.rules_vs_ml.map(x => {
    const rv = x.rule[metric], mv = x.ml[metric];
    const w = rv === mv ? 'tie' : rv > mv ? 'Rule' : 'ML';
    return `<div class="pgroup"><div class="nm">${x.attack}<br><span class="${w === 'tie' ? '' : 'win'}" style="font-size:.8rem">${w === 'tie' ? 'Tie' : w + ' wins'}</span></div>
      <div><div class="pbar" style="--c:${COLOR.am}"><span>Rule</span><div class="t"><i style="width:${rv * 100}%"></i></div><b>${rv.toFixed(3)}</b></div>
           <div class="pbar" style="--c:${COLOR.vi}"><span>ML</span><div class="t"><i style="width:${mv * 100}%"></i></div><b>${mv.toFixed(3)}</b></div></div></div>`;
  }).join('');
  return head('Rules vs machine learning', `A Random Forest trained in Spark MLlib on ${fmtNum(d.rows)} real network flows (CICIDS2017), compared with the simple threshold rules.`) +
    `<div class="grid g3" style="margin-bottom:20px">
      ${[['Trees in the forest', d.trees, '--k:#a78bfa'], ['Attack types learned', d.attack_types, '--k:#22d3ee'], ['Training rows', fmtNum(d.rows), '--k:#f472b6']]
        .map(([l, v, c]) => `<div class="kpi" style="${c}"><div class="lab">${l}</div><div class="val">${v}</div></div>`).join('')}</div>` +
    panel('Model quality', 'Class weighting makes the model pay more attention to rare attacks.',
      `${mrows.map(([l, v]) => `<div class="hbar static" style="grid-template-columns:140px 1fr 70px"><div class="nm" style="font-family:inherit">${l}</div><div class="tr"><div class="fl" style="--c:${l === 'Macro F1' ? COLOR.mg : COLOR.cy};width:${v * 100}%"></div></div><div class="vl">${v.toFixed(3)}</div></div>`).join('')}
       <div class="note" style="margin-top:14px"><span>💡</span><div><b>Why Macro F1 matters most.</b> Normal traffic is 80% of the data, so accuracy looks great even if the model misses rare attacks.
       Macro F1 treats every attack type equally: weighting lifted it from 0.665 to 0.732.</div></div>`,
      `<div class="seg"><button class="${S.mlMode === 'baseline' ? 'on' : ''}" data-act="mlmode" data-key="baseline">Baseline</button><button class="${S.mlMode === 'weighted' ? 'on' : ''}" data-act="mlmode" data-key="weighted">Class-weighted</button></div>`) +
    panel('Who wins, the rule or the model?', `<b>Precision</b> shows how many innocent computers were wrongly flagged: higher is better. <b>Recall</b> is 1.0 for both because each attack type has only one real attacker in this dataset.`,
      cmp, `<div class="seg"><button class="${metric === 'precision' ? 'on' : ''}" data-act="cmp" data-key="precision">Precision</button><button class="${metric === 'recall' ? 'on' : ''}" data-act="cmp" data-key="recall">Recall</button></div>`);
}

/* ---------- PIPELINE ---------- */
const NODES = {
  src:    { x: 10,   y: 160, t: 'Attack sources', s: 'logs and attacks', c: COLOR.ro, d: 'Where events come from: real Hydra and Nmap attacks from a Kali container, a labelled synthetic log generator, and the public CICIDS2017 dataset.', st: 'Built' },
  kafka:  { x: 188,  y: 160, t: 'Kafka', s: 'event stream', c: '#60a5fa', d: 'Receives every log line the moment it happens and keeps it in topics (auth-logs, firewall-logs, ground-truth). Both the batch and streaming paths read from here.', st: 'Built' },
  hdfs:   { x: 366,  y: 36,  t: 'HDFS', s: 'permanent storage', c: COLOR.am, d: 'Stores the raw logs and the CICIDS2017 data permanently on 2 DataNodes with replication 2, so nothing is lost when containers restart.', st: 'Built' },
  batch:  { x: 544,  y: 36,  t: 'Spark batch', s: 'cold path · MLlib', c: COLOR.mg, d: 'Reads stored logs from HDFS, applies the rules, trains the Random Forest and produces the evaluation numbers used in the paper.', st: 'Built' },
  stream: { x: 544,  y: 284, t: 'Spark Streaming', s: 'hot path', c: COLOR.mg, d: 'Reads Kafka continuously and checks every 60-second window. It raises an alert within seconds of an attack starting.', st: 'Built' },
  detect: { x: 722,  y: 160, t: 'Rules + ML', s: 'detection', c: COLOR.vi, d: 'Rules A, B, C and the port-scan rule plus the Random Forest decide whether a pattern is an attack.', st: 'Built' },
  mongo:  { x: 900,  y: 160, t: 'MongoDB', s: '', c: COLOR.em, d: 'Stores every alert so it can be queried instantly. This dashboard reads from here.', st: 'Built' },
  dash:   { x: 1078, y: 160, t: 'This dashboard', s: 'browser', c: COLOR.cy, d: 'export_alerts.py copies the alerts from MongoDB to alerts.json, serve.py serves it, and this page draws it.', st: 'Built' }
};
function pagePipeline() {
  NODES.mongo.s = `${S.alerts.length} alerts stored`;
  const W = 140, Hh = 92;
  const mid = (k, side) => { const n = NODES[k]; return side === 'r' ? [n.x + W, n.y + Hh / 2] : side === 'l' ? [n.x, n.y + Hh / 2] : side === 't' ? [n.x + W / 2, n.y] : [n.x + W / 2, n.y + Hh]; };
  const link = (a, b, c, as = 'r', bs = 'l') => {
    const [x1, y1] = mid(a, as), [x2, y2] = mid(b, bs), dx = (x2 - x1) / 2;
    const p = `M${x1},${y1} C${x1 + dx},${y1} ${x2 - dx},${y2} ${x2},${y2}`;
    return `<path d="${p}" fill="none" stroke="${c}" stroke-opacity=".28" stroke-width="10"/>
      <path class="flow" d="${p}" fill="none" stroke="${c}" stroke-width="3"/>
      <circle r="6" fill="#fff"><animateMotion dur="${2.4 + Math.random()}s" repeatCount="indefinite" path="${p}"/></circle>`;
  };
  const links = link('src', 'kafka', '#60a5fa') + link('kafka', 'hdfs', COLOR.am) + link('hdfs', 'batch', COLOR.am) + link('kafka', 'stream', COLOR.mg) +
    link('batch', 'detect', COLOR.vi) + link('stream', 'detect', COLOR.vi) + link('detect', 'mongo', COLOR.em) + link('mongo', 'dash', COLOR.cy);
  const nodes = Object.entries(NODES).map(([k, n]) => `<g class="node ${S.node === k ? 'on' : ''}" data-act="node" data-key="${k}" style="--c:${n.c}">
    <rect x="${n.x}" y="${n.y}" width="${W}" height="${Hh}" rx="20" fill="#0c1030" stroke="${n.c}" stroke-width="2"/>
    <rect x="${n.x}" y="${n.y}" width="${W}" height="${Hh}" rx="20" fill="${n.c}" fill-opacity=".1"/>
    <text x="${n.x + W / 2}" y="${n.y + 42}" text-anchor="middle" font-size="16" font-weight="800">${n.t}</text>
    <text x="${n.x + W / 2}" y="${n.y + 66}" text-anchor="middle" font-size="13" fill="#a9b4d6" style="fill:#a9b4d6">${esc(n.s)}</text></g>`).join('');
  const sel = NODES[S.node];
  return head('Pipeline', 'How one log line travels from an attacker to this screen. Click any box.') +
    panel('Data flow', 'The pink path is the <b>hot path</b> (live, streaming). The amber path is the <b>cold path</b> (stored first, processed later).',
      `<svg class="pipe" viewBox="0 0 1264 400" width="100%" style="min-width:820px">${links}${nodes}
        <text x="632" y="392" text-anchor="middle" font-size="13" style="fill:#6f7aa3">Everything runs in Docker Compose on one machine: 1 Kafka broker · 1 NameNode + 2 DataNodes · 1 Spark master + 2 workers · 1 MongoDB</text></svg>`) +
    panel(sel.t, '', `<p style="font-size:1.08rem;line-height:1.65;color:var(--ink)">${sel.d}</p><div style="margin-top:12px"><span class="badge" style="--c:${sel.c}">${sel.st}</span></div>`);
}

/* ---------- EXPERIMENTS ---------- */
function pageExperiments() {
  const R = S.results;
  const todo = (what, file) => empty(`No results yet.<br>Run <span class="code">${file}</span> and put the numbers into <span class="code">results.json</span> under <span class="code">"${what}"</span>.<br>The chart appears here automatically.`);
  const cols = [COLOR.cy, COLOR.vi, COLOR.mg, COLOR.am];
  let sc;
  const runs = R.scalability && R.scalability.runs ? R.scalability.runs : [];
  if (runs.length) {
    const sizes = [...new Set(runs.map(r => r.events))];
    if (sizes.length === 1) {
      sc = hbars([...runs].sort((x, y) => x.workers - y.workers).map((r, i) => ({ label: `${r.workers} worker${r.workers > 1 ? 's' : ''}`, value: r.seconds, color: cols[i % 4] })), { fmt: v => v + 's' }) +
        `<div class="note" style="margin-top:14px"><span>💡</span><div>Tested on <b>${fmtNum(sizes[0])} rows</b>. Here, <b>more workers were slower, not faster</b>. Likely cause: the data is small and all workers share one laptop, so the cost of coordinating workers is bigger than the benefit of splitting the work. Larger data sizes are needed to show a speed-up.</div></div>`;
    } else {
      const byW = {};
      runs.forEach(r => (byW[r.workers] = byW[r.workers] || []).push({ x: r.events, y: r.seconds }));
      sc = lineChart(Object.keys(byW).sort().map((w, i) => ({ name: `${w} worker${w > 1 ? 's' : ''}`, color: cols[i % 4], points: byW[w] })), { xfmt: fmtNum, yfmt: v => v + 's', ylabel: 'seconds' });
    }
  } else sc = todo('scalability', 'benchmark_scalability.py');
  let st;
  if (R.streaming && R.streaming.batch && R.streaming.streaming) {
    const B = R.streaming.batch, M = R.streaming.streaming, b = B.latency_seconds, s = M.latency_seconds;
    st = `<div class="grid g21"><div><div class="bignum" style="color:${COLOR.am}">${b}s</div><div style="color:var(--dim);margin-top:6px">Batch · time to first alert</div><div style="color:var(--faint);font-size:.88rem;margin-top:4px">${esc(B.scope || '')}</div></div>
      <div><div class="bignum" style="color:${COLOR.mg}">${s}s</div><div style="color:var(--dim);margin-top:6px">Streaming · time to alert</div><div style="color:var(--faint);font-size:.88rem;margin-top:4px">${esc(M.scope || '')}</div></div></div>
      <div class="note" style="margin-top:18px"><span>💡</span><div>Streaming raised alerts about <b>${b && s ? (b / s).toFixed(0) : '?'}× sooner</b>. Note the two timings start and stop at different points: the batch figure covers the whole pipeline, the streaming figure only Kafka to MongoDB. It shows the idea, but is not a like-for-like measurement.</div></div>`;
  } else st = todo('streaming', 'measure_streaming_latency.py');
  return head('Experiments', 'The three questions the research paper answers.') +
    panel('1 · Does it scale?', 'Time to process more events, with 1, 2 or 3 Spark workers. A line that falls as workers are added means adding machines helps.', sc) +
    panel('2 · Batch or streaming?', 'How long after an attack starts does each approach raise the alert?', st) +
    panel('3 · Rules or machine learning?', 'Answered on the <b>Rules vs ML</b> page.', `<button class="btn on" data-act="go" data-key="ml">Open the comparison →</button>`);
}

const PAGES = { overview: pageOverview, attackers: pageAttackers, detection: pageDetection, ml: pageML, pipeline: pagePipeline, experiments: pageExperiments };
