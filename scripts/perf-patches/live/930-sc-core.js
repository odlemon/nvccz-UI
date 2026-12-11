/* Scorecards core (S1, Reviews & Scorecards build): selection state lives in the address bar, loaders for the governance matrix,
 * the staged draft-change store and the view registry other files hang their layers on.
 *   ?tab=org|dept|board|ceo|emp  ?context  ?period=Q3-2026  ?mode=APPROVED_LIVE|APPROVED_ONLY|DRAFT_INCLUDED  ?status=AHEAD|ON_TRACK|WATCH
 *   ?q  ?dept  ?person  ?review=<reviewId>  ?kpi=<goalId>  ?perspective=<key>
 * Contract for S2: PL.scView.register('kpi'|'perspective', ctx => html), PL.scCurrent(), PL.scInvalidate(), PL.scBack(), PL.scSel(). */
PL.sc = PL.sc || {};
PL.sc.staged = PL.sc.staged || {}; // cardId -> { 'goalId|FIELD': change } : edits not yet sent to the server (Save draft sends them)
PL.sc.errs = PL.sc.errs || {}; // cache key -> { status, code } of the last failed read
PL.sc.edit = !!PL.sc.edit;
PL.sc.compare = !!PL.sc.compare;
PL.SC_API = '/performance/scorecards/governance';
PL.SC_MODES = [['APPROVED_LIVE', 'Approved + live data'], ['APPROVED_ONLY', 'Approved values only'], ['DRAFT_INCLUDED', 'Draft changes included']];
PL.SC_STATUS = [['', 'All statuses'], ['AHEAD', 'Ahead'], ['ON_TRACK', 'On track'], ['WATCH', 'Watch']];
PL.SC_TONES = [['#1267f5', '#f1f6ff', '#eaf2ff'], ['#0f9c74', '#f0fbf7', '#e7f8f1'], ['#dc8a0b', '#fff9ef', '#fff3df'], ['#7355e6', '#f7f3ff', '#efe9ff']];
PL.SC_ICONS = ['<path d="M4 20V10m6 10V4m6 16v-7m4 7H2"></path>', '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"></path>', '<path d="M12 3 4 6v5c0 5 3 8 8 10 5-2 8-5 8-10V6l-8-3Z"></path><path d="m9 12 2 2 4-4"></path>', '<path d="M4 20V10m8 10V4m8 16v-7"></path><path d="m3 10 4-4 5 4 6-7 3 3"></path>'];
PL.scIcon = (i) => `<svg viewBox="0 0 24 24" aria-hidden="true">${PL.SC_ICONS[i % PL.SC_ICONS.length]}</svg>`;

