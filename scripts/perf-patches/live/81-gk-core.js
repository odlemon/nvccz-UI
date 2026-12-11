/* Goals & KPIs core (Part A, U1): the page shell for /performance/objectives, its URL state, the shared period selector, the ONE
 * export control, small UI atoms and a flicker-free repaint that the tab owners build on.
 *
 * Load order is a plain string sort (live/zz-live-layer.mjs): this file loads after 70-kpi-management, 72-kpi-analytics and 80-objectives, so the
 * page registered here replaces theirs. The owners' files are 82 (OKR), 83 (detail), 84 (key-result modal), 85 (analytics), 86 (management), 87 (wizard).
 *
 * CONTRACT for the other owners (all of it optional until the owner ships; the shell falls back to the old tab body)
 *   PL.gkOkr()                -> html of the OKR tab body (what goes inside the tabs card)
 *   PL.gkAnalytics()          -> html of the KPI Analytics tab body
 *   PL.gkManagement()         -> html of the KPI Management tab body
 *   PL.gkDetail(goalId)       -> a complete page (<div class="page">..) for /performance/objectives/<goalId>
 *   PL.gkWizard(mode, kpiId)  -> a complete page for /performance/objectives/kpis/new and /kpis/<id>/edit (mode 'new' | 'edit')
 *   A renderer must be a pure function of its caches: it is called on every repaint. When data arrives, call PL.gkRepaint().
 *   Never write innerHTML yourself: the shell morphs the DOM (focus, caret, scroll and open selects survive a repaint).
 *   PL.gkFetch(key, path, {force, map}) -> {state:'loading'|'ok'|'error', data, error}; repaints when it settles; stale data stays while reloading.
 *   PL.gkUrl.get() / .param(k, d) / .set({k: v|''}, {push}) / .keys: URL state (tab, filters, period, selection). set() never redraws: call PL.gkRepaint().
 *   PL.gkExport.register(view, async (kind) => spec | null): view 'okr' | 'analytics' | 'management' | 'detail'. spec = {title, subtitle, columns, rows, meta, note, extra, period, fileSlug}
 *   PL.gkExportGroup(): the PDF / Excel / CSV group for a header (the shell uses it for the list views; detail pages put it in their own header).
 *   PL.gkOpenObjective(id, {kr}) / PL.gkOpenWizard(mode, id) / PL.gkBack(): navigation that keeps Back, filters and scroll.
 *   PL.gkPeriodSelect(value, opts) / PL.gkPeriods() / PL.gkPeriodRange(key) / PL.gkPeriodLabel(key) / PL.gkCurrentPeriod()
 *   Atoms: PL.gkAvatar PL.gkPerson PL.gkBadge PL.gkStatusBadge PL.gkConfBadge PL.gkBar PL.gkPct PL.gkDate PL.gkSkel PL.gkMorph PL.gkCss PL.gkOnPaint(fn)
 */
PL.gk = PL.gk || {};
Object.assign(PL.gk, { cache: PL.gk.cache || {}, scroll: PL.gk.scroll || {}, paintHooks: PL.gk.paintHooks || [], html: '' });

