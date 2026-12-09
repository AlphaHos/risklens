/* RiskLens — Risk Register, Heat Map & ALE analysis
 * Plain JavaScript, no libraries. Data is kept in the browser (localStorage).
 *
 * Formulas (from the course lectures):
 *   Risk score  = Likelihood × Impact            (1–25)
 *   SLE         = AV × EF                        (Single Loss Expectancy)
 *   ALE         = SLE × ARO                      (Annualized Loss Expectancy)
 *   Net value   = ALE(before) − ALE(after) − annual control cost
 *   ROSI        = Net value / annual control cost
 */
(() => {
  'use strict';

  const STORE_KEY = 'risklens.v1';
  const LIKELIHOOD = ['', 'Rare', 'Unlikely', 'Possible', 'Likely', 'Almost certain'];
  const IMPACT = ['', 'Negligible', 'Minor', 'Moderate', 'Major', 'Severe'];

  const LEVELS = [
    { name: 'Low', max: 4, color: '#CFE8D8', text: '#1E5631' },
    { name: 'Medium', max: 9, color: '#FBE3A6', text: '#6B4E00' },
    { name: 'High', max: 16, color: '#F4A261', text: '#5A2A00' },
    { name: 'Critical', max: 25, color: '#C0392B', text: '#FFFFFF' },
  ];

  // Control suggestions per category (physical / technical / administrative, per Lecture 3)
  const SUGGEST = {
    'Malware': 'Technical: EDR/antivirus, patching, offline backups · Administrative: incident response plan',
    'Phishing / Social engineering': 'Administrative: security awareness training · Technical: MFA, email filtering',
    'Unauthorized access': 'Technical: MFA, least-privilege access, logging · Administrative: access reviews',
    'Data leak': 'Technical: encryption, DLP, data classification · Administrative: data handling policy',
    'Physical / Environmental': 'Physical: access cards, CCTV, locked server room, fire suppression',
    'System failure': 'Technical: redundancy, monitoring · Administrative: business continuity plan, tested restores',
    'Third-party / Vendor': 'Administrative: vendor risk assessment, contract security clauses',
    'Insider threat': 'Administrative: background checks, separation of duties · Technical: activity monitoring',
    'Other': 'Choose controls that lower likelihood (prevent) or impact (detect / recover).',
  };

  // ---------- storage (wrapped: storage can be unavailable) ----------
  const store = {
    load() {
      try { const raw = localStorage.getItem(STORE_KEY); return raw ? JSON.parse(raw) : null; }
      catch { return null; }
    },
    save(data) {
      try { localStorage.setItem(STORE_KEY, JSON.stringify(data)); } catch { /* ignore */ }
    },
  };

  // ---------- helpers ----------
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (v) => { const n = Number(v); return Number.isFinite(n) && n >= 0 ? n : 0; };
  const clamp15 = (v) => Math.min(5, Math.max(1, Math.round(num(v)) || 1));
  const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
  const pct = (n) => (Number.isFinite(n) ? (n * 100).toFixed(0) + '%' : '—');

  const levelOf = (score) => LEVELS.find((l) => score <= l.max) || LEVELS[LEVELS.length - 1];
  const sle = (av, ef) => num(av) * (Math.min(100, num(ef)) / 100);
  const ale = (av, ef, aro) => sle(av, ef) * num(aro);

  function calc(r) {
    const score = r.likelihood * r.impact;
    const resScore = r.resLikelihood * r.resImpact;
    const aleBefore = ale(r.av, r.ef, r.aro);
    const aleAfter = r.treatment === 'Accept' ? aleBefore : ale(r.av, r.ef2, r.aro2);
    const cost = num(r.controlCost);
    const net = aleBefore - aleAfter - cost;
    const rosi = cost > 0 ? net / cost : NaN;
    let decision;
    if (r.treatment === 'Accept') decision = 'Accepted';
    else if (cost === 0) decision = aleBefore > aleAfter ? 'Justified (no cost)' : 'No benefit';
    else decision = net > 0 ? 'Justified' : 'Not justified';
    return { score, level: levelOf(score).name, resScore, resLevel: levelOf(resScore).name,
      sle: sle(r.av, r.ef), aleBefore, aleAfter, cost, net, rosi, decision };
  }

  function normalize(r) {
    return {
      id: String(r.id || ''),
      title: String(r.title || '').trim(),
      asset: String(r.asset || '').trim(),
      threat: String(r.threat || '').trim(),
      category: SUGGEST[r.category] ? r.category : 'Other',
      owner: String(r.owner || '').trim(),
      likelihood: clamp15(r.likelihood),
      impact: clamp15(r.impact),
      av: num(r.av), ef: Math.min(100, num(r.ef)), aro: num(r.aro),
      treatment: ['Mitigate', 'Transfer', 'Accept', 'Avoid'].includes(r.treatment) ? r.treatment : 'Mitigate',
      controlType: ['Technical', 'Administrative', 'Physical'].includes(r.controlType) ? r.controlType : 'Technical',
      control: String(r.control || '').trim(),
      controlCost: num(r.controlCost),
      resLikelihood: clamp15(r.resLikelihood ?? r.likelihood),
      resImpact: clamp15(r.resImpact ?? r.impact),
      ef2: Math.min(100, num(r.ef2)), aro2: num(r.aro2),
      status: ['Open', 'In progress', 'Closed'].includes(r.status) ? r.status : 'Open',
    };
  }

  // ---------- sample data: a fictional hospital ----------
  const SAMPLE = {
    org: 'Al-Noor General Hospital (fictional case study)',
    risks: [
      { title: 'Ransomware encrypts patient records system', asset: 'Electronic patient records (EHR)', threat: 'Cybercriminal group', category: 'Malware', owner: 'IT Manager', likelihood: 4, impact: 5, av: 250000, ef: 60, aro: 0.5, treatment: 'Mitigate', controlType: 'Technical', control: 'EDR on all endpoints + daily offline backups + tested restore', controlCost: 18000, resLikelihood: 2, resImpact: 3, ef2: 10, aro2: 0.2, status: 'In progress' },
      { title: 'Staff credentials stolen through phishing e-mail', asset: 'Staff e-mail & hospital portal', threat: 'Phishing attacker', category: 'Phishing / Social engineering', owner: 'HR + IT', likelihood: 5, impact: 3, av: 60000, ef: 30, aro: 3, treatment: 'Mitigate', controlType: 'Administrative', control: 'Quarterly awareness training + MFA on portal', controlCost: 9000, resLikelihood: 3, resImpact: 2, ef2: 15, aro2: 0.8, status: 'Open' },
      { title: 'Former employee account still active', asset: 'Hospital information system', threat: 'Ex-employee', category: 'Unauthorized access', owner: 'IT Security', likelihood: 3, impact: 4, av: 120000, ef: 25, aro: 0.5, treatment: 'Mitigate', controlType: 'Technical', control: 'Role-based access + automatic disable on HR exit + monthly access review', controlCost: 4000, resLikelihood: 1, resImpact: 4, ef2: 25, aro2: 0.05, status: 'Open' },
      { title: 'Lab results sent to wrong patient by e-mail', asset: 'Laboratory results', threat: 'Human error', category: 'Data leak', owner: 'Lab Director', likelihood: 3, impact: 3, av: 40000, ef: 20, aro: 2, treatment: 'Mitigate', controlType: 'Administrative', control: 'Data handling policy + patient portal instead of e-mail', controlCost: 6000, resLikelihood: 1, resImpact: 3, ef2: 20, aro2: 0.3, status: 'Open' },
      { title: 'Unauthorized person enters server room', asset: 'Data center / server room', threat: 'Intruder / visitor', category: 'Physical / Environmental', owner: 'Facilities', likelihood: 2, impact: 4, av: 180000, ef: 30, aro: 0.2, treatment: 'Mitigate', controlType: 'Physical', control: 'Access-card lock + CCTV + visitor log', controlCost: 5000, resLikelihood: 1, resImpact: 4, ef2: 30, aro2: 0.05, status: 'Closed' },
      { title: 'Power outage stops the main servers', asset: 'Core servers', threat: 'Grid failure', category: 'System failure', owner: 'Facilities', likelihood: 4, impact: 4, av: 90000, ef: 15, aro: 6, treatment: 'Mitigate', controlType: 'Physical', control: 'UPS + generator with monthly test', controlCost: 15000, resLikelihood: 2, resImpact: 2, ef2: 5, aro2: 1, status: 'In progress' },
      { title: 'Cloud billing provider suffers a data breach', asset: 'Billing & insurance data', threat: 'Third-party compromise', category: 'Third-party / Vendor', owner: 'Finance', likelihood: 2, impact: 4, av: 70000, ef: 40, aro: 0.25, treatment: 'Transfer', controlType: 'Administrative', control: 'Cyber-insurance + security clauses in vendor contract', controlCost: 3000, resLikelihood: 2, resImpact: 2, ef2: 10, aro2: 0.25, status: 'Open' },
      { title: 'Old printers with default passwords on network', asset: 'Network printers', threat: 'Internal scanning', category: 'Unauthorized access', owner: 'IT Manager', likelihood: 2, impact: 1, av: 5000, ef: 10, aro: 0.5, treatment: 'Accept', controlType: 'Technical', control: 'Accepted — low impact; review next year', controlCost: 0, resLikelihood: 2, resImpact: 1, ef2: 10, aro2: 0.5, status: 'Open' },
    ],
  };

  // ---------- state ----------
  let state = { org: '', seq: 0, risks: [] };
  let sortKey = 'score', sortDir = -1, selectedCell = null, editingId = null;

  function nextId() { state.seq += 1; return 'R-' + String(state.seq).padStart(3, '0'); }
  function persist() { store.save(state); }

  function loadSample() {
    state = { org: SAMPLE.org, seq: 0, risks: [] };
    SAMPLE.risks.forEach((r) => state.risks.push(normalize({ ...r, id: nextId() })));
    persist(); renderAll();
  }

  // ---------- tabs ----------
  $$('.tab').forEach((b) => b.addEventListener('click', () => {
    $$('.tab').forEach((t) => t.classList.toggle('active', t === b));
    $$('.panel').forEach((p) => p.classList.toggle('active', p.id === b.dataset.tab));
  }));

  // ---------- dashboard ----------
  function renderDashboard() {
    const rows = state.risks.map((r) => ({ r, c: calc(r) }));
    const totalBefore = rows.reduce((s, x) => s + x.c.aleBefore, 0);
    const totalAfter = rows.reduce((s, x) => s + x.c.aleAfter, 0);
    const totalCost = rows.reduce((s, x) => s + (x.r.treatment === 'Accept' ? 0 : x.c.cost), 0);
    const highCrit = rows.filter((x) => x.c.level === 'High' || x.c.level === 'Critical').length;
    const open = state.risks.filter((r) => r.status !== 'Closed').length;

    $('#kpis').innerHTML = [
      ['Total risks', state.risks.length, `${open} open / in progress`],
      ['High + Critical', highCrit, 'need treatment first'],
      ['Total ALE (before)', money(totalBefore), 'expected yearly loss'],
      ['Total ALE (after)', money(totalAfter), 'with proposed controls'],
      ['Control budget / yr', money(totalCost), 'annual cost of controls'],
      ['Net yearly benefit', money(totalBefore - totalAfter - totalCost), totalBefore - totalAfter - totalCost >= 0 ? 'controls pay for themselves' : 'controls cost more than they save'],
    ].map(([l, v, s]) => `<div class="kpi"><div class="l">${l}</div><div class="v">${v}</div><div class="s">${s}</div></div>`).join('');

    const top = rows.sort((a, b) => b.c.score - a.c.score || b.c.aleBefore - a.c.aleBefore).slice(0, 5);
    $('#topRisks').innerHTML = top.length
      ? top.map(({ r, c }) => `<li><b>${esc(r.title)}</b><br><span class="badge lv-${c.level}">${c.level} · ${c.score}</span> &nbsp;<small>ALE ${money(c.aleBefore)} · ${esc(r.asset)}</small></li>`).join('')
      : '<li class="empty">No risks yet.</li>';

    const n = Math.max(1, state.risks.length);
    $('#levelBars').innerHTML = LEVELS.slice().reverse().map((l) => {
      const k = rows.filter((x) => x.c.level === l.name).length;
      return `<div class="bar-row"><span>${l.name}</span><div class="bar"><span style="width:${(k / n) * 100}%;background:${l.color}"></span></div><b>${k}</b></div>`;
    }).join('');
    $('#controlBars').innerHTML = ['Technical', 'Administrative', 'Physical'].map((t) => {
      const k = state.risks.filter((r) => r.controlType === t).length;
      return `<div class="bar-row"><span>${t}</span><div class="bar"><span style="width:${(k / n) * 100}%;background:#14213D"></span></div><b>${k}</b></div>`;
    }).join('');
  }

  // ---------- register ----------
  function renderRegister() {
    const q = $('#search').value.trim().toLowerCase();
    const lv = $('#filterLevel').value;
    let rows = state.risks.map((r) => ({ r, c: calc(r) }));
    if (q) rows = rows.filter(({ r }) => [r.id, r.title, r.asset, r.threat, r.category, r.owner, r.control].join(' ').toLowerCase().includes(q));
    if (lv) rows = rows.filter(({ c }) => c.level === lv);
    const val = ({ r, c }) => ({ score: c.score, ale: c.aleBefore }[sortKey] ?? r[sortKey]);
    rows.sort((a, b) => { const x = val(a), y = val(b); return (x > y ? 1 : x < y ? -1 : 0) * sortDir; });

    $('#regBody').innerHTML = rows.map(({ r, c }) => `
      <tr>
        <td>${esc(r.id)}</td>
        <td><b>${esc(r.title)}</b><br><small>${esc(r.category)}${r.owner ? ' · ' + esc(r.owner) : ''} · ${esc(r.status)}</small></td>
        <td>${esc(r.asset)}</td>
        <td title="${LIKELIHOOD[r.likelihood]}">${r.likelihood}</td>
        <td title="${IMPACT[r.impact]}">${r.impact}</td>
        <td><b>${c.score}</b></td>
        <td><span class="badge lv-${c.level}">${c.level}</span></td>
        <td class="num">${money(c.aleBefore)}</td>
        <td>${esc(r.treatment)}</td>
        <td>${esc(r.controlType)}<br><small>${esc(r.control)}</small></td>
        <td style="white-space:nowrap"><button class="btn sm" data-edit="${esc(r.id)}">Edit</button> <button class="btn sm danger" data-del="${esc(r.id)}">Delete</button></td>
      </tr>`).join('');
    $('#emptyMsg').hidden = state.risks.length > 0;
  }

  $('#regBody').addEventListener('click', (e) => {
    const ed = e.target.closest('[data-edit]'), del = e.target.closest('[data-del]');
    if (ed) openForm(ed.dataset.edit);
    if (del) {
      const r = state.risks.find((x) => x.id === del.dataset.del);
      if (r && confirm(`Delete ${r.id} — ${r.title}?`)) {
        state.risks = state.risks.filter((x) => x.id !== r.id); persist(); renderAll();
      }
    }
  });
  $$('.reg th[data-sort]').forEach((th) => th.addEventListener('click', () => {
    const k = th.dataset.sort;
    if (sortKey === k) sortDir *= -1; else { sortKey = k; sortDir = (k === 'score' || k === 'ale' || k === 'likelihood' || k === 'impact') ? -1 : 1; }
    renderRegister();
  }));
  $('#search').addEventListener('input', renderRegister);
  $('#filterLevel').addEventListener('change', renderRegister);

  // ---------- form ----------
  const form = $('#riskForm');
  ['likelihood', 'resLikelihood'].forEach((n) => { form[n].innerHTML = [1, 2, 3, 4, 5].map((i) => `<option value="${i}">${i} — ${LIKELIHOOD[i]}</option>`).join(''); });
  ['impact', 'resImpact'].forEach((n) => { form[n].innerHTML = [1, 2, 3, 4, 5].map((i) => `<option value="${i}">${i} — ${IMPACT[i]}</option>`).join(''); });
  const showSuggest = () => { $('#suggest').textContent = 'Suggested: ' + (SUGGEST[form.category.value] || ''); };
  form.category.addEventListener('change', showSuggest);

  function openForm(id) {
    editingId = id || null;
    const r = id ? state.risks.find((x) => x.id === id) : normalize({ likelihood: 3, impact: 3, resLikelihood: 2, resImpact: 2 });
    $('#formTitle').textContent = id ? `Edit ${id}` : 'Add risk';
    for (const el of form.elements) if (el.name && el.name in r) el.value = r[el.name];
    $('#formErr').hidden = true;
    showSuggest();
    $('#modal').hidden = false;
    form.title.focus();
  }
  const closeForm = () => { $('#modal').hidden = true; editingId = null; };
  $('#addBtn').addEventListener('click', () => openForm());
  $('#cancelBtn').addEventListener('click', closeForm);
  $('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal') closeForm(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#modal').hidden) closeForm(); });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form).entries());
    const r = normalize({ ...data, id: editingId || '' });
    const errs = [];
    if (!r.title) errs.push('Risk title is required.');
    if (!r.asset) errs.push('Asset is required.');
    if (r.resLikelihood * r.resImpact > r.likelihood * r.impact) errs.push('Residual risk cannot be higher than inherent risk.');
    if (r.treatment !== 'Accept' && ale(r.av, r.ef2, r.aro2) > ale(r.av, r.ef, r.aro)) errs.push('ALE after the control cannot be higher than before it.');
    if (errs.length) { $('#formErr').textContent = errs.join(' '); $('#formErr').hidden = false; return; }
    if (editingId) state.risks = state.risks.map((x) => (x.id === editingId ? { ...r, id: editingId } : x));
    else state.risks.push({ ...r, id: nextId() });
    persist(); closeForm(); renderAll();
  });

  // ---------- heat map ----------
  function heatGrid(container, which, clickable) {
    const counts = {};
    state.risks.forEach((r) => {
      const L = which === 'res' ? r.resLikelihood : r.likelihood;
      const I = which === 'res' ? r.resImpact : r.impact;
      (counts[L + '-' + I] ||= []).push(r);
    });
    let html = '';
    for (let L = 5; L >= 1; L--) {
      html += `<div class="ax" title="${LIKELIHOOD[L]}">${L}</div>`;
      for (let I = 1; I <= 5; I++) {
        const lv = levelOf(L * I), list = counts[L + '-' + I] || [];
        const sel = clickable && selectedCell === L + '-' + I ? ' sel' : '';
        html += `<div class="cell${sel}" data-cell="${L}-${I}" style="background:${lv.color};color:${lv.text}" title="L${L} × I${I} = ${L * I} (${lv.name})">
          <span class="n">${list.length || ''}</span><span class="t">${lv.name}</span></div>`;
      }
    }
    html += '<div></div>' + [1, 2, 3, 4, 5].map((i) => `<div class="ax" title="${IMPACT[i]}">${i}</div>`).join('');
    container.innerHTML = html;
    return counts;
  }

  function renderHeat() {
    const counts = heatGrid($('#heatGrid'), 'inh', true);
    heatGrid($('#heatGridRes'), 'res', false);
    $('#legend').innerHTML = LEVELS.map((l) => `<span class="badge lv-${l.name}">${l.name} (≤${l.max})</span>`).join('');
    if (selectedCell) {
      const [L, I] = selectedCell.split('-').map(Number), list = counts[selectedCell] || [];
      $('#cellTitle').textContent = `Likelihood ${L} × Impact ${I} = ${L * I} (${levelOf(L * I).name})`;
      $('#cellList').innerHTML = list.length
        ? list.map((r) => `<li><b>${esc(r.id)}</b> ${esc(r.title)} <small>→ residual ${r.resLikelihood}×${r.resImpact}</small></li>`).join('')
        : '<li class="empty">No risks in this cell.</li>';
    } else {
      $('#cellTitle').textContent = 'Select a cell';
      $('#cellList').innerHTML = '';
    }
  }
  $('#heatGrid').addEventListener('click', (e) => {
    const c = e.target.closest('[data-cell]'); if (!c) return;
    selectedCell = selectedCell === c.dataset.cell ? null : c.dataset.cell; renderHeat();
  });

  // ---------- ALE ----------
  function renderCalc() {
    const av = num($('#cAV').value), ef = num($('#cEF').value), aro = num($('#cARO').value);
    const cost = num($('#cCost').value), ef2 = num($('#cEF2').value), aro2 = num($('#cARO2').value);
    const s1 = sle(av, ef), a1 = ale(av, ef, aro), s2 = sle(av, ef2), a2 = ale(av, ef2, aro2);
    const net = a1 - a2 - cost;
    $('#calcOut').innerHTML = `
      <div class="box">SLE before = ${money(av)} × ${Math.min(100, ef)}%<b>${money(s1)}</b></div>
      <div class="box">ALE before = SLE × ${aro}<b>${money(a1)}</b></div>
      <div class="box">SLE after = ${money(av)} × ${Math.min(100, ef2)}%<b>${money(s2)}</b></div>
      <div class="box">ALE after = SLE × ${aro2}<b>${money(a2)}</b></div>
      <div class="verdict ${net > 0 ? 'good' : 'bad'}">
        Net value = ${money(a1)} − ${money(a2)} − ${money(cost)} = <b style="display:inline">${money(net)}</b>
        ${cost > 0 ? ` · ROSI ${pct(net / cost)}` : ''}<br>
        ${net > 0 ? '✔ Justified: the control saves more than it costs each year.' : '✖ Not justified: the control costs more than the loss it removes.'}
      </div>`;
  }
  $$('#ale input').forEach((i) => i.addEventListener('input', renderCalc));

  function renderAleTable() {
    const rows = state.risks.map((r) => ({ r, c: calc(r) })).sort((a, b) => b.c.aleBefore - a.c.aleBefore);
    $('#aleBody').innerHTML = rows.map(({ r, c }) => `
      <tr>
        <td><b>${esc(r.id)}</b> ${esc(r.title)}</td>
        <td class="num">${money(c.aleBefore)}</td>
        <td class="num">${money(c.aleAfter)}</td>
        <td class="num">${money(r.treatment === 'Accept' ? 0 : c.cost)}</td>
        <td class="num">${money(r.treatment === 'Accept' ? 0 : c.net)}</td>
        <td class="num">${r.treatment === 'Accept' ? '—' : pct(c.rosi)}</td>
        <td><span class="badge ${c.decision.startsWith('Justified') ? 'lv-Low' : c.decision === 'Accepted' ? 'lv-Medium' : 'lv-Critical'}">${c.decision}</span></td>
      </tr>`).join('') || '<tr><td colspan="7" class="empty">No risks yet.</td></tr>';
    const tb = rows.reduce((s, x) => s + x.c.aleBefore, 0), ta = rows.reduce((s, x) => s + x.c.aleAfter, 0);
    const tc = rows.reduce((s, x) => s + (x.r.treatment === 'Accept' ? 0 : x.c.cost), 0);
    $('#aleFoot').innerHTML = rows.length ? `<tr><td>Total</td><td class="num">${money(tb)}</td><td class="num">${money(ta)}</td><td class="num">${money(tc)}</td><td class="num">${money(tb - ta - tc)}</td><td class="num">${tc ? pct((tb - ta - tc) / tc) : '—'}</td><td></td></tr>` : '';
    $('#aleChart').innerHTML = aleChartSvg(rows);
  }

  function aleChartSvg(rows) {
    if (!rows.length) return '';
    const W = 620, rowH = 34, left = 70, top = 28, H = top + rows.length * rowH + 10;
    const max = Math.max(1, ...rows.map((x) => x.c.aleBefore));
    const sx = (v) => (v / max) * (W - left - 90);
    let g = `<text x="${left}" y="14" font-size="12" fill="#5A6475"><tspan fill="#C25E14">■</tspan> ALE before   <tspan fill="#14213D">■</tspan> ALE after</text>`;
    rows.forEach(({ r, c }, i) => {
      const y = top + i * rowH;
      g += `<text x="0" y="${y + 18}" font-size="12" fill="#14213D">${esc(r.id)}</text>
        <rect x="${left}" y="${y}" width="${Math.max(1, sx(c.aleBefore))}" height="13" rx="3" fill="#C25E14"/>
        <rect x="${left}" y="${y + 15}" width="${Math.max(1, sx(c.aleAfter))}" height="13" rx="3" fill="#14213D"/>
        <text x="${left + sx(c.aleBefore) + 6}" y="${y + 11}" font-size="11" fill="#5A6475">${money(c.aleBefore)}</text>
        <text x="${left + sx(c.aleAfter) + 6}" y="${y + 26}" font-size="11" fill="#5A6475">${money(c.aleAfter)}</text>`;
    });
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="ALE before and after controls for each risk">${g}</svg>`;
  }

  // ---------- report ----------
  function renderReport() {
    const rows = state.risks.map((r) => ({ r, c: calc(r) })).sort((a, b) => b.c.score - a.c.score);
    const tb = rows.reduce((s, x) => s + x.c.aleBefore, 0), ta = rows.reduce((s, x) => s + x.c.aleAfter, 0);
    const tc = rows.reduce((s, x) => s + (x.r.treatment === 'Accept' ? 0 : x.c.cost), 0);
    const byLevel = LEVELS.map((l) => `${l.name}: ${rows.filter((x) => x.c.level === l.name).length}`).join(' · ');
    const reduced = rows.filter((x) => x.c.resScore < x.c.score).length;
    $('#reportBody').innerHTML = `
      <h1>Risk Assessment Report</h1>
      <p class="meta">${esc(state.org || 'Organization')} · Generated ${new Date().toLocaleDateString('en-GB')} · RiskLens</p>
      <h2>1. Summary</h2>
      <p>${rows.length} risks were identified and analysed. Distribution by inherent level — ${byLevel}.
      The expected annual loss before treatment is <b>${money(tb)}</b>; with the proposed controls it falls to <b>${money(ta)}</b>,
      for an annual control cost of <b>${money(tc)}</b>, a net yearly benefit of <b>${money(tb - ta - tc)}</b>.
      Controls lower the risk level of ${reduced} of ${rows.length} risks.</p>
      <h2>2. Method</h2>
      <p><b>Qualitative:</b> each risk is rated for likelihood and impact on a 1–5 scale; score = L × I, plotted on a 5×5 heat map
      (Low ≤ 4, Medium ≤ 9, High ≤ 16, Critical ≥ 20).<br>
      <b>Quantitative:</b> SLE = Asset Value × Exposure Factor; ALE = SLE × ARO. A control is financially justified when
      the reduction in ALE is greater than its annual cost (cost-benefit analysis).<br>
      <b>Treatment:</b> each risk is mitigated, transferred, accepted or avoided, with a physical, technical or administrative control.</p>
      <h2>3. Risk register</h2>
      <table><tr><th>ID</th><th>Risk</th><th>Asset</th><th>L×I</th><th>Level</th><th>Treatment / control</th><th>Residual</th><th>Status</th></tr>
      ${rows.map(({ r, c }) => `<tr><td>${esc(r.id)}</td><td>${esc(r.title)}</td><td>${esc(r.asset)}</td><td>${r.likelihood}×${r.impact}=${c.score}</td><td>${c.level}</td><td>${esc(r.treatment)} — ${esc(r.controlType)}: ${esc(r.control)}</td><td>${c.resScore} (${c.resLevel})</td><td>${esc(r.status)}</td></tr>`).join('')}
      </table>
      <h2>4. Cost-benefit analysis</h2>
      <table><tr><th>ID</th><th>AV</th><th>EF</th><th>ARO</th><th>SLE</th><th>ALE before</th><th>ALE after</th><th>Cost/yr</th><th>Decision</th></tr>
      ${rows.map(({ r, c }) => `<tr><td>${esc(r.id)}</td><td>${money(r.av)}</td><td>${r.ef}%</td><td>${r.aro}</td><td>${money(c.sle)}</td><td>${money(c.aleBefore)}</td><td>${money(c.aleAfter)}</td><td>${money(r.treatment === 'Accept' ? 0 : c.cost)}</td><td>${c.decision}</td></tr>`).join('')}
      </table>
      <h2>5. Recommendations</h2>
      <ol>${rows.filter((x) => x.c.level === 'Critical' || x.c.level === 'High').map(({ r, c }) => `<li><b>${esc(r.id)} ${esc(r.title)}</b> (${c.level}): ${esc(r.control || 'define a control')} — ${c.decision.toLowerCase()}.</li>`).join('') || '<li>No High or Critical risks.</li>'}</ol>`;
  }
  $('#printBtn').addEventListener('click', () => { renderReport(); window.print(); });

  // ---------- import / export ----------
  function download(name, text, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  $('#exportJson').addEventListener('click', () => download('risk-register.json', JSON.stringify(state, null, 2), 'application/json'));
  $('#exportCsv').addEventListener('click', () => {
    const cols = ['id', 'title', 'asset', 'threat', 'category', 'owner', 'likelihood', 'impact', 'score', 'level', 'av', 'ef', 'aro', 'sle', 'aleBefore', 'treatment', 'controlType', 'control', 'controlCost', 'resLikelihood', 'resImpact', 'aleAfter', 'net', 'decision', 'status'];
    const q = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    const lines = state.risks.map((r) => { const c = calc(r); const o = { ...r, ...c }; return cols.map((k) => q(typeof o[k] === 'number' ? Math.round(o[k] * 100) / 100 : o[k])).join(','); });
    download('risk-register.csv', '﻿' + [cols.join(','), ...lines].join('\n'), 'text/csv');
  });
  $('#importJson').addEventListener('change', async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const d = JSON.parse(await f.text());
      if (!Array.isArray(d.risks)) throw new Error('no risks array');
      state = { org: String(d.org || ''), seq: 0, risks: [] };
      d.risks.forEach((r) => state.risks.push(normalize({ ...r, id: nextId() })));
      persist(); renderAll();
    } catch (err) { alert('Could not import this file: ' + err.message); }
    e.target.value = '';
  });
  $('#loadSample').addEventListener('click', () => { if (!state.risks.length || confirm('Replace current data with the sample hospital case?')) loadSample(); });
  $('#clearAll').addEventListener('click', () => { if (confirm('Delete all risks?')) { state = { org: state.org, seq: 0, risks: [] }; persist(); renderAll(); } });
  $('#orgName').addEventListener('input', (e) => { state.org = e.target.value; persist(); });

  // ---------- boot ----------
  function renderAll() {
    $('#orgName').value = state.org;
    renderDashboard(); renderRegister(); renderHeat(); renderAleTable(); renderReport();
  }
  const saved = store.load();
  if (saved && Array.isArray(saved.risks)) {
    state = { org: String(saved.org || ''), seq: num(saved.seq), risks: saved.risks.map(normalize) };
    renderAll();
  } else {
    loadSample();
  }
  renderCalc();
})();