// ------------------------------------------------------------------------------------------------ address bar
PL.scOn = () => /\/performance\/scorecards\/?$/.test(window.location.pathname);
PL.scQ = (k) => (PL.scOn() && PL.qs ? PL.qs.get(k) : null);
PL.scSetQ = (patch, opts) => (PL.scOn() && PL.qs ? PL.qs.set(patch, opts) : false);
/** Everything the page shows is read from here on each draw: leaving the page and coming back (no query) is the normal page. */
PL.scSel = () => {
  const self = PL.scSelfOnly(); const review = PL.scQ('review');
  let tab = PL.scQ('tab'); if (!PL.SC_TABS.some((t) => t[0] === tab)) tab = null;
  if (self || review) tab = 'emp'; else if (!tab || (PL.tabAllowed && !PL.tabAllowed('scorecards', tab))) tab = PL.scDefaultTab();
  const mode = PL.scQ('mode'); const status = PL.scQ('status');
  const sel = {
    tab, ctx: PL.scQ('context') || 'ORG', period: PL.scQ('period') || '', mode: PL.SC_MODES.some((m) => m[0] === mode) ? mode : 'APPROVED_LIVE',
    status: PL.SC_STATUS.some((s) => s[0] === status) ? status : '', q: PL.scQ('q') || '', dept: PL.scQ('dept') || '', person: self ? PL.me().id || '' : (PL.scQ('person') || ''),
    review: review || '', kpi: PL.scQ('kpi') || '', perspective: PL.scQ('perspective') || '', edit: PL.sc.edit, compare: PL.sc.compare,
  };
  if (review && PL.scReviewSel) PL.scReviewSel(sel); // review-driven: the person and period come from the review
  if (tab === 'dept' && !sel.dept) { const it = PL.scComboItems('dept'); if (it && it.length) { sel.dept = it[0].v; PL.scSetQ({ dept: sel.dept }); } }
  return sel;
};
PL.scKeyOf = (sel) => (sel.tab === 'org' ? 'ORG' : sel.tab === 'board' ? 'BOARD' : sel.tab === 'ceo' ? 'CEO' : sel.tab === 'dept' ? (sel.dept ? `DEPT:${sel.dept}` : null) : (sel.person ? `EMP:${sel.person}` : null));
PL.scQuery = (sel, extra) => {
  const k = PL.scKeyOf(sel); if (!k) return null;
  const p = new URLSearchParams({ scorecardKey: k, dataMode: sel.mode, compare: '1' });
  if (sel.period) p.set('period', sel.period);
  if (sel.status) p.set('status', sel.status);
  if (sel.q) p.set('q', sel.q);
  if (sel.tab === 'org') p.set('context', sel.ctx || 'ORG');
  Object.entries(extra || {}).forEach(([a, b]) => { if (b != null && b !== '') p.set(a, b); });
  return p.toString();
};
PL.scBack = () => {
  const s = PL.scSel();
  if (s.kpi) PL.scSetQ({ kpi: null }); else if (s.perspective) PL.scSetQ({ perspective: null });
  PL.redraw();
};
/** Change selection keys (null removes). Staged edits belong to one card: moving to another card asks first. */
PL.scGo = (patch, opts) => {
  const o = opts || {};
  const run = () => { if (o.leavesCard) PL.sc.edit = false; PL.scSetQ(patch, { replace: o.push ? false : true }); PL.redraw(); };
  if (o.leavesCard && PL.scStagedCount() > 0) { PL.scLeaveGuard(run); return; }
  run();
};
if (PL.qs && PL.qs.onPop) { if (PL.sc._unpop) PL.sc._unpop(); PL.sc._unpop = PL.qs.onPop(() => { if (PL.scOn() && state.page === 'scorecards') PL.redraw(); }); }

// ------------------------------------------------------------------------------------------------ loaders
PL.scFetch = async (path, key) => {
  try { return await (path.startsWith(`${PL.SC_API}/matrix?`) ? PL.scReadMatrix(path.slice(path.indexOf('?') + 1)) : PL.get(path)); } catch (e) { PL.sc.errs[key] = { status: Number(e && (e.status || e.statusCode)) || 0, code: String((e && (e.code || (e.data && e.data.code))) || ''), message: PL.msg(e) }; throw e; }
};
/** A person without organisation scope may read their own card only once it is published: ask the version list first, so an unpublished card is not requested (403). */
PL.scReadMatrix = async (qs) => {
  const p = new URLSearchParams(qs); const k = p.get('scorecardKey');
  const ae = PL.accessEntry(); if (ae.state === 'loading') await ae.pending;
  const a = PL.acc();
  if (a && k === `EMP:${a.userId}` && !a.isAdmin && a.scope !== 'organization') {
    const period = p.get('period');
    const v = await PL.get(`${PL.SC_API}/versions?scorecardKey=${encodeURIComponent(k)}${period ? `&period=${encodeURIComponent(period)}` : ''}`);
    if (Array.isArray(v) && !v.length) {
      const now = new Date(); const label = (period || `Q${Math.floor(now.getUTCMonth() / 3) + 1}-${now.getUTCFullYear()}`).replace('-', ' ');
      throw Object.assign(new Error(`Your scorecard for ${label} has not been published yet.`), { status: 403, code: 'NOT_PUBLISHED' });
    }
  }
  return PL.get(`${PL.SC_API}/matrix?${qs}`);
};
PL.scMx = (sel) => { const q = PL.scQuery(sel); if (!q) return null; const key = `scmx:${q}`; if (!PL.cache[key]) delete PL.sc.errs[key]; return PL.res(key, () => PL.scFetch(`${PL.SC_API}/matrix?${q}`, key)); };
PL.scMxKey = (sel) => { const q = PL.scQuery(sel); return q ? `scmx:${q}` : null; };
PL.scPeriods = (sel) => { const k = PL.scKeyOf(sel) || 'ORG'; return PL.res(`scpd:${k}`, async () => { const r = await PL.get(`${PL.SC_API}/periods?scorecardKey=${encodeURIComponent(k)}`); return Array.isArray(r) ? r : (r && r.periods) || []; }); };
PL.scContexts = () => PL.res('sccx', async () => { const r = await PL.get(`${PL.SC_API}/contexts`); return Array.isArray(r) ? r : (r && r.contexts) || []; });
PL.scChanges = (sel, periodKey) => { const k = PL.scKeyOf(sel); if (!k || !periodKey) return null; return PL.res(`scch:${k}|${periodKey}`, () => PL.get(`${PL.SC_API}/changes?scorecardKey=${encodeURIComponent(k)}&period=${encodeURIComponent(periodKey)}`)); };
/** Forget every scorecard read (after a write, or when the page is entered again) so nothing stale shows. */
PL.scInvalidate = () => { Object.keys(PL.cache).filter((k) => /^(scmx|scch|scpp|screv|sckpi):/.test(k)).forEach((k) => delete PL.cache[k]); };
window.addEventListener('click', (ev) => { const a = ev.target && ev.target.closest && ev.target.closest('[data-page]'); if (a && a.dataset.page === 'scorecards') PL.scInvalidate(); }, true);
/** Why a read failed: not published yet, outside the role's scope, or an ordinary error. */
PL.scErr = (key) => { const e = PL.sc.errs[key] || {}; const m = (PL.cache[key] && PL.cache[key].error) || e.message || ''; const code = String(e.code || '').toUpperCase(); return { status: e.status || 0, code, message: m, notPublished: code === 'NOT_PUBLISHED' || /not been published/i.test(m), noAccess: e.status === 403 || /outside what your role|not allowed|forbidden|do not have access/i.test(m) }; };
PL.scLegacyEntry = (sel) => { const p = PL.scPath(); return p ? PL.cache[p.key] : null; };
PL.scLegacy = () => PL.scLoad();

