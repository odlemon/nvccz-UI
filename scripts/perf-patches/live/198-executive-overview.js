/* Executive Overview (the Performance dashboard): the reference "Executive people performance" page, copied component by
 * component (markup, styles in components/performance-v22-mock/ihr-exec.css, and its canvas chart engine), without the
 * reference's top bar. Every class and id carries an ihr- prefix so nothing leaks into the rest of the module.
 * Every figure comes from GET /performance/executive-overview, which applies the business unit, the period and the six
 * people filters on the server. */

/* ---------------------------------------------------------------------------------------------------- chart engine */
/* The reference page's own canvas chart class, kept as drawn there. Two additions: a null value is a gap (no point,
 * no bar), and the tooltip element carries the ihr- prefix. */
PL.IhrChart = class {
  constructor(canvas, config = {}) {
    this.canvas = canvas; this.config = config; this.data = config.data || {}; this.ctx = canvas && canvas.getContext ? canvas.getContext('2d') : null; this.destroyed = false;
    this._click = null; this._move = null; this._leave = null; this._ro = null; this._windowResize = null; this._resizeFrame = 0; this._hits = []; this._tooltip = null;
    if (this.canvas) this.canvas.__ihrChart = this; this.draw(); this.bind(); this.observe();
  }
  destroy() {
    this.destroyed = true;
    if (this.canvas && this._click) this.canvas.removeEventListener('click', this._click);
    if (this.canvas && this._move) this.canvas.removeEventListener('mousemove', this._move);
    if (this.canvas && this._leave) this.canvas.removeEventListener('mouseleave', this._leave);
    if (this._ro) this._ro.disconnect(); if (this._windowResize) window.removeEventListener('resize', this._windowResize);
    if (this._resizeFrame) cancelAnimationFrame(this._resizeFrame); if (this._tooltip) this._tooltip.remove();
    if (this.ctx) this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }
  hitAt(ev) {
    if (!this.canvas || !this._hits.length) return null; const r = this.canvas.getBoundingClientRect(); const x = ev.clientX - r.left, y = ev.clientY - r.top;
    let best = null, dist = Infinity;
    this._hits.forEach((hh) => { let d = Infinity; if (hh.rect) { const rx = Math.max(hh.rect.x, Math.min(x, hh.rect.x + hh.rect.w)), ry = Math.max(hh.rect.y, Math.min(y, hh.rect.y + hh.rect.h)); d = Math.hypot(x - rx, y - ry); } else d = Math.hypot(x - hh.x, y - hh.y); if (d < dist) { dist = d; best = hh; } });
    return dist <= 22 ? best : null;
  }
  ensureTooltip() {
    if (this._tooltip || !this.canvas || !this.canvas.parentElement) return this._tooltip;
    const parent = this.canvas.parentElement; if (getComputedStyle(parent).position === 'static') parent.style.position = 'relative';
    const tip = document.createElement('div'); tip.className = 'ihr-chart-tooltip'; tip.hidden = true; parent.appendChild(tip); this._tooltip = tip; return tip;
  }
  showTooltip(ev, hit) {
    const tip = this.ensureTooltip(); if (!tip) return; if (!hit) { tip.hidden = true; return; }
    const parent = this.canvas.parentElement.getBoundingClientRect();
    const px = ev.clientX - parent.left, py = ev.clientY - parent.top;
    const v = +hit.value;
    tip.innerHTML = `<b>${h(String(hit.label || ''))}</b><span>${h(String(hit.series || 'Value'))}: <strong>${Number.isFinite(v) ? v.toFixed(v % 1 ? 1 : 0) : h(hit.value)}${hit.percent ? '%' : ''}</strong></span>`;
    tip.style.left = Math.min(Math.max(8, px + 12), Math.max(8, parent.width - 155)) + 'px'; tip.style.top = Math.max(8, py - 54) + 'px'; tip.hidden = false;
  }
  bind() {
    if (!this.canvas) return;
    this._move = (ev) => { const hit = this.hitAt(ev); this.canvas.style.cursor = hit ? 'pointer' : 'default'; this.showTooltip(ev, hit); };
    this._leave = () => { if (this._tooltip) this._tooltip.hidden = true; this.canvas.style.cursor = 'default'; };
    this._click = (ev) => { const hit = this.hitAt(ev); const cb = this.config && this.config.options && this.config.options.onClick; if (typeof cb === 'function' && hit) cb(ev, [{ index: hit.index, datasetIndex: hit.datasetIndex }]); };
    this.canvas.addEventListener('mousemove', this._move); this.canvas.addEventListener('mouseleave', this._leave); this.canvas.addEventListener('click', this._click);
  }
  observe() {
    const parent = this.canvas && this.canvas.parentElement; if (!parent) return;
    const fit = () => { if (this.destroyed) return; if (this._resizeFrame) cancelAnimationFrame(this._resizeFrame); this._resizeFrame = requestAnimationFrame(() => { const r = parent.getBoundingClientRect(); if (r.width > 0 && r.height > 0) this.draw(); }); };
    if ('ResizeObserver' in window) { this._ro = new ResizeObserver(fit); this._ro.observe(parent); } else { this._windowResize = fit; window.addEventListener('resize', fit); }
  }
  setup() {
    if (!this.canvas || !this.ctx) return null; const r = this.canvas.getBoundingClientRect(), parent = this.canvas.parentElement, pr = parent && parent.getBoundingClientRect ? parent.getBoundingClientRect() : null, parentW = (pr && pr.width) || (parent && parent.clientWidth) || r.width || 640, parentH = (pr && pr.height) || (parent && parent.clientHeight) || r.height || 260, w = Math.max(120, Math.floor(parentW)), hgt = Math.max(150, Math.round(parentH)), d = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = w * d; this.canvas.height = hgt * d; this.canvas.style.width = '100%'; this.canvas.style.maxWidth = '100%'; this.canvas.style.height = '100%'; this.canvas.style.maxHeight = '100%'; this.ctx.setTransform(d, 0, 0, d, 0, 0); this.ctx.clearRect(0, 0, w, hgt); return { w, h: hgt };
  }
  drawLegend(ctx, sets, w) {
    const lg = this.config && this.config.options && this.config.options.plugins && this.config.options.plugins.legend;
    const visible = (!lg || lg.display !== false) && sets.length > 1; if (!visible) return 0;
    let x = 12, y = 13; ctx.font = '600 9px Inter, system-ui, sans-serif'; ctx.textBaseline = 'middle';
    sets.forEach((set, i) => { const label = String(set.label || `Series ${i + 1}`), col = Array.isArray(set.backgroundColor) ? set.backgroundColor[0] : set.borderColor || set.backgroundColor || ['#165DFF', '#0f9d6e', '#8b5cf6', '#d97706', '#d14343'][i % 5]; const width = Math.min(145, ctx.measureText(label).width + 24); if (x + width > w - 12) { x = 12; y += 18; } ctx.beginPath(); ctx.arc(x + 5, y, 4, 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill(); ctx.fillStyle = '#667085'; ctx.fillText(label, x + 14, y); x += width; });
    return y + 12;
  }
  draw() {
    const size = this.setup(); if (!size) return; const { w } = size, hh = size.h, ctx = this.ctx, type = this.config.type || 'line', labels = this.data.labels || [], sets = this.data.datasets || []; this._hits = [];
    const isNum = (v) => v != null && v !== '' && Number.isFinite(Number(v));
    ctx.font = '11px Inter, system-ui, sans-serif'; ctx.fillStyle = '#667085'; ctx.strokeStyle = '#e7ebf0'; ctx.lineWidth = 1;
    if (type === 'doughnut') {
      const vals = (sets[0] && sets[0].data) || [], sum = vals.reduce((a, b) => a + (+b || 0), 0) || 1, cx = w * 0.40, cy = hh * 0.49, rad = Math.min(w * 0.64, hh) * 0.31, cut = Number(String((this.config.options && this.config.options.cutout) || '66%').replace('%', '')) / 100, inner = rad * (Number.isFinite(cut) ? cut : 0.66), cols = (sets[0] && sets[0].backgroundColor) || ['#165DFF', '#0f9d6e', '#d97706', '#8b5cf6', '#d14343']; let a = -Math.PI / 2;
      if (!vals.some((v) => +v > 0)) { ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.arc(cx, cy, inner, Math.PI * 2, 0, true); ctx.closePath(); ctx.fillStyle = '#eef1f4'; ctx.fill(); }
      vals.forEach((v, i) => { const n = (+v || 0) / sum * Math.PI * 2; ctx.beginPath(); ctx.arc(cx, cy, rad, a, a + n); ctx.arc(cx, cy, inner, a + n, a, true); ctx.closePath(); ctx.fillStyle = cols[i % cols.length]; ctx.fill(); this._hits.push({ x: cx + Math.cos(a + n / 2) * (inner + rad) / 2, y: cy + Math.sin(a + n / 2) * (inner + rad) / 2, index: i, datasetIndex: 0, label: labels[i], series: (sets[0] && sets[0].label) || 'Employees', value: +v || 0, percent: false }); a += n; });
      const center = this.config.options && this.config.options.centerText; if (center) { ctx.textAlign = 'center'; ctx.fillStyle = '#101828'; ctx.font = '800 21px Inter, system-ui, sans-serif'; ctx.fillText(String(center.value || ''), cx, cy - 1); ctx.fillStyle = '#98a2b3'; ctx.font = '600 9px Inter, system-ui, sans-serif'; ctx.fillText(String(center.label || ''), cx, cy + 15); }
      const lx = w * 0.69; labels.forEach((l, i) => { ctx.fillStyle = cols[i % cols.length]; ctx.fillRect(lx, 45 + i * 25, 9, 9); ctx.fillStyle = '#475467'; ctx.font = '600 9px Inter, system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.fillText(String(l), lx + 15, 53 + i * 25); ctx.fillStyle = '#98a2b3'; ctx.font = '9px Inter, system-ui, sans-serif'; ctx.fillText(`${Math.round((+vals[i] || 0) / sum * 100)}%`, lx + 15, 65 + i * 25); }); return;
    }
    const sc = (this.config.options && this.config.options.scales) || {}, xScale = sc.x || {}, yScale = sc.y || {}, xTitle = xScale.title && xScale.title.display ? String(xScale.title.text || '') : '', yTitle = yScale.title && yScale.title.display ? String(yScale.title.text || '') : '';
    const legendBottom = this.drawLegend(ctx, sets, w), pad = { l: yTitle ? 62 : 48, r: 18, t: Math.max(22, legendBottom + 6), b: xTitle ? 54 : 38 }, cw = w - pad.l - pad.r;
    // Slant the category names when they would run into each other.
    ctx.font = '9px Inter, system-ui, sans-serif';
    const slant = labels.length > 1 && labels.some((l) => ctx.measureText(String(l).slice(0, 14)).width > cw / labels.length - 4);
    if (slant) pad.b += 34;
    const ch = hh - pad.t - pad.b;
    const vals = sets.flatMap((s) => (s.data || []).filter(isNum).map(Number)), cfgMin = Number.isFinite(+yScale.min) ? +yScale.min : 0, cfgMax = Number.isFinite(+yScale.max) ? +yScale.max : Math.max(100, ...vals), min = cfgMin, max = Math.max(cfgMax, min + 1), ylow = String(yTitle).toLowerCase(), percent = String(yTitle).includes('%') || ylow.includes('performance') || ylow.includes('completion') || ylow.includes('score');
    [0, 0.25, 0.5, 0.75, 1].forEach((t) => { const y = pad.t + ch * (1 - t), tick = min + (max - min) * t; ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(w - pad.r, y); ctx.strokeStyle = '#eef1f4'; ctx.stroke(); ctx.fillStyle = '#667085'; ctx.font = '10px Inter, system-ui, sans-serif'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillText(Math.round(tick) + (percent ? '%' : ''), pad.l - 8, y); });
    const yOf = (v) => pad.t + ch * (1 - (Math.max(min, Math.min(max, +v || 0)) - min) / (max - min || 1));
    labels.forEach((l, i) => { const x = pad.l + (labels.length <= 1 ? cw / 2 : ((i + 0.5) / labels.length) * cw); ctx.fillStyle = '#667085'; ctx.font = '9px Inter, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; let text = String(l); if (text.length > 14) text = text.slice(0, 13) + '…'; if (slant) { ctx.save(); ctx.translate(x + 4, pad.t + ch + 10); ctx.rotate(-Math.PI / 5); ctx.textAlign = 'right'; ctx.fillText(text, 0, 0); ctx.restore(); } else ctx.fillText(text, x, hh - (xTitle ? 30 : 12)); });
    if (xTitle) { ctx.fillStyle = '#475467'; ctx.font = '600 10px Inter, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(xTitle, pad.l + cw / 2, hh - 7); }
    if (yTitle) { ctx.save(); ctx.translate(13, pad.t + ch / 2); ctx.rotate(-Math.PI / 2); ctx.fillStyle = '#475467'; ctx.font = '600 10px Inter, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(yTitle, 0, 0); ctx.restore(); }
    const palette = ['#165DFF', '#0f9d6e', '#8b5cf6', '#d97706', '#d14343'];
    if (type === 'bar') {
      const nsets = Math.max(1, sets.length), step = cw / Math.max(1, labels.length), groupW = Math.min(step * 0.76, 74), gap = Math.min(4, groupW * 0.06), bw = Math.max(4, (groupW - gap * (nsets - 1)) / nsets);
      sets.forEach((s, si) => { const col = Array.isArray(s.backgroundColor) ? null : (s.backgroundColor || s.borderColor || palette[si % palette.length]); (s.data || []).forEach((v, i) => { if (!isNum(v)) return; const gx = pad.l + i * step + step / 2 - groupW / 2, x = gx + si * (bw + gap), y = yOf(v), height = pad.t + ch - y, fill = Array.isArray(s.backgroundColor) ? s.backgroundColor[i] || palette[si % palette.length] : col; ctx.fillStyle = fill; const r = Math.min(5, bw / 2); ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, bw, height, [r, r, 0, 0]); else ctx.rect(x, y, bw, height); ctx.fill(); this._hits.push({ rect: { x, y, w: bw, h: height }, index: i, datasetIndex: si, label: labels[i], series: s.label || 'Value', value: +v || 0, percent: true }); }); });
    } else {
      sets.forEach((s, si) => {
        const data = s.data || [], col = s.borderColor || s.backgroundColor || palette[si % palette.length];
        const points = data.map((v, i) => (isNum(v) ? { x: pad.l + (labels.length <= 1 ? cw / 2 : ((i + 0.5) / labels.length) * cw), y: yOf(v), v, i } : null));
        const runs = []; let cur = []; points.forEach((p) => { if (p) cur.push(p); else if (cur.length) { runs.push(cur); cur = []; } }); if (cur.length) runs.push(cur);
        runs.forEach((run) => {
          if (s.fill && run.length) { ctx.beginPath(); ctx.moveTo(run[0].x, pad.t + ch); run.forEach((p) => ctx.lineTo(p.x, p.y)); ctx.lineTo(run[run.length - 1].x, pad.t + ch); ctx.closePath(); ctx.fillStyle = typeof s.backgroundColor === 'string' ? s.backgroundColor : 'rgba(22,93,255,.07)'; ctx.fill(); }
          ctx.save(); if (Array.isArray(s.borderDash)) ctx.setLineDash(s.borderDash); ctx.beginPath(); run.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.strokeStyle = col; ctx.lineWidth = s.borderWidth || 2; ctx.stroke(); ctx.restore();
        });
        points.forEach((p) => { if (!p) return; const radius = s.pointRadius === 0 ? 0 : (s.pointRadius || 3); if (radius) { ctx.beginPath(); ctx.arc(p.x, p.y, radius, 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill(); ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1, radius - 1), 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill(); } this._hits.push({ x: p.x, y: p.y, index: p.i, datasetIndex: si, label: labels[p.i], series: s.label || 'Value', value: +p.v || 0, percent: true }); });
      });
    }
  }
};

/* ---------------------------------------------------------------------------------------------------------- state */
PL.ihrDefaults = { manager: 'All managers', level: 'All levels', band: 'All performance bands', review: 'All review statuses', alignment: 'All alignment states', support: 'All support statuses' };
PL.ihrOptions = {
  level: ['All levels', 'Executive / Head', 'Manager', 'Professional', 'Individual Contributor'],
  band: ['All performance bands', 'Exceptional', 'Solid performance', 'Needs support'],
  review: ['All review statuses', 'Completed', 'In progress', 'Overdue', 'Not started'],
  alignment: ['All alignment states', 'Aligned', 'Partially aligned', 'Unaligned'],
  support: ['All support statuses', 'No support plan', 'Coaching', 'Performance support plan', 'Formal improvement plan']
};
PL.ihrFilterLabels = { manager: 'Manager', level: 'Employee level', band: 'Performance band', review: 'Review status', alignment: 'Goal alignment', support: 'Support' };
PL.ihrState = () => {
  if (!PL.ui.ihr) {
    let filters = { ...PL.ihrDefaults };
    try { const s = JSON.parse(localStorage.getItem('perfExecutiveFilters') || 'null'); if (s && typeof s === 'object') filters = { ...PL.ihrDefaults, ...s }; } catch (_) { /* storage unavailable */ }
    PL.ui.ihr = { unit: 'All Company', period: '', filters, view: 'trend', panel: false, drawer: null };
  }
  return PL.ui.ihr;
};
PL.ihrSave = () => { try { localStorage.setItem('perfExecutiveFilters', JSON.stringify(PL.ihrState().filters)); } catch (_) { /* storage unavailable */ } };
PL.ihrKey = () => { const s = PL.ihrState(); const p = new URLSearchParams(); if (s.unit && s.unit !== 'All Company') p.set('unit', s.unit); if (s.period) p.set('period', s.period); Object.keys(PL.ihrDefaults).forEach((k) => { if (s.filters[k] !== PL.ihrDefaults[k]) p.set(k, s.filters[k]); }); return p.toString(); };
PL.ihrLoad = () => { const q = PL.ihrKey(); return PL.res('ihr:' + q, () => PL.get('/performance/executive-overview' + (q ? '?' + q : ''))); };
PL.ihrData = () => { const e = PL.ihrLoad(); return e.state === 'ok' ? e.data : null; };
PL.ihrLast = null;

/* Prefix every class and id in a fragment of reference markup with ihr-. */
PL.ihrP = (html) => html.replace(/\sclass="([^"]*)"/g, (m, c) => ` class="${c.split(/\s+/).filter(Boolean).map((x) => 'ihr-' + x).join(' ')}"`).replace(/\sid="([^"]+)"/g, ' id="ihr-$1"');
PL.ihrPct = (v, d = 0) => (v == null || !Number.isFinite(Number(v)) ? '—' : (d ? Number(v).toFixed(d) : Math.round(Number(v))) + '%');
PL.ihrNum = (v) => (v == null || !Number.isFinite(Number(v)) ? null : Number(v));
PL.ihrTone = (v) => (v == null ? '' : v >= 80 ? 'good' : v >= 70 ? 'warn' : 'bad');
PL.ihrUnitLabel = (d) => (d.unit === 'All Company' ? 'Company' : d.unit);
PL.ihrActivePairs = (d) => {
  const s = PL.ihrState(); const pairs = [];
  if (s.unit !== 'All Company' && !(d && d.locked)) pairs.push(['unit', 'Business unit', s.unit]);
  if (s.period && d && d.periods && d.periods[0] && s.period !== d.periods[0].value) pairs.push(['period', 'Period', d.period.label]);
  Object.keys(PL.ihrDefaults).forEach((k) => { const v = s.filters[k]; if (v !== PL.ihrDefaults[k]) pairs.push([k, PL.ihrFilterLabels[k], k === 'manager' ? ((d && (d.managers || []).find((m) => m.id === v)) || { name: v }).name : v]); });
  return pairs;
};
PL.ihrDelta = (v, prior, unitWord = 'pts') => {
  if (v == null) return { cls: '', text: `No ${prior} baseline` };
  const up = v >= 0; return { cls: up ? 'good' : 'bad', text: `${up ? '↑' : '↓'} ${Math.abs(v).toFixed(Math.abs(v) % 1 ? 1 : 0)} ${unitWord} vs ${prior}` };
};
PL.ihrSeriesDelta = (arr) => { const a = (arr || []).map((v, i) => ({ v, i })).filter((x) => x.v != null); if (a.length < 2) return null; const last = a[a.length - 1]; const base = a.find((x) => x.i >= last.i - 6) || a[0]; return base === last ? null : Math.round((last.v - base.v) * 10) / 10; };

/* -------------------------------------------------------------------------------------------------------- the page */
PL.pages.dashboard = () => {
  const s = PL.ihrState();
  const e = PL.ihrLoad();
  // First paint done: tell the host it can start the module-wide data load (it waits for this on a dashboard boot).
  if (e.state !== 'loading' && !PL.ccPainted) { PL.ccPainted = true; setTimeout(() => window.dispatchEvent(new CustomEvent('matanho:perf-first-paint')), 0); }
  if (e.state === 'ok') PL.ihrLast = e.data;
  const d = e.state === 'ok' ? e.data : PL.ihrLast;
  if (!d) {
    const body = e.state === 'error'
      ? `<div class="notice pl-error"><div><strong>The executive overview could not be loaded</strong><p>${h(e.error)}</p></div></div>`
      : `<div class="pl-loading">Loading the executive overview…</div>`;
    return `<div class="page ihr-exec"><section class="ihr-page ihr-active ihr-executive-dashboard"><div class="ihr-section-head ihr-exec-page-head"><div><h2>Executive people performance</h2><p>Company-wide performance, goal execution, talent health and review governance — with direct line of sight to strategy.</p></div></div>${body}</section></div>`;
  }
  const m = d.summary; const unit = d.unit; const prior = d.prior.label;
  const opt = (v, t, cur) => `<option value="${h(v)}"${String(v) === String(cur) ? ' selected' : ''}>${h(t)}</option>`;
  const pairs = PL.ihrActivePairs(d);
  const fcount = pairs.length;
  const sd = PL.ihrDelta(m.scoreDelta, prior), gd = PL.ihrDelta(m.goalsDelta, prior), rd = PL.ihrDelta(m.reviewsDelta, prior);
  const dist = m.dist; const rated = dist.rated;
  const pctOfRated = (n) => (rated ? Math.round((n / rated) * 100) : null);
  const p = d.pipeline;
  const tr = d.trend;
  const scoreSeriesDelta = PL.ihrSeriesDelta(tr.score), reviewSeriesDelta = PL.ihrSeriesDelta(tr.reviews);
  const gap = (v) => (v == null ? 'Not measured' : `${Math.abs(Math.round(v - d.target))} pt${Math.abs(Math.round(v - d.target)) === 1 ? '' : 's'} ${v >= d.target ? 'above' : 'below'} target`);
  const sdelta = (v) => (v == null ? 'No 6-month history' : `${v >= 0 ? '+' : ''}${v.toFixed(Math.abs(v) % 1 ? 1 : 0)} pts / 6m`);
  const below = d.unitRows.filter((u) => u.score != null && u.score < d.target).length;
  const rq = s.filters;
  let actions = d.actions;
  if (rq.review === 'Overdue') actions = actions.filter((a) => a.type === 'reviews');
  else if (rq.alignment === 'Unaligned') actions = actions.filter((a) => a.type === 'alignment');
  else if (rq.support !== PL.ihrDefaults.support) actions = actions.filter((a) => a.type === 'support');
  const cs = d.cascade; const cpct = (x) => (x.total ? Math.round((x.done / x.total) * 100) : null);
  const cRow = (label, x, noun, id) => { const v = cpct(x); return `<div class="alignment-row"><div><b>${h(label)}</b><small>${x.done} of ${x.total} ${h(noun)}</small></div><strong${id ? ` id="${id}"` : ''} class="${v == null ? '' : v >= d.target ? 'good' : 'warn'}">${PL.ihrPct(v)}</strong></div>`; };
  const capRows = d.capability.rows;
  const capSub = d.capability.source === 'reviews' ? 'Enterprise competency and behaviour scores' : 'Balanced scorecard perspective scores';
  const leaders = d.leaders;
  const objectives = d.objectives;
  const statusTone = (st) => (st === 'On track' ? 'good' : st === 'At risk' ? 'warn' : 'bad');

  const html = `
    <section class="page active executive-dashboard" id="dashboard">
      <div class="section-head exec-page-head">
        <div><h2>Executive people performance</h2><p>Company-wide performance, goal execution, talent health and review governance — with direct line of sight to strategy.</p></div>
        <div class="toolbar exec-head-actions">
          <select class="select" id="dashboardUnitSelect" aria-label="Business unit filter" data-ihr-sel="unit"${d.locked ? ' disabled' : ''}>
            ${(d.locked ? [] : ['All Company']).concat(d.units).map((u) => opt(u, u, unit)).join('')}
          </select>
          <button class="btn btn-secondary exec-filter-toggle" type="button" id="execFilterToggle" aria-expanded="${s.panel ? 'true' : 'false'}" aria-controls="ihr-execFilterPanel" data-pl="ihr-filters">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg><span>Filters</span><span class="exec-filter-count" id="execFilterCount"${fcount ? '' : ' hidden'}>${fcount}</span>
          </button>
          <button class="btn btn-secondary" id="previewPeoplePack" type="button" data-pl="ihr-pack">Preview executive pack</button>
        </div>
      </div>

      <div class="exec-filter-panel" id="execFilterPanel"${s.panel ? '' : ' hidden'} aria-label="Executive dashboard filters">
        <div class="exec-filter-panel-head"><div><b>Executive dashboard filters</b><span>Refine the people-performance cohort while retaining your RBAC data scope.</span></div><button class="icon-btn exec-filter-close" type="button" id="execFilterClose" aria-label="Close filters" data-pl="ihr-filters-close">×</button></div>
        <div class="exec-filter-grid">
          <label><span>Manager</span><select class="select" id="execManagerFilter" data-ihr-f="manager">${opt('All managers', 'All managers', rq.manager)}${(d.managers || []).map((x) => opt(x.id, x.name, rq.manager)).join('')}</select></label>
          <label><span>Employee level</span><select class="select" id="execLevelFilter" data-ihr-f="level">${PL.ihrOptions.level.map((x) => opt(x, x, rq.level)).join('')}</select></label>
          <label><span>Performance band</span><select class="select" id="execBandFilter" data-ihr-f="band">${PL.ihrOptions.band.map((x) => opt(x, x, rq.band)).join('')}</select></label>
          <label><span>Review status</span><select class="select" id="execReviewFilter" data-ihr-f="review">${PL.ihrOptions.review.map((x) => opt(x, x, rq.review)).join('')}</select></label>
          <label><span>Goal alignment</span><select class="select" id="execAlignmentFilter" data-ihr-f="alignment">${PL.ihrOptions.alignment.map((x) => opt(x, x, rq.alignment)).join('')}</select></label>
          <label><span>Performance support</span><select class="select" id="execSupportFilter" data-ihr-f="support">${PL.ihrOptions.support.map((x) => opt(x, x, rq.support)).join('')}</select></label>
          <label><span>Period</span><select class="select" id="periodSelect" data-ihr-p="1">${d.periods.map((x) => opt(x.value, x.label, d.period.key)).join('')}</select></label>
        </div>
        <div class="exec-filter-actions"><div class="exec-filter-note">Filters apply to KPI cards, charts, leaders, objectives and executive risk signals.</div><div><button class="btn btn-ghost" type="button" id="execResetFilters" data-pl="ihr-reset">Reset</button><button class="btn btn-primary" type="button" id="execApplyFilters" data-pl="ihr-apply">Apply filters</button></div></div>
      </div>
      <div class="exec-active-filters" id="execActiveFilters"${pairs.length ? '' : ' hidden'}><div class="exec-filter-chips" id="execFilterChips">${pairs.map(([key, label, value]) => `<span class="exec-filter-chip"><span>${h(label)}: ${h(value)}</span><button type="button" data-pl="ihr-clear" data-ihr-key="${h(key)}" aria-label="Clear ${h(label)}">×</button></span>`).join('')}</div><button class="btn btn-ghost" type="button" id="execClearFilters" data-pl="ihr-reset">Clear all</button></div>

      <div class="exec-insight" id="execInsightBanner">
        <div class="exec-insight-icon">✦</div>
        <div class="exec-insight-copy"><b>Executive insight:</b> <span id="execInsightText">${h(d.insight)}</span></div>
        <button class="btn btn-secondary" id="viewPeopleRisks" type="button" data-pl="ihr-risks">View risks</button>
      </div>

      <div class="exec-summary-grid">
        <button class="card exec-summary-card" type="button" data-pl="ihr-metric" data-ihr-metric="performance">
          <div class="exec-summary-head"><div><span class="exec-kicker">Organisation performance</span><b>People performance</b></div><span class="exec-summary-icon">◎</span></div>
          <div class="exec-summary-pair"><div><span>Goal progress score</span><strong id="execOverallScore">${PL.ihrPct(m.score, 1)}</strong><small class="${sd.cls}" id="execOverallDelta">${h(sd.text)}</small></div><div><span>High performers</span><strong id="execHighPerformers">${PL.ihrPct(m.high)}</strong><small>of rated employees</small></div></div>
        </button>
        <button class="card exec-summary-card" type="button" data-pl="ihr-metric" data-ihr-metric="goals">
          <div class="exec-summary-head"><div><span class="exec-kicker">Goals &amp; strategy</span><b>Execution quality</b></div><span class="exec-summary-icon">↗</span></div>
          <div class="exec-summary-pair"><div><span>Goals on track</span><strong id="execGoalsTrack">${PL.ihrPct(m.goals)}</strong><small class="${gd.cls}">${h(gd.text)}</small></div><div><span>Strategic alignment</span><strong id="execAlignment">${PL.ihrPct(m.alignment)}</strong><small>goals linked to strategy</small></div></div>
        </button>
        <button class="card exec-summary-card" type="button" data-pl="ihr-metric" data-ihr-metric="reviews">
          <div class="exec-summary-head"><div><span class="exec-kicker">Review governance</span><b>Cycle completion</b></div><span class="exec-summary-icon">◷</span></div>
          <div class="exec-summary-pair"><div><span>Reviews complete</span><strong id="execReviewsComplete">${PL.ihrPct(m.reviews)}</strong><small class="${rd.cls}">${h(rd.text)}</small></div><div><span>Overdue</span><strong id="execReviewsOverdue">${m.overdue}</strong><small class="${m.overdue ? 'bad' : ''}">${m.overdue ? 'requires escalation' : 'none past due'}</small></div></div>
        </button>
      </div>

      <div class="exec-analytics-grid">
        <div class="card exec-analytics-card">
          <div class="card-head exec-card-head"><div><h3>Performance distribution</h3><p id="distributionSubtitle">${h(unit === 'All Company' ? 'Enterprise' : unit)} performance bands</p></div><span class="pill blue" id="distributionPopulation">${m.population} people</span></div>
          <div class="card-body"><div class="exec-mini-chart-wrap compact"><canvas id="execDistributionChart"></canvas></div></div>
          <div class="exec-analytics-foot">
            <button type="button" data-pl="ihr-metric" data-ihr-metric="distribution-high"><small>Exceptional</small><b id="distHighCount">${dist.exceptional} employee${dist.exceptional === 1 ? '' : 's'}</b></button>
            <button type="button" data-pl="ihr-metric" data-ihr-metric="distribution-core"><small>Solid performance</small><b id="distCoreCount">${dist.core} employee${dist.core === 1 ? '' : 's'}</b></button>
            <button type="button" data-pl="ihr-metric" data-ihr-metric="distribution-risk"><small>Needs support</small><b id="distRiskCount">${dist.risk} employee${dist.risk === 1 ? '' : 's'}</b></button>
          </div>
        </div>
        <div class="card exec-analytics-card">
          <div class="card-head exec-card-head"><div><h3 id="unitChartTitle">${unit === 'All Company' ? 'Business unit performance' : h(unit) + ' performance dimensions'}</h3><p id="unitChartSubtitle">${unit === 'All Company' ? 'Performance, goal execution, reviews and strategy alignment' : 'Current performance dimensions against the enterprise threshold'}</p></div><span class="pill blue">Target ≥ ${d.target}%</span></div>
          <div class="card-body"><div class="exec-mini-chart-wrap"><canvas id="execUnitPerformanceChart"></canvas></div></div>
          <div class="exec-chart-context"><span class="benchmark-key">Enterprise threshold ${d.target}%</span><span class="risk-key" id="unitChartRiskText">${unit === 'All Company' ? `${below} unit${below === 1 ? '' : 's'} below threshold` : (m.score != null && m.score >= d.target ? 'Performance at/above threshold' : 'Performance below threshold')}</span></div>
        </div>
        <div class="card exec-analytics-card">
          <div class="card-head exec-card-head"><div><h3>Review governance pipeline</h3><p>Completion through the active performance cycle</p></div><span class="pill ${PL.ihrTone(m.reviews) || 'blue'}" id="reviewPipelineStatus">${PL.ihrPct(m.reviews)} complete</span></div>
          <div class="card-body"><div class="exec-mini-chart-wrap"><canvas id="execReviewPipelineChart"></canvas></div></div>
          <div class="exec-analytics-foot">
            <div><small>Manager assessment</small><b id="pipelineManager">${PL.ihrPct(p.manager)}</b></div>
            <div><small>Calibration</small><b id="pipelineCalibration">${PL.ihrPct(p.calibration)}</b></div>
            <div><small>Final sign-off</small><b id="pipelineSignoff">${PL.ihrPct(p.signoff)}</b></div>
          </div>
        </div>
      </div>

      <div class="exec-primary-grid">
        <div class="card exec-top-performers">
          <div class="card-head exec-card-head"><div><h3>Performance leaders</h3><p>Highest goal progress in scope</p></div><button class="btn btn-ghost" type="button" data-pl="ihr-go" data-ihr-go="scorecards">View scorecards</button></div>
          <div class="exec-leaderboard" id="execLeaderboard">${leaders.length ? leaders.map((x, i) => `<button class="leader-card rank-${i + 1}" type="button" data-pl="ihr-employee" data-ihr-id="${h(x.id)}"><div class="leader-avatar">${h(x.initials)}</div><div class="leader-rank">${i + 1}${i === 0 ? 'st' : i === 1 ? 'nd' : 'rd'}</div><div class="leader-name">${h(x.name)}</div><span class="leader-score" title="Goal progress">${PL.ihrPct(x.score)} goal progress</span>${x.scorecard ? `<span class="leader-score" title="Latest final scorecard, 1-6 scale">Scorecard ${h(PL.num(x.scorecard.score, 2))} (${h(x.scorecard.status === 'FINAL' ? 'final' : 'draft')})</span>` : ''}</button>`).join('') : '<div class="empty" style="grid-column:1/-1">No employee scorecards in this scope.</div>'}</div>
          <div class="exec-distribution-strip">
            <button type="button" data-pl="ihr-metric" data-ihr-metric="distribution-high"><span class="dot good"></span><b id="distHigh">${PL.ihrPct(pctOfRated(dist.exceptional))}</b><small>Exceptional</small></button>
            <button type="button" data-pl="ihr-metric" data-ihr-metric="distribution-core"><span class="dot blue"></span><b id="distCore">${PL.ihrPct(pctOfRated(dist.core))}</b><small>Solid</small></button>
            <button type="button" data-pl="ihr-metric" data-ihr-metric="distribution-risk"><span class="dot warn"></span><b id="distRisk">${PL.ihrPct(pctOfRated(dist.risk))}</b><small>Needs support</small></button>
          </div>
        </div>

        <div class="card exec-team-card">
          <div class="card-head exec-card-head">
            <div><h3>Organisation performance trend</h3><p id="teamPerformanceSubtitle">${s.view === 'teams' ? (unit === 'All Company' ? 'Business-unit comparison across performance, goal execution, reviews and strategy alignment' : h(unit) + ' score by performance dimension') : h(PL.ihrUnitLabel(d)) + ' · 12-month performance, goal, review and alignment trajectory'}</p></div>
            <div class="exec-segment" role="group" aria-label="Chart view"><button class="${s.view === 'trend' ? 'active' : ''}" type="button" data-pl="ihr-view" data-ihr-view="trend">Trend</button><button class="${s.view === 'teams' ? 'active' : ''}" type="button" data-pl="ihr-view" data-ihr-view="teams">Teams</button></div>
          </div>
          <div class="exec-chart-stat-row">
            <div class="exec-chart-stat"><small>Current goal progress</small><b id="trendCurrentScore">${PL.ihrPct(m.score, 1)}</b><span id="trendScoreDelta">${sdelta(scoreSeriesDelta)}</span></div>
            <div class="exec-chart-stat"><small>Goals on track</small><b id="trendCurrentGoals">${PL.ihrPct(m.goals)}</b><span id="trendGoalGap">${gap(m.goals)}</span></div>
            <div class="exec-chart-stat"><small>Review completion</small><b id="trendCurrentReviews">${PL.ihrPct(m.reviews)}</b><span id="trendReviewDelta">${sdelta(reviewSeriesDelta)}</span></div>
            <div class="exec-chart-stat"><small>Strategic alignment</small><b id="trendCurrentAlignment">${PL.ihrPct(m.alignment)}</b><span id="trendAlignmentGap">${gap(m.alignment)}</span></div>
          </div>
          <div class="card-body" style="padding-top:4px"><div class="exec-chart-wrap"><canvas id="teamPerformanceChart"></canvas></div></div>
        </div>
      </div>

      <div class="exec-secondary-grid">
        <div class="card exec-objectives-card">
          <div class="card-head exec-card-head"><div><h3>Priority goals &amp; performance objectives</h3><p>Material objectives requiring executive visibility</p></div><button class="btn btn-ghost" type="button" data-pl="ihr-go" data-ihr-go="objectives">View all</button></div>
          <div class="exec-objectives-table" id="execObjectivesTable"><div class="exec-objective-row header"><div>Objective</div><div>Owner</div><div>Progress</div><div>Status</div><div></div></div>${objectives.length ? objectives.map((o) => `<div class="exec-objective-row" role="button" tabindex="0" data-pl="ihr-objective" data-ihr-id="${h(o.id)}"><div class="objective-name"><b>${h(o.name)}</b><small>${h(o.code)} · ${h(o.unit)}</small></div><div class="objective-owner"><span class="mini-avatar">${h(o.initials)}</span><span>${h(o.owner)}</span></div><div class="objective-progress"><div class="progress"><span style="width:${Math.max(0, Math.min(100, o.progress))}%"></span></div><span>${o.progress}%</span></div><span class="pill ${statusTone(o.status)}">${h(o.status)}</span><button class="row-more" type="button" aria-label="Open objective">⋯</button></div>`).join('') : '<div class="empty">No company or department objectives in this scope.</div>'}</div>
        </div>

        <div class="card exec-capability-card">
          <div class="card-head exec-card-head"><div><h3>Performance by capability</h3><p>${capSub}</p></div><span class="pill blue" id="capabilityPeriod">${h(d.period.label)}</span></div>
          <div class="exec-capability-list" id="execCapabilityList">${capRows.length ? capRows.map((r) => { const v = r.value; const delta = v != null && r.prior != null ? v - r.prior : null; return `<div class="capability-row" role="button" tabindex="0" data-pl="ihr-capability" data-ihr-name="${h(r.name)}"><div class="capability-head"><span>${h(r.name)}</span><b>${PL.ihrPct(v)}</b></div><div class="capability-track"><span style="width:${v == null ? 0 : Math.max(0, Math.min(100, v))}%"></span><i class="capability-benchmark" style="left:${d.target}%" aria-hidden="true"></i></div><div class="capability-meta"><span class="${delta == null ? '' : delta >= 0 ? 'positive' : 'negative'}">${delta == null ? 'No prior-period score' : `${delta >= 0 ? '+' : ''}${delta} pts vs prior period`}</span><span>Target ${d.target}% · gap ${v == null ? '—' : `${v - d.target >= 0 ? '+' : ''}${v - d.target}`}</span></div></div>`; }).join('') : '<div class="empty">No capability scores in this scope.</div>'}</div>
        </div>
      </div>

      <div class="exec-footer-grid">
        <div class="card exec-action-card">
          <div class="card-head exec-card-head"><div><h3>Executive action queue</h3><p>Decisions, escalations and calibration items</p></div><span class="pill warn" id="actionQueueCount">${actions.length} action${actions.length === 1 ? '' : 's'}</span></div>
          <div class="exec-action-list" id="execActionList">${actions.map((a) => `<div class="exec-action-item" role="button" tabindex="0" data-pl="ihr-action" data-ihr-type="${h(a.type)}"><div class="exec-action-icon">${h(a.icon)}</div><div><b>${h(a.title)}</b><p>${h(a.meta)}</p></div><span class="pill ${h(a.tone)}">${h(a.status)}</span></div>`).join('')}</div>
        </div>
        <div class="card exec-alignment-card">
          <div class="card-head exec-card-head"><div><h3>Goal cascade health</h3><p>Corporate → department → employee line of sight</p></div><button class="btn btn-ghost" type="button" data-pl="ihr-go" data-ihr-go="strategy">Open cascade</button></div>
          <div class="card-body">
            ${cRow('Corporate objectives cascaded', cs.corporate, 'strategic objectives')}
            ${cRow('Department goals linked', cs.department, 'goals', 'alignmentDept')}
            ${cRow('Employee goals linked', cs.employee, 'goals in the period', 'alignmentEmployee')}
            ${cRow('Evidence attached', cs.evidence, 'goals in the period', 'alignmentEvidence')}
          </div>
        </div>
      </div>
    </section>`;
  const dr = s.drawer;
  const drawer = `<div class="drawer-scrim${dr ? ' open' : ''}" id="detailScrim" data-pl="ihr-close"></div>
    <div class="drawer${dr ? ' open' : ''}" id="detailDrawer"><div class="drawer-head"><div class="drawer-head-main"><div class="drawer-eyebrow" id="drawerEyebrow">${h(dr ? dr.eyebrow : 'Record detail')}</div><b id="drawerTitle">${h(dr ? dr.title : 'Details')}</b><div class="drawer-subtitle" id="drawerSubtitle">${h(dr ? dr.subtitle : '')}</div></div><button class="icon-btn" id="drawerClose" type="button" aria-label="Close detail panel" data-pl="ihr-close">×</button></div><div class="drawer-body" id="drawerBody">${dr ? dr.body : ''}</div></div>`;
  return `<div class="page ihr-exec${e.state === 'loading' ? ' ihr-reloading' : ''}">${PL.ihrP(html + drawer)}</div>`;
};

/* --------------------------------------------------------------------------------------------------------- charts */
PL.ihrCharts = (d, s) => {
  const unit = d.unit; const m = d.summary; const target = d.target;
  const lowMin = (vals) => (vals.filter((v) => v != null).every((v) => v >= 50) ? 50 : 0);
  const capAvg = (() => { const v = d.capability.rows.map((r) => r.value).filter((x) => x != null); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null; })();
  const unitConfig = (scoreTitle) => {
    if (unit === 'All Company') {
      const rows = d.unitRows; const all = rows.flatMap((u) => [u.score, u.goals, u.reviews, u.alignment]);
      return { type: 'bar', data: { labels: rows.map((u) => u.unit), datasets: [{ label: 'Performance', data: rows.map((u) => u.score), backgroundColor: '#165DFF' }, { label: 'Goals', data: rows.map((u) => u.goals), backgroundColor: '#0f9d6e' }, { label: 'Reviews', data: rows.map((u) => u.reviews), backgroundColor: '#8b5cf6' }, { label: 'Alignment', data: rows.map((u) => u.alignment), backgroundColor: '#d97706' }] }, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: true } }, scales: { y: { min: lowMin(all), max: 100, title: { display: true, text: 'Performance (%)' } }, x: { title: { display: true, text: 'Business unit' }, grid: { display: false } } }, onClick: (ev, el) => { if (el.length) PL.ihrDepartment(rows[el[0].index].unit); } } };
    }
    const vals = [m.score, m.goals, m.reviews, m.alignment, capAvg];
    return { type: 'bar', data: { labels: [scoreTitle, 'Goals', 'Reviews', 'Alignment', 'Capability'], datasets: [{ label: unit, data: vals, backgroundColor: ['#165DFF', '#0f9d6e', '#8b5cf6', '#d97706', '#4f46e5'] }] }, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { min: lowMin(vals), max: 100, title: { display: true, text: 'Score (%)' } }, x: { title: { display: true, text: 'Performance dimension' }, grid: { display: false } } }, onClick: (ev, el) => { if (el.length) PL.ihrMetric(['performance', 'goals', 'reviews', 'goals', 'performance'][el[0].index]); } } };
  };
  const dist = m.dist;
  const p = d.pipeline; const pv = [p.goals, p.self, p.manager, p.calibration, p.signoff];
  const tr = d.trend;
  const trendAll = [...tr.score, ...tr.goals, ...tr.reviews, ...tr.alignment];
  return {
    'ihr-execDistributionChart': { type: 'doughnut', data: { labels: ['Exceptional', 'Solid', 'Needs support'], datasets: [{ label: 'Employees', data: [dist.exceptional, dist.core, dist.risk], backgroundColor: ['#0f9d6e', '#165DFF', '#d97706'] }] }, options: { responsive: true, maintainAspectRatio: false, cutout: '68%', centerText: { value: String(dist.rated), label: 'Rated' }, plugins: { legend: { display: true } }, onClick: (ev, el) => { if (el.length) PL.ihrMetric(['distribution-high', 'distribution-core', 'distribution-risk'][el[0].index] || 'distribution-core'); } } },
    'ihr-execUnitPerformanceChart': unitConfig('Performance'),
    'ihr-execReviewPipelineChart': { type: 'bar', data: { labels: ['Goals', 'Self', 'Manager', 'Calibration', 'Sign-off'], datasets: [{ label: 'Completion', data: pv, backgroundColor: pv.map((v) => (v == null ? '#d14343' : v >= 90 ? '#0f9d6e' : v >= 80 ? '#165DFF' : v >= 70 ? '#d97706' : '#d14343')) }] }, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { min: lowMin(pv), max: 100, title: { display: true, text: 'Completion (%)' } }, x: { title: { display: true, text: 'Review stage' }, grid: { display: false } } }, onClick: () => PL.ihrMetric('reviews') } },
    'ihr-teamPerformanceChart': s.view === 'teams' ? unitConfig('Overall') : { type: 'line', data: { labels: tr.labels, datasets: [{ label: 'Goal progress %', data: tr.score, borderColor: '#165DFF', backgroundColor: 'rgba(22,93,255,.08)', fill: true, tension: 0.35, pointRadius: 3, pointHoverRadius: 5 }, { label: 'Goals on track', data: tr.goals, borderColor: '#0f9d6e', backgroundColor: 'transparent', tension: 0.35, pointRadius: 3, pointHoverRadius: 5 }, { label: 'Review completion', data: tr.reviews, borderColor: '#8b5cf6', backgroundColor: 'transparent', tension: 0.35, pointRadius: 3, pointHoverRadius: 5 }, { label: 'Strategic alignment', data: tr.alignment, borderColor: '#d97706', backgroundColor: 'transparent', tension: 0.35, pointRadius: 3, pointHoverRadius: 5 }, { label: 'Enterprise target', data: Array(tr.labels.length).fill(target), borderColor: '#64748b', backgroundColor: 'transparent', borderDash: [5, 5], borderWidth: 1.4, pointRadius: 0 }] }, options: { responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, plugins: { legend: { display: true, position: 'bottom' } }, scales: { y: { min: lowMin(trendAll), max: 100, title: { display: true, text: 'Performance (%)' }, grid: { color: '#eef1f4' } }, x: { title: { display: true, text: 'Reporting month' }, grid: { display: false } } }, onClick: (ev, el) => { if (el.length) { const lbl = ['Goal progress %', 'Goals on track', 'Review completion', 'Strategic alignment', 'Enterprise target'][el[0].datasetIndex] || ''; PL.ihrMetric(lbl.includes('Goal') || lbl.includes('Alignment') ? 'goals' : lbl.includes('Review') ? 'reviews' : 'performance'); } } } }
  };
};