/* ------------------------------------------------------------------------------------------------ small helpers */
PL.gkCss = (id, css) => { let s = document.getElementById('gk-css-' + id); if (!s) { s = document.createElement('style'); s.id = 'gk-css-' + id; document.head.appendChild(s); } if (s.textContent !== css) s.textContent = css; };
PL.gkOnPaint = (fn) => { PL.gk.paintHooks.push(fn); };
PL.gkSlug = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
/* Dates that mean a calendar day are formatted in UTC so a browser west of Greenwich never reads the day before. */
PL.gkDate = (v, withYear = true) => {
  if (!v) return '—';
  const s = String(v); const day = /^\d{4}-\d{2}-\d{2}/.test(s);
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(s) ? s + 'T00:00:00Z' : s);
  if (Number.isNaN(d.getTime())) return '—';
  const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const dd = day ? d.getUTCDate() : d.getDate(); const mm = day ? d.getUTCMonth() : d.getMonth(); const yy = day ? d.getUTCFullYear() : d.getFullYear();
  return `${String(dd).padStart(2, '0')} ${M[mm]}${withYear ? ' ' + yy : ''}`;
};
PL.gkPct = (v) => { if (v == null || v === '' || !Number.isFinite(Number(v))) return '—'; const r = Math.round(Number(v) * 10) / 10; return `${Number.isInteger(r) ? r : r.toFixed(1)}%`; };
PL.gkInitials = (name) => String(name || '').trim().split(/\s+/).filter(Boolean).map((p) => p[0]).slice(0, 2).join('').toUpperCase() || '?';
PL.gkAvatar = (p, cls = '') => (p && p.photoUrl ? `<img class="gk-av ${cls}" src="${h(p.photoUrl)}" alt="" loading="lazy">` : `<span class="gk-av ${cls}" aria-hidden="true">${h(PL.gkInitials(p && p.name))}</span>`);
/** owner = {name, jobTitle, photoUrl, unassigned, source}: avatar, name, job title (original `person()`); amber "Unassigned" only when truly nobody. */
PL.gkPerson = (p) => (!p || p.unassigned || !p.name
  ? `<div class="person gk-person"><span class="gk-av gk-av-empty" aria-hidden="true">?</span><div><strong><span class="badge at-risk">Unassigned</span></strong></div></div>`
  : `<div class="person gk-person"${p.source === 'department_head' ? ' title="Department head"' : ''}>${PL.gkAvatar(p)}<div><strong>${h(p.name)}</strong>${p.jobTitle ? `<span>${h(p.jobTitle)}</span>` : ''}</div></div>`);
PL.gkBadge = (label, tone = '') => `<span class="badge ${h(tone)}">${h(label)}</span>`;
PL.GK_STATUS = { on_track: ['On track', 'on-track'], attention: ['Needs attention', 'at-risk'], watch: ['Watch', 'at-risk'], at_risk: ['At risk', 'off-track'], off_track: ['Off track', 'off-track'], completed: ['Completed', 'draft'], cancelled: ['Cancelled', ''], inactive: ['Inactive', ''] };
PL.gkStatusBadge = (key, label) => { const s = PL.GK_STATUS[key] || [label || PL.label(key), '']; return PL.gkBadge(label || s[0], s[1]); };
PL.gkConfBadge = (c) => { const k = String(c || '').toLowerCase(); return k === 'high' ? PL.gkBadge('High', 'on-track') : k === 'medium' ? PL.gkBadge('Medium', 'at-risk') : k === 'low' ? PL.gkBadge('Low', 'off-track') : '<span class="muted">—</span>'; };
/** 5px bar (original): emerald from 70, amber from 60, else red; a status key overrides. */
PL.gkBar = (pct, key) => { const v = Math.max(0, Math.min(100, Number(pct) || 0)); const tone = key === 'on_track' ? 'emerald' : key === 'attention' || key === 'watch' ? 'amber' : key === 'at_risk' || key === 'off_track' ? 'red' : v >= 70 ? 'emerald' : v >= 60 ? 'amber' : 'red'; return `<div class="progress ${tone}"><i style="width:${v}%"></i></div>`; };
/** Same-size placeholder lines: a skeleton keeps the height of the content it stands in for. */
PL.gkSkel = (w = 60, hh = 10, cls = '') => `<span class="gk-skel ${cls}" style="width:${w}%;height:${hh}px"></span>`;