// ------------------------------------------------------------------------------------------------ formatting
PL.scN = (v, max = 1) => (v == null || v === '' || !Number.isFinite(Number(v)) ? '—' : Number(v).toLocaleString('en-GB', { maximumFractionDigits: max }));
PL.scPct = (v, max = 1) => (v == null || !Number.isFinite(Number(v)) ? '—' : `${PL.scN(v, max)}%`);
PL.scVal = (v, unit) => { if (v == null || v === '' || !Number.isFinite(Number(v))) return '—'; const n = PL.scN(v, 2); const u = String(unit || '').trim(); return !u ? n : u === '%' ? `${n}%` : /^[A-Za-z]{1,4}$/.test(u) && !/^pp$/i.test(u) ? `${n} ${u}` : `${n} ${u}`; };
PL.scDT = (iso) => { if (!iso) return ''; const d = new Date(iso); if (Number.isNaN(d.getTime())) return ''; return `${PL.fmtDate(iso)} ${d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`; };
PL.scStat = (s) => { const v = String(s || '').toUpperCase(); return v === 'AHEAD' ? ['ahead', 'Ahead'] : v === 'ON_TRACK' ? ['on-track', 'On track'] : v === 'WATCH' ? ['watch', 'Watch'] : ['nodata', 'No data']; };
PL.scTgt = (k) => `${k.direction === 'LESS_IS_BETTER' && k.target != null ? '≤ ' : ''}${PL.scVal(k.target, k.unit)}`;
PL.scPerspectives = (m) => ((m && m.perspectives) || []);