PL.wire.dashboard = (w) => {
  const d = PL.ihrLast; if (!d) return;
  const s = PL.ihrState();
  const cfg = PL.ihrCharts(d, s);
  Object.keys(cfg).forEach((id) => { const c = w.querySelector('#' + id); if (c && !c.__ihrChart) new PL.IhrChart(c, cfg[id]); });
};

/* ------------------------------------------------------------------------------------------------------- the drawer */
PL.ihrDrawer = (dr) => { PL.ihrState().drawer = dr; PL.redraw(); };
PL.ihrToast = (msg) => { let host = document.getElementById('ihr-toast-host'); if (!host) { host = document.createElement('div'); host.id = 'ihr-toast-host'; host.className = 'ihr-exec'; host.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;overflow:visible;background:none;margin:0;padding:0;z-index:80'; host.innerHTML = '<div class="ihr-toast" id="ihr-toast"></div>'; document.body.appendChild(host); } const t = document.getElementById('ihr-toast'); t.textContent = msg; t.classList.add('ihr-show'); clearTimeout(PL.ihrToastT); PL.ihrToastT = setTimeout(() => t.classList.remove('ihr-show'), 2200); };
PL.ihrRow = (label, sub, value) => `<div class="evidence-row"><div><b>${h(label)}</b><p>${h(sub)}</p></div><strong>${h(value)}</strong></div>`;
PL.ihrBtns = (btns) => `<div class="drawer-actions" style="margin-top:16px">${btns.map(([cls, label, page, extra]) => `<button class="btn ${cls}" type="button" data-pl="ihr-go" data-ihr-go="${h(page)}"${extra || ''}>${h(label)}</button>`).join('')}</div>`;
PL.ihrMetric = (key) => {
  const d = PL.ihrLast; if (!d) return; const m = d.summary; const unit = d.unit; const pc = PL.ihrPct;
  const cs = d.cascade; const cp = (x) => (x.total ? Math.round((x.done / x.total) * 100) : null);
  const rated = m.dist.rated; const share = (n) => (rated ? Math.round((n / rated) * 100) : null);
  const metric = {
    performance: ['People performance', `${pc(m.score, 1)} overall score`, 'The executive performance score combines individual scorecards, role outcomes, behaviours and goal delivery within the selected scope.', [['High performers', pc(m.high)], ['Needs support', pc(share(m.dist.risk))], ['Goal alignment', pc(m.alignment)]]],
    goals: ['Goal execution', `${pc(m.goals)} of goals on track`, 'Goal execution measures progress against approved employee and department objectives, with line of sight to the corporate strategy.', [['Strategically aligned', pc(m.alignment)], ['Department linkage', pc(cp(cs.department))], ['Evidence coverage', pc(cp(cs.evidence))]]],
    reviews: ['Review governance', `${pc(m.reviews)} complete`, 'Performance review completion covers employee submission, manager assessment, calibration and approval for the active cycle.', [['Complete', pc(m.reviews)], ['Overdue', String(m.overdue)], ['Remaining', m.reviews == null ? '—' : pc(Math.max(0, 100 - m.reviews))]]],
    'distribution-high': ['Exceptional performance', `${pc(share(m.dist.exceptional))} of employees`, 'Employees in the exceptional performance band. Use calibration and evidence controls before finalising reward or talent decisions.', [['Exceptional', pc(share(m.dist.exceptional))], ['Solid performance', pc(share(m.dist.core))], ['Needs support', pc(share(m.dist.risk))]]],
    'distribution-core': ['Solid performance', `${pc(share(m.dist.core))} of employees`, 'Employees delivering consistently within the expected performance band.', [['Exceptional', pc(share(m.dist.exceptional))], ['Solid performance', pc(share(m.dist.core))], ['Needs support', pc(share(m.dist.risk))]]],
    'distribution-risk': ['Performance support', `${pc(share(m.dist.risk))} of employees`, 'Employees below the expected performance band. Drill into goals, evidence and manager actions before making final decisions.', [['Needs support', pc(share(m.dist.risk))], ['Reviews overdue', String(m.overdue)], ['Goals on track', pc(m.goals)]]]
  }[key] || ['Executive metric', 'Performance detail', 'Current executive performance indicator.', []];
  PL.ihrDrawer({ eyebrow: 'Executive Overview · ' + unit, title: metric[0], subtitle: metric[1], body: (`<div class="drawer-note">${h(metric[2])}</div><div class="drawer-section"><div class="drawer-section-title">Key indicators</div>${metric[3].map((x) => PL.ihrRow(x[0], `${unit} · ${d.period.label}`, x[1])).join('')}</div>${PL.ihrBtns([['btn-secondary', 'Employee scorecards', 'scorecards'], ['btn-primary', 'Performance reviews', 'reviews']])}`) });
};
PL.ihrDepartment = (unitName) => {
  const d = PL.ihrLast; if (!d) return; const u = d.unitRows.find((x) => x.unit === unitName); if (!u) return;
  const ins = `${unitName} has ${u.people} ${u.people === 1 ? 'person' : 'people'} in scope: ${PL.ihrPct(u.score, 1)} performance, ${PL.ihrPct(u.goals)} of ${u.goalCount} goal${u.goalCount === 1 ? '' : 's'} on track and ${u.reviewCount ? PL.ihrPct(u.reviews) + ' of reviews complete' : 'no reviews in the period'}.`;
  PL.ihrDrawer({ eyebrow: 'Executive Overview · Business unit', title: unitName, subtitle: 'People performance health and governance', body: (`<div class="grid detail-kpis"><div class="detail-stat"><small>Performance</small><b>${PL.ihrPct(u.score, 1)}</b></div><div class="detail-stat"><small>Goals on track</small><b>${PL.ihrPct(u.goals)}</b></div><div class="detail-stat"><small>Reviews complete</small><b>${PL.ihrPct(u.reviews)}</b></div></div><div class="drawer-section"><div class="drawer-section-title">Executive interpretation</div><div class="drawer-note">${h(ins)}</div></div><div class="drawer-actions" style="margin-top:16px"><button class="btn btn-secondary" type="button" data-pl="ihr-unit" data-ihr-unit="${h(unitName)}">Filter dashboard</button><button class="btn btn-primary" type="button" data-pl="ihr-go" data-ihr-go="scorecards">Open team scorecards</button></div>`) });
};

/* -------------------------------------------------------------------------------------------------------- actions */
PL.ihrRefetch = () => { PL.redraw(); };
document.addEventListener('change', (ev) => {
  const t = ev.target; if (!t || !t.dataset || !t.dataset.ihrSel) return;
  const s = PL.ihrState();
  if (t.dataset.ihrSel === 'unit') { s.unit = t.value; s.filters.manager = PL.ihrDefaults.manager; PL.ihrSave(); }
  if (t.dataset.ihrSel === 'period') s.period = t.value;
  PL.ihrRefetch();
}, true);
PL.actions['ihr-filters'] = () => { const s = PL.ihrState(); s.panel = !s.panel; PL.redraw(); };
PL.actions['ihr-filters-close'] = () => { PL.ihrState().panel = false; PL.redraw(); };
PL.actions['ihr-apply'] = () => {
  const s = PL.ihrState(); const next = { ...s.filters };
  document.querySelectorAll('[data-ihr-f]').forEach((el) => { next[el.dataset.ihrF] = el.value; });
  const per = document.querySelector('[data-ihr-p]'); if (per) s.period = per.value;
  s.filters = next; s.panel = false; PL.ihrSave(); PL.ihrRefetch(); PL.ihrToast('Executive filters applied');
};
PL.actions['ihr-reset'] = () => { const s = PL.ihrState(); s.filters = { ...PL.ihrDefaults }; s.unit = 'All Company'; s.period = ''; try { localStorage.removeItem('perfExecutiveFilters'); } catch (_) { /* storage unavailable */ } PL.ihrRefetch(); };
PL.actions['ihr-clear'] = (el) => {
  const s = PL.ihrState(); const k = el.dataset.ihrKey;
  if (k === 'unit') s.unit = 'All Company'; else if (k === 'period') s.period = ''; else if (k in PL.ihrDefaults) s.filters[k] = PL.ihrDefaults[k];
  PL.ihrSave(); PL.ihrRefetch();
};
PL.actions['ihr-view'] = (el) => { PL.ihrState().view = el.dataset.ihrView === 'teams' ? 'teams' : 'trend'; PL.redraw(); };
PL.actions['ihr-close'] = () => { PL.ihrState().drawer = null; PL.redraw(); };
PL.actions['ihr-go'] = (el) => { PL.ihrState().drawer = null; PL.go(el.dataset.ihrGo); };
PL.actions['ihr-unit'] = (el) => { const s = PL.ihrState(); s.unit = el.dataset.ihrUnit; s.filters.manager = PL.ihrDefaults.manager; s.drawer = null; PL.ihrSave(); PL.ihrRefetch(); };
PL.actions['ihr-metric'] = (el) => PL.ihrMetric(el.dataset.ihrMetric);
PL.actions['ihr-risks'] = () => {
  const d = PL.ihrLast; if (!d) return; const m = d.summary;
  const rated = m.dist.rated; const riskShare = rated ? Math.round((m.dist.risk / rated) * 100) : null;
  const risks = [
    ['Overdue review governance', `${m.overdue} overdue review${m.overdue === 1 ? '' : 's'}`, m.overdue ? 'bad' : 'good'],
    ['Goal alignment', m.alignment == null ? 'No active goals in scope' : `${Math.round(100 - m.alignment)}% of active goals are not linked to strategy`, m.alignment != null && m.alignment >= d.target ? 'good' : 'warn'],
    ['Performance support', riskShare == null ? 'No rated employees in scope' : `${riskShare}% of employees require targeted support`, riskShare ? 'warn' : 'good'],
    ['Goal execution', m.goals == null ? 'No active goals in scope' : `${Math.round(100 - m.goals)}% of goals are not currently on track`, m.goals != null && m.goals >= d.target ? 'good' : 'warn']
  ];
  PL.ihrDrawer({ eyebrow: 'Executive Overview · Risk view', title: 'People performance risks', subtitle: d.unit + ' · prioritised management attention', body: (`<div class="drawer-note">Risks are surfaced from performance, review, goal and evidence controls. They are intended to guide management review, not replace manager judgement or HR governance.</div><div class="drawer-section"><div class="drawer-section-title">Current exceptions</div>${risks.map((r) => `<div class="evidence-row"><div><b>${h(r[0])}</b><p>${h(r[1])}</p></div><span class="pill ${r[2]}">${r[2] === 'bad' ? 'High' : r[2] === 'good' ? 'Clear' : 'Attention'}</span></div>`).join('')}</div>${PL.ihrBtns([['btn-secondary', 'Open review cycle', 'reviews'], ['btn-primary', 'Open risk register', 'risks']])}`) });
};
PL.actions['ihr-employee'] = (el) => {
  const d = PL.ihrLast; if (!d) return; const e = d.leaders.find((x) => x.id === el.dataset.ihrId); if (!e) return;
  PL.ihrDrawer({ eyebrow: 'Executive Overview · Employee scorecard', title: e.name, subtitle: [e.title, e.unit].filter(Boolean).join(' · '), body: (`<div class="drawer-toolbar"><span class="pill ${PL.ihrTone(e.score) || 'blue'}">${PL.ihrPct(e.score)} overall score</span><span class="pill blue">Review: ${h(e.review)}</span></div><div class="drawer-section"><div class="drawer-section-title">Performance summary</div>${e.goals.map((g) => PL.ihrRow(g.title, g.target != null ? `Target ${g.target}` : 'Goal progress', Math.round(g.progress) + '%')).join('') || '<div class="drawer-note">No goals in this period.</div>'}</div>${PL.ihrBtns([['btn-primary', 'Open full scorecard', 'scorecards']])}`) });
};
PL.actions['ihr-objective'] = (el, ev) => {
  const d = PL.ihrLast; if (!d) return; const o = d.objectives.find((x) => x.id === el.dataset.ihrId); if (!o) return;
  const tone = o.status === 'On track' ? 'good' : o.status === 'At risk' ? 'warn' : 'bad';
  PL.ihrDrawer({ eyebrow: 'Executive Overview · Objective', title: o.name, subtitle: `${o.code} · ${o.unit}`, body: (`<div class="drawer-toolbar"><span class="pill ${tone}">${h(o.status)}</span><span class="pill blue">${o.progress}% progress</span></div><div class="drawer-section"><div class="drawer-section-title">Objective</div>${PL.ihrRow('Owner', o.unit, o.owner)}${PL.ihrRow('Progress', 'Against the approved target', o.progress + '%')}<div class="drawer-progress"><span style="width:${Math.max(0, Math.min(100, o.progress))}%"></span></div></div>${PL.ihrBtns([['btn-primary', 'Open objectives & KPIs', 'objectives']])}`) });
};
PL.actions['ihr-capability'] = (el) => {
  const d = PL.ihrLast; if (!d) return; const r = d.capability.rows.find((x) => x.name === el.dataset.ihrName); if (!r) return;
  const v = r.value == null ? 0 : r.value;
  const note = d.capability.source === 'reviews' ? 'Capability scores aggregate approved competency and behaviour ratings in the selected scope. Use the employee scorecards for evidence, manager narrative and development actions.' : 'This score is the average progress of the goals in this balanced-scorecard perspective for the selected scope. Use the employee scorecards for evidence, manager narrative and development actions.';
  PL.ihrDrawer({ eyebrow: 'Executive Overview · Capability', title: r.name, subtitle: `${d.unit} · ${PL.ihrPct(r.value)} current score`, body: (`<div class="drawer-note">${h(note)}</div><div class="drawer-section"><div class="drawer-section-title">Current health</div><div class="drawer-progress"><span style="width:${Math.max(0, Math.min(100, v))}%"></span></div><div style="display:flex;justify-content:space-between;margin-top:7px;font-size:10px;color:#64748b"><span>Current ${PL.ihrPct(r.value)}</span><span>Enterprise threshold ${d.target}%</span></div></div>${PL.ihrBtns([['btn-primary', 'Open employee scorecards', 'scorecards']])}`) });
};
PL.actions['ihr-action'] = (el) => {
  const d = PL.ihrLast; if (!d) return; const a = d.actions.find((x) => x.type === el.dataset.ihrType); if (!a) return;
  PL.ihrDrawer({ eyebrow: 'Executive Overview · Action queue', title: a.title, subtitle: a.meta, body: (`<div class="drawer-toolbar"><span class="pill ${h(a.tone)}">${h(a.status)}</span></div><div class="drawer-section"><div class="drawer-section-title">Management action</div><div class="drawer-note">Open the relevant workflow to review accountable owners, evidence, comments, due dates and approval status before closing the action.</div></div>${PL.ihrBtns([['btn-secondary', 'Open workplan', 'tasks'], ['btn-primary', 'Open workflow', a.page]])}`) });
};
PL.actions['ihr-pack'] = async (el) => {
  if (el.disabled) return; el.disabled = true; el.classList.add('pl-busy');
  try {
    const s = PL.ihrState();
    const r = await PL.post('/performance/reports/preview', { type: 'goals_progress', name: 'Executive pack: goals and objectives', category: 'Executive', filters: { department: s.unit !== 'All Company' ? s.unit : undefined } });
    modal(r.title, `${r.rows} row${r.rows === 1 ? '' : 's'} · not saved`, `<iframe sandbox title="Executive pack" style="width:100%;height:62vh;border:1px solid var(--line);border-radius:8px" srcdoc="${PL.esc(r.html)}"></iframe>`, '<button class="btn" data-action="close-overlays" type="button">Close</button><button class="btn" data-page="reports" type="button">Open reports</button>');
  } catch (e) { toast('No pack', PL.msg(e)); } finally { el.disabled = false; el.classList.remove('pl-busy'); }
};
document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape' && PL.ui.ihr && PL.ui.ihr.drawer) { PL.ui.ihr.drawer = null; PL.redraw(); return; }
  if (ev.key !== 'Enter' && ev.key !== ' ') return;
  const t = ev.target; if (!t || !t.matches || !t.matches('.ihr-exec [role="button"][data-pl]')) return;
  ev.preventDefault(); t.click();
}, true);