/* ------------------------------------------------------------------------------------------------ DOM morph (no remount, focus and scroll survive) */
PL.gkMorph = (root, html) => {
  const tpl = document.createElement('template'); tpl.innerHTML = html;
  const syncAttrs = (a, b) => {
    for (const at of [...a.attributes]) if (!b.hasAttribute(at.name)) a.removeAttribute(at.name);
    for (const at of [...b.attributes]) if (a.getAttribute(at.name) !== at.value) a.setAttribute(at.name, at.value);
  };
  const sync = (a, b) => {
    if (a.nodeType !== b.nodeType || a.nodeName !== b.nodeName) { a.replaceWith(b.cloneNode(true)); return; }
    if (a.nodeType === 3 || a.nodeType === 8) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; return; }
    if (a.nodeType !== 1) return;
    if (a.isEqualNode(b)) { fixControl(a, b); return; }
    const idBefore = a.id; syncAttrs(a, b); const swapped = a.id !== idBefore; /* the same element now stands for another field (a wizard step): it must not keep the old field's text, even when it has focus */
    if (a.nodeName === 'TEXTAREA') { if ((swapped || document.activeElement !== a) && a.value !== b.value) a.value = b.value; return; }
    if (a.nodeName === 'SELECT' || a.nodeName === 'INPUT') { children(a, b); fixControl(a, b, swapped); return; }
    children(a, b);
  };
  const fixControl = (a, b, force) => {
    if (document.activeElement === a && !force) return;
    if (a.nodeName === 'INPUT') { if (a.type === 'checkbox' || a.type === 'radio') { if (a.checked !== b.hasAttribute('checked')) a.checked = b.hasAttribute('checked'); } else if (a.value !== (b.getAttribute('value') || '')) a.value = b.getAttribute('value') || ''; }
    else if (a.nodeName === 'SELECT') { if (b.multiple) return; const found = [...b.options].findIndex((o) => o.hasAttribute('selected')); const want = found >= 0 ? found : 0; /* no option marked: a select shows its first ("All ...") */ if (a.options.length && a.selectedIndex !== want) a.selectedIndex = want; }
  };
  const children = (a, b) => {
    const an = [...a.childNodes]; const bn = [...b.childNodes];
    const n = Math.max(an.length, bn.length);
    for (let i = 0; i < n; i++) {
      if (!bn[i]) { an[i].remove(); continue; }
      if (!an[i]) { a.appendChild(bn[i].cloneNode(true)); continue; }
      sync(an[i], bn[i]);
    }
  };
  children(root, tpl.content);
};

/* ------------------------------------------------------------------------------------------------ routes and URL state */
PL.gkRoute = () => {
  const p = location.pathname.replace(/\/+$/, '');
  let m = p.match(/^\/performance\/objectives\/kpis\/new$/); if (m) return { view: 'wizard', mode: 'new', id: '' };
  m = p.match(/^\/performance\/objectives\/kpis\/([^/]+)\/edit$/); if (m) return { view: 'wizard', mode: 'edit', id: decodeURIComponent(m[1]) };
  m = p.match(/^\/performance\/objectives\/([^/]+)$/); if (m && m[1] !== 'kpis') return { view: 'detail', id: decodeURIComponent(m[1]) };
  return { view: 'list' };
};
PL.GK_TABS = [['okrs', 'okr', 'Objectives & Key Results'], ['analytics', 'analytics', 'KPI Analytics'], ['management', 'management', 'KPI Management']];
PL.gkUrl = {
  get() { const o = {}; new URLSearchParams(location.search).forEach((v, k) => { o[k] = v; }); return o; },
  param(k, d = '') { const v = new URLSearchParams(location.search).get(k); return v == null ? d : v; },
  build(patch, keep) {
    const p = keep === false ? new URLSearchParams() : new URLSearchParams(location.search);
    Object.entries(patch || {}).forEach(([k, v]) => { if (v == null || v === '' || v === false) p.delete(k); else p.set(k, String(v)); });
    const qs = p.toString(); return location.pathname + (qs ? '?' + qs : '') + location.hash;
  },
  /** Writes the address bar (replaceState by default; {push:true} adds a history entry). Never redraws. */
  set(patch, o = {}) {
    const url = PL.gkUrl.build(patch, o.keep);
    if (url === location.pathname + location.search + location.hash) return;
    PL.gk.ownUrl = url; // the popstate listener ignores what this code wrote itself
    PL.gkAllowReplace = true;
    try { if (o.push) history.pushState(history.state, '', url); else history.replaceState(history.state, '', url); } finally { PL.gkAllowReplace = false; }
  },
};
/* The detail and wizard routes own the address bar: nothing may rewrite it to the list (the framework's canonical-URL sync does after an HMR/server patch). */
if (!window.__GK_URL_GUARD__) {
  window.__GK_URL_GUARD__ = true; const rs = window.history.replaceState;
  window.history.replaceState = function (st, t, url) {
    try { if (url != null && !PL.gkAllowReplace && PL.gkRoute().view !== 'list' && new URL(String(url), location.href).pathname.replace(/\/+$/, '') === '/performance/objectives') return; } catch (_) { /* fall through to a normal replace */ }
    /* Next's history updater re-writes its own (stale) canonical address, same path but the query of the last page it routed to: on the list that undoes a tab or filter change made a moment ago (a late response, a repaint). Keep the address bar. */
    try { if (url != null && !PL.gkAllowReplace && st && st.__NA && /^\/performance\/objectives\/?$/.test(location.pathname)) { const tu = new URL(String(url), location.href); if (tu.pathname.replace(/\/+$/, '') === location.pathname.replace(/\/+$/, '') && tu.search !== location.search) return rs.call(this, st, t, location.pathname + location.search + location.hash); } } catch (_) { /* fall through to a normal replace */ }
    return rs.apply(this, arguments);
  };
}
PL.gkTab = () => {
  const key = PL.gkUrl.param('tab', 'okr'); const hit = PL.GK_TABS.find((t) => t[1] === key) || PL.GK_TABS[0];
  const allowed = !PL.tabAllowed || PL.tabAllowed('objectives', hit[0]);
  const id = allowed ? hit[0] : 'okrs';
  if (!allowed && !PL.gkTab.noted) { PL.gkTab.noted = true; setTimeout(() => { try { PL.gkUrl.set({ tab: '' }, { keep: false, push: false }); if (typeof toast === 'function') toast('Not available for your role', 'KPI management and analytics are not part of your access, so you are on your objectives.'); } finally { PL.gkTab.noted = false; } }, 0); }
  PL.tabState.objectives = id;
  return id;
};
PL.gkTabKey = (id) => (PL.GK_TABS.find((t) => t[0] === id) || PL.GK_TABS[0])[1];
PL.gkSetTab = (id) => {
  const key = PL.gkTabKey(id);
  PL.gkUrl.set({ tab: key === 'okr' ? '' : key }, { keep: false, push: true });
  PL.tabState.objectives = id;
  PL.gkRepaint();
};
PL.actions['gk-tab'] = (el) => { if (el.dataset.tab !== PL.gkTab()) PL.gkSetTab(el.dataset.tab); };