// ------------------------------------------------------------------------------------------------ staged draft changes
PL.scCardId = (m) => (m ? `${m.scorecardKey}|${m.period && m.period.key}` : '');
PL.scStagedList = (m) => Object.values(PL.sc.staged[PL.scCardId(m)] || {});
PL.scStagedCount = () => Object.values(PL.sc.staged).reduce((n, o) => n + Object.keys(o).length, 0);
PL.scStage = (m, ch) => { const id = PL.scCardId(m); (PL.sc.staged[id] = PL.sc.staged[id] || {})[`${ch.goalId}|${ch.field}`] = ch; };
PL.scUnstage = (m, goalId, field) => { const id = PL.scCardId(m); if (PL.sc.staged[id]) { delete PL.sc.staged[id][`${goalId}|${field}`]; if (!Object.keys(PL.sc.staged[id]).length) delete PL.sc.staged[id]; } };
PL.scStagedFor = (m, goalId, field) => (PL.sc.staged[PL.scCardId(m)] || {})[`${goalId}|${field}`] || null;
/** A work-in-progress warning before anything throws the staged edits away (another card, another module, closing the tab). */
PL.scLeaveGuard = (proceed) => {
  const n = PL.scStagedCount();
  PL.form({ title: 'Leave without saving?', sub: `${n} draft change${n === 1 ? '' : 's'} not saved`, danger: true, submitLabel: 'Discard and leave', fields: [], extra: `<div class="notice full" style="grid-column:1/-1"><div><strong>These edits are not saved yet</strong><p>Use Save draft to keep them. Leaving now discards them.</p></div></div>`, doneTitle: 'Draft changes discarded', onSubmit: async () => { PL.sc.staged = {}; proceed(); return 'The unsaved edits were discarded.'; } });
};
window.addEventListener('beforeunload', (ev) => { if (PL.scStagedCount() > 0) { ev.preventDefault(); ev.returnValue = ''; } });
window.addEventListener('click', (ev) => {
  if (!PL.scStagedCount()) return; const a = ev.target && ev.target.closest && ev.target.closest('#nav [data-page]'); if (!a || a.dataset.page === 'scorecards') return;
  ev.preventDefault(); ev.stopImmediatePropagation(); const page = a.dataset.page; PL.scLeaveGuard(() => PL.go(page));
}, true);

// ------------------------------------------------------------------------------------------------ view registry (S2 registers 'kpi'; 'perspective' is 933)
PL.scView = PL.scView || { map: {}, register(name, fn) { this.map[name] = fn; }, get(name) { return this.map[name] || null; } };

// ------------------------------------------------------------------------------------------------ what the other files read (S2 contract)
PL.scCurrent = () => {
  const sel = PL.scSel(); const key = PL.scMxKey(sel); const e = key && PL.cache[key]; if (!e || e.state !== 'ok' || !e.data) return null;
  const m = e.data; const leg = PL.scLegacyEntry(sel); const p = PL.scPath() || { key, base: '', gen: null, qs: '' };
  return { p, d: leg && leg.state === 'ok' ? leg.data : m, m, sel, scorecardKey: m.scorecardKey || PL.scKeyOf(sel), period: m.period && m.period.key, mode: sel.mode, status: sel.status, q: sel.q, tab: sel.tab, review: sel.review || null, cacheKey: key };
};
/** What the governance layer (940-944) reads: the card on screen. period '' = the server's current quarter until the matrix is loaded. */
PL.scGovCtx = () => {
  const sel = PL.scSel(); const k = PL.scKeyOf(sel); if (!k) return null; const mk = PL.scMxKey(sel); const e = mk && PL.cache[mk]; const m = e && e.state === 'ok' ? e.data : null;
  return { scorecardKey: k, period: (m && m.period && m.period.key) || sel.period || '', dataMode: sel.mode, status: sel.status, q: sel.q, tab: sel.tab, reviewId: sel.review || '', compare: !!sel.compare };
};
/** Run a write from a button: busy while it is in flight, one toast, always released. */
PL.scBusy = async (el, fn) => {
  if (el && (el.disabled || el.classList.contains('pl-busy'))) return;
  if (el) { el.disabled = true; el.classList.add('pl-busy'); }
  try { return await fn(); } finally { if (el && el.isConnected) { el.disabled = false; el.classList.remove('pl-busy'); } }
};
/* The sidebar entry returns to the scorecard home: without this, clicking "Scorecards" inside a perspective or KPI drill-down did nothing (same path, query kept). */
window.addEventListener('click', (ev) => {
  const a = ev.target && ev.target.closest && ev.target.closest('#nav [data-page="scorecards"]'); if (!a || state.page !== 'scorecards' || PL.scStagedCount()) return;
  const q = new URLSearchParams(window.location.search); if (!q.get('perspective') && !q.get('kpi') && !q.get('review')) return;
  ev.preventDefault(); ev.stopImmediatePropagation(); PL.scGo({ perspective: null, kpi: null, review: null });
}, true);