/* ------------------------------------------------------------------------------------------------ navigation between list, detail and wizard */
PL.gkPush = (url, o = {}) => {
  const w = document.querySelector('#workspace');
  const here = location.pathname + location.search;
  if (w) PL.gk.scroll[here] = w.scrollTop;
  if (PL.gkRoute().view === 'list') PL.gk.listSearch = location.search;
  PL.gk.ownUrl = url;
  history.pushState({ ...(history.state || {}), objectiveReturnPath: o.returnPath || here }, '', url);
  PL.gkRepaint(); if (w) w.scrollTop = 0;
};
PL.gkOpenObjective = (id, o = {}) => { if (!id) return; PL.gkPush('/performance/objectives/' + encodeURIComponent(id) + (o.kr ? '?kr=' + encodeURIComponent(o.kr) : '')); };
PL.gkOpenWizard = (mode, id) => PL.gkPush(mode === 'edit' && id ? `/performance/objectives/kpis/${encodeURIComponent(id)}/edit` : '/performance/objectives/kpis/new');
/** Back to the list with the filters it had (history.back when this page was opened from it, else the remembered list address). */
PL.gkBack = (tab) => {
  const rp = history.state && history.state.objectiveReturnPath;
  if (rp && /^\/performance\/objectives(\?|$)/.test(rp) && history.length > 1) { history.back(); return; }
  const search = PL.gk.listSearch || (tab ? `?tab=${tab}` : '');
  PL.gkPush('/performance/objectives' + search);
};
window.addEventListener('popstate', () => {
  setTimeout(() => {
    try {
      if (typeof state !== 'object' || state.page !== 'objectives') return;
      PL.gkRepaint();
      const w = document.querySelector('#workspace'); const y = PL.gk.scroll[location.pathname + location.search]; if (w && y != null) setTimeout(() => { w.scrollTop = y; }, 60);
    } catch (_) { /* n/a */ }
  }, 0);
});

/* ------------------------------------------------------------------------------------------------ periods (quarters + full year, calendar year = FY) */
PL.gkNow = () => { const d = new Date(); return { y: d.getFullYear(), m: d.getMonth() + 1 }; };
PL.gkCurrentPeriod = () => { const t = PL.gkNow(); return `${t.y}-Q${Math.ceil(t.m / 3)}`; };
PL.gkPeriodParse = (key) => {
  const s = String(key || '').toUpperCase(); let m;
  if ((m = s.match(/^(\d{4})-Q([1-4])$/))) return { y: +m[1], kind: 'Q', n: +m[2] };
  if ((m = s.match(/^(\d{4})-(FY|H1|H2)$/))) return { y: +m[1], kind: m[2] === 'FY' ? 'FY' : 'H', n: m[2] === 'H2' ? 2 : 1 };
  if ((m = s.match(/^(\d{4})-M?(0?[1-9]|1[0-2])$/))) return { y: +m[1], kind: 'M', n: +m[2] };
  return null;
};
PL.gkPeriodRange = (key) => {
  const p = PL.gkPeriodParse(key); if (!p) return null;
  const pad = (n) => String(n).padStart(2, '0'); const last = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
  let a; let b;
  if (p.kind === 'Q') { a = (p.n - 1) * 3 + 1; b = a + 2; } else if (p.kind === 'H') { a = p.n === 1 ? 1 : 7; b = a + 5; } else if (p.kind === 'M') { a = b = p.n; } else { a = 1; b = 12; }
  return { start: `${p.y}-${pad(a)}-01`, end: `${p.y}-${pad(b)}-${pad(last(p.y, b))}` };
};
PL.gkPeriodLabel = (key) => { const p = PL.gkPeriodParse(key); if (!p) return String(key || ''); return p.kind === 'Q' ? `Q${p.n} ${p.y}` : p.kind === 'FY' ? `FY ${p.y}` : p.kind === 'H' ? `H${p.n} ${p.y}` : new Date(Date.UTC(p.y, p.n - 1, 1)).toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' }); };
/** The API's period list when it has answered (GET /performance/objectives/options), else the years around today (quarters and full year). */
PL.gkPeriods = () => {
  const e = PL.gk.cache['options'];
  if (e && e.state === 'ok' && e.data && Array.isArray(e.data.periods) && e.data.periods.length) return e.data.periods.map((p) => ({ key: p.key, label: p.label || PL.gkPeriodLabel(p.key), isCurrent: !!p.isCurrent }));
  const t = PL.gkNow(); const out = [];
  for (let y = t.y + 1; y >= t.y - 2; y--) { out.push({ key: `${y}-FY`, label: `FY ${y}` }); for (let q = 4; q >= 1; q--) out.push({ key: `${y}-Q${q}`, label: `Q${q} ${y}` }); }
  return out;
};
/** A native select that looks like the original's period badge; value is a key like 2026-Q4 or 2026-FY. */
PL.gkPeriodSelect = (value, o = {}) => {
  const list = PL.gkPeriods(); const cur = PL.gkCurrentPeriod();
  const has = list.some((p) => p.key === value);
  const opt = (p) => `<option value="${h(p.key)}"${p.key === value ? ' selected' : ''}>${h(p.label)}${p.key === cur ? ' (current)' : ''}</option>`;
  const fy = list.filter((p) => /FY$/i.test(p.key)); const qs = list.filter((p) => !/FY$/i.test(p.key));
  return `<select class="gk-period" data-gk-period="${h(o.id || 'okr')}" aria-label="${h(o.label || 'Period')}">${has ? '' : `<option value="${h(value)}" selected>${h(PL.gkPeriodLabel(value))}</option>`}<optgroup label="Quarters">${qs.map(opt).join('')}</optgroup><optgroup label="Full year">${fy.map(opt).join('')}</optgroup></select>`;
};

/* ------------------------------------------------------------------------------------------------ data with states (repaint, never a full redraw) */
PL.gkFetch = (key, path, o = {}) => {
  const c = PL.gk.cache; let e = c[key];
  if (e && !o.force && !e.stale) return e; // an error stays an error until someone retries (PL.gkDrop / force): a repaint must never re-request
  if (!e) e = c[key] = { state: 'loading', data: null, error: null, seq: 0 };
  e.state = 'loading'; e.error = null; e.stale = false; const seq = ++e.seq;
  e.pending = Promise.resolve().then(() => PL.get(path)).then((d) => { if (seq !== e.seq) return; e.data = o.map ? o.map(d) : d; e.state = 'ok'; }).catch((err) => { if (seq !== e.seq) return; e.error = PL.msg(err); e.state = 'error'; }).finally(() => { if (seq === e.seq) PL.gkRepaint(); });
  return e;
};
/** After a write: every entry (or those under a prefix) is re-read the next time a view asks for it; what is on screen stays until the new data lands (no skeleton flash). */
PL.gkDrop = (prefix) => { Object.keys(PL.gk.cache).forEach((k) => { if (!prefix || k.startsWith(prefix)) PL.gk.cache[k].stale = true; }); };
PL.gkRefresh = (prefix) => { PL.gkDrop(prefix); try { PL.invalidate('objectives'); } catch (_) { /* n/a */ } PL.gkRepaint(); };
/** True when this role may use a write action (the same rule that removes the control from the DOM): render only what will survive. */
PL.gkMay = (act, data = {}) => !(PL.writeBlocked && PL.writeBlocked({ dataset: Object.assign({ pl: act }, data) }));
PL.gkOptions = () => PL.gkFetch('options', '/performance/objectives/options');

/* ------------------------------------------------------------------------------------------------ the one export control */
PL.GK_ICONS = {
  pdf: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M9 14h7M9 17h5"/></svg>',
  excel: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3h14v18H5z"/><path d="M9 8v10m5-10v10M5 12h14M5 16h14"/></svg>',
  csv: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v11m0 0 4-4m-4 4-4-4M5 19h14"/></svg>',
};
PL.gkExportGroup = () => `<div class="perf-page-export-group gk-export" data-performance-page-exports="true" role="group" aria-label="Export this page">${[['pdf', 'PDF'], ['excel', 'Excel'], ['csv', 'CSV']].map(([k, l]) => `<button type="button" data-performance-export="${k}" title="Export as ${l}" aria-label="Export as ${l}">${PL.GK_ICONS[k]}<span>${l}</span></button>`).join('')}</div>`;
/* PL.gkExport(kind) runs the active view's provider (a function so callers may use either form); PL.gkExport.register(view, fn) adds one. */
PL.gkExport = Object.assign((kind) => PL.gkExport.run(kind), { providers: (PL.gkExport && PL.gkExport.providers) || {}, busy: false });
PL.gkExport.register = (view, fn) => { PL.gkExport.providers[view] = fn; };
PL.gkExportProvider = PL.gkRegisterExport = (view, fn) => PL.gkExport.register(view, fn);
PL.gkExport.view = () => { const r = PL.gkRoute(); return r.view === 'detail' ? 'detail' : r.view === 'wizard' ? 'wizard' : ({ okrs: 'okr', analytics: 'analytics', management: 'management' })[PL.gkTab()]; };
PL.GK_FILE = { okr: 'objectives-key-results', analytics: 'kpi-analytics', management: 'kpi-management', detail: 'objective-detail' };
PL.gkExport.file = (view, period, extra) => ['performance', PL.GK_FILE[view] || view, extra, period && PL.gkSlug(PL.gkPeriodLabel(period))].filter(Boolean).join('-');
/* hands a table spec to the host (components/performance-v22-mock/performance-v22-app.tsx: branded letterhead from lib/branding.ts, one file, one toast) */
PL.gkEmit = (kind, spec) => window.dispatchEvent(new CustomEvent('matanho:performance-page-export', { detail: Object.assign({ kind: kind === 'xlsx' ? 'excel' : kind }, spec) }));
PL.gkExport.run = async (kind) => {
  kind = String(kind || 'csv').toLowerCase(); if (kind === 'xlsx') kind = 'excel'; if (!['pdf', 'excel', 'csv'].includes(kind)) return;
  const x = PL.gkExport; if (x.busy) return;
  const view = x.view(); const fn = x.providers[view];
  if (!fn) { toast('Nothing to export', 'This view has not loaded yet.'); return; }
  x.busy = true; document.querySelectorAll('#gk-root .perf-page-export-group').forEach((g) => g.classList.add('gk-busy'));
  try {
    const spec = await fn(kind);
    if (!spec || !Array.isArray(spec.rows) || !spec.columns) { toast('Nothing to export', (spec && spec.empty) || 'No records match what is on screen.'); return; }
    if (!spec.rows.length && !(spec.extra && spec.extra.length)) { toast('Nothing to export', spec.empty || 'No records match what is on screen.'); return; }
    const b = PL.brand ? PL.brand() : { org: '' }; const me = PL.me();
    const period = spec.period || PL.gkUrl.param('period', view === 'okr' ? PL.gkCurrentPeriod() : '');
    const meta = (spec.meta || []).slice();
    if (period && !meta.some((m) => /^period$/i.test(m[0]))) meta.unshift(['Period', PL.gkPeriodLabel(period)]);
    meta.push(['Organisation', b.org || b.name || ''], ['Exported by', me.name || ''], ['Exported on', new Date().toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })]);
    PL.gkEmit(kind, Object.assign({}, spec, { meta: meta.filter((m) => m[1] !== '' && m[1] != null), filename: PL.gkExport.file(view, period, spec.fileSlug || (view === 'detail' ? PL.gkSlug(spec.title).slice(0, 40) : '')) }));
  } catch (e) { toast('Export failed, try again', PL.msg(e)); } finally { x.busy = false; document.querySelectorAll('#gk-root .perf-page-export-group').forEach((g) => g.classList.remove('gk-busy')); }
};
/* The runtime's own group would export what the DOM shows (one page of rows): on these routes a capture listener hands the click to the active view's provider instead. */
if (!window.__GK_EXPORT_HOOK__) {
  window.__GK_EXPORT_HOOK__ = true;
  window.addEventListener('click', (ev) => {
    const btn = ev.target && ev.target.closest ? ev.target.closest('[data-performance-export]') : null; if (!btn) return;
    if (!/^\/performance\/objectives(\/|$)/.test(location.pathname) || !btn.closest('#gk-root')) return;
    ev.preventDefault(); ev.stopImmediatePropagation();
    PL.gkExport.run(btn.dataset.performanceExport);
  }, true);
}

/* ------------------------------------------------------------------------------------------------ the page */
PL.gkHead = () => `<div class="page-head gk-head"><div><div class="eyebrow">Performance Management</div><h1>Objectives & Key Results</h1><p>Align goals, track key results, analyze KPI performance and govern the KPI registry.</p></div><div class="actions">${PL.gkExportGroup()}</div></div>`;
PL.gkTabsHtml = (cur) => `<div class="tabs gk-tabs" role="tablist">${PL.GK_TABS.filter((t) => !PL.tabAllowed || PL.tabAllowed('objectives', t[0])).map((t) => `<button class="tab${cur === t[0] ? ' active' : ''}" role="tab" type="button" aria-selected="${cur === t[0]}" data-pl="gk-tab" data-tab="${h(t[0])}">${h(t[2])}</button>`).join('')}</div>`;
PL.gkLegacyBody = (tab) => {
  try { if (tab === 'analytics' && typeof PL.kaBody === 'function') return PL.kaBody(); if (tab === 'management' && typeof PL.kpBody === 'function') { PL.kpLoad(); return PL.kpBody(); } } catch (e) { return `<div class="notice pl-error"><div><strong>This tab could not be drawn</strong><p>${h(PL.msg(e))}</p></div></div>`; }
  return PL.empty('This tab is not available yet.');
};
PL.gkBody = (tab) => {
  const fn = { okrs: PL.gkOkr, analytics: PL.gkAnalytics, management: PL.gkManagement }[tab];
  try { return typeof fn === 'function' ? fn() : PL.gkLegacyBody(tab); } catch (e) { if (window.console) console.error('[gk]', tab, e); return `<div class="notice pl-error"><div><strong>This tab could not be drawn</strong><p>${h(PL.msg(e))}</p></div></div>`; }
};
PL.gkBuild = () => {
  const r = PL.gkRoute();
  /* a page without its own export group must not get the runtime's auto-added one (the next repaint would remove it again) */
  const marked = (html) => (/data-performance-page-exports/.test(html) ? html : html.replace(/<div class="page[^"]*">/, (m) => m + '<span data-performance-page-exports="none" hidden></span>'));
  if (r.view === 'detail') return marked(typeof PL.gkDetail === 'function' ? PL.gkDetail(r.id) : `<div class="page">${PL.gkSkel(30, 14)}</div>`);
  if (r.view === 'wizard') return marked(typeof PL.gkWizard === 'function' ? PL.gkWizard(r.mode, r.id) : `<div class="page">${PL.gkSkel(30, 14)}</div>`);
  const tab = PL.gkTab();
  return `<div class="page gk-page" data-gk-tab="${h(tab)}">${PL.gkHead()}<section class="card gk-card">${PL.gkTabsHtml(tab)}<div class="gk-body" id="gk-body">${PL.gkBody(tab)}</div></section></div>`;
};
PL.gkPaint = (w) => {
  const root = (w || document).querySelector('#gk-root'); if (!root) return;
  PL.gkMorph(root, PL.gk.html);
  const r = PL.gkRoute();
  try { if (r.view === 'detail' && typeof PL.gkDetailWire === 'function') PL.gkDetailWire(root, r.id); else if (r.view === 'wizard' && typeof PL.gkWizardWire === 'function') PL.gkWizardWire(root, r.mode, r.id); else if (r.view === 'list') { const wire = { okrs: PL.gkOkrWire, analytics: PL.gkAnalyticsWire, management: PL.gkManagementWire }[PL.gkTab()]; if (typeof wire === 'function') wire(root); } } catch (e) { if (window.console) console.error('[gk wire]', e); }
  PL.gk.paintHooks.forEach((fn) => { try { fn(root); } catch (e) { if (window.console) console.error('[gk paint]', e); } });
};
/** Rebuild and morph in place (a microtask, so a burst of settles paints once; unlike rAF it also runs in a background tab). */
PL.gkRepaint = () => {
  if (PL.gk.queued) return; PL.gk.queued = true;
  Promise.resolve().then(() => {
    PL.gk.queued = false;
    try {
      if (typeof state !== 'object' || state.page !== 'objectives') return;
      const w = document.querySelector('#workspace'); if (!w || !w.querySelector('#gk-root')) { PL.redraw(); return; }
      PL.gk.html = PL.gkBuild(); PL.gkPaint(w);
    } catch (e) { if (window.console) console.error('[gk repaint]', e); }
  });
};
PL.pages.objectives = () => { PL.gk.html = PL.gkBuild(); return '<div id="gk-root" class="gk-root"></div>'; };
PL.wire.objectives = (w) => PL.gkPaint(w);

/* the old KPI Analytics page is a tab of this one: any in-app link to it lands on the tab (KPI Management is its own page again, live/71) */
PL.pages.kpiAnalytics = () => { Promise.resolve().then(() => PL.go('kpiAnalytics')); return '<div class="page"></div>'; };
{
  const goBase = PL.go;
  PL.go = (page) => {
    const tab = { kpiAnalytics: 'analytics' }[page];
    if (!tab) return goBase(page);
    try { if (typeof closeOverlays === 'function') closeOverlays(); } catch (_) { /* n/a */ }
    state.page = 'objectives';
    if (typeof window.__PERFORMANCE_V22_NAV__ === 'function') { try { window.__PERFORMANCE_V22_NAV__('objectives'); } catch (_) { /* the host may already be there */ } }
    PL.gkUrl.set({ tab }, { keep: false });
    PL.tabState.objectives = tab; render();
  };
}
/* no separate KPI Analytics sidebar entry; KPI Management stays under Configuration */
try { navGroups.forEach((g) => { for (let i = g.items.length - 1; i >= 0; i--) if (g.items[i][0] === 'kpiAnalytics') g.items.splice(i, 1); }); } catch (_) { /* the pages still open from their address */ }

/* the shared period selector: a tab registers PL.gkOnPeriod[id] = (value) => ..., else the period goes to the address bar and the view repaints */
document.addEventListener('change', (ev) => {
  const t = ev.target; if (!t || !t.closest || !t.matches('select[data-gk-period]') || !t.closest('#gk-root')) return;
  const which = t.dataset.gkPeriod; const fn = PL.gkOnPeriod && PL.gkOnPeriod[which];
  if (typeof fn === 'function') fn(t.value);
  else { PL.gkUrl.set({ period: t.value === PL.gkCurrentPeriod() && which === 'okr' ? '' : t.value, page: '' }); PL.gkRepaint(); }
}, true);
PL.gkOnPeriod = PL.gkOnPeriod || {};

/* Dialogs on the Goals & KPIs routes keep keyboard focus inside: Tab and Shift+Tab wrap at the dialog's ends and a Tab that starts outside comes back in. */
if (!window.__GK_TRAP_HOOK__) {
  window.__GK_TRAP_HOOK__ = true;
  const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
  document.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Tab' || !/^\/performance\/objectives(\/|$)/.test(location.pathname)) return;
    const dlg = document.querySelector('#modalLayer .modal, #modalLayer [role=dialog]'); if (!dlg) return;
    const items = [...dlg.querySelectorAll(FOCUSABLE)].filter((n) => n.offsetParent !== null || n === document.activeElement); if (!items.length) { ev.preventDefault(); return; }
    const first = items[0]; const last = items[items.length - 1]; const a = document.activeElement;
    if (!dlg.contains(a)) { ev.preventDefault(); (ev.shiftKey ? last : first).focus(); }
    else if (!ev.shiftKey && a === last) { ev.preventDefault(); first.focus(); }
    else if (ev.shiftKey && a === first) { ev.preventDefault(); last.focus(); }
  }, true);
}
