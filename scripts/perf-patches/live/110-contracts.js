/* Performance Contracts: /performance/contracts registry (server-driven list, KPI filters, URL state) and the shared contract helpers.
 * Layers on top of this file: 115 workspace page (/performance/contracts/<id>), 116 create/edit form, 117 document and exports.
 * Hooks this file provides to them: PL.contractsOpen(id), PL.contractsOpenForm(mode, id, opts), PL.contractsReload(), PL.ctRouteId(), PL.ctDate(v), PL.ctPeriod(a, b).
 * Hooks it looks for: PL.ctWorkspacePage(id) -> html and optional PL.ctWorkspaceWire(root, id) (the routed page); PL.contractForm(mode, id, opts) (the 5-section editor). */
PL.CT_STATE = { draft: 'Draft', in_review: 'In Review', approved: 'Approved', closed: 'Closed' };
PL.CT_LIFE = { DRAFT: 'Draft', IN_REVIEW: 'In Review', ACTIVE: 'Approved', TRACKING: 'Approved', LOCKED: 'Approved', CLOSED: 'Closed' };
PL.ctLabel = (c) => (c.statusLabel || PL.CT_LIFE[c.lifecycleStatus] || PL.CT_STATE[c.state] || c.state || '');
PL.CT_TYPE = { EMPLOYEE: 'Individual', DEPARTMENT: 'Department', CEO: 'CEO', BOARD: 'Board' };
PL.ct = (id) => { const d = PL.cq && PL.cq.data; return d ? d.rows.find((c) => c.id === id) || null : null; };
PL.ctYear = (c) => String(new Date(c.periodStart).getUTCFullYear());
PL.ctTone = (s) => (s === 'approved' ? 'green' : s === 'in_review' ? 'amber' : s === 'draft' ? 'blue' : '');

/* Dates that mean a calendar day (contract bounds are stored as UTC instants) are shown in UTC, so a browser east of Greenwich still reads 31 Dec. */
PL.ctDate = (v) => { if (!v) return '—'; const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? v + 'T00:00:00Z' : v); return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }); };
PL.ctPeriod = (a, b) => {
  const x = new Date(/^\d{4}-\d{2}-\d{2}$/.test(String(a)) ? a + 'T00:00:00Z' : a); const y = new Date(/^\d{4}-\d{2}-\d{2}$/.test(String(b)) ? b + 'T00:00:00Z' : b);
  if (Number.isNaN(x.getTime()) || Number.isNaN(y.getTime())) return '—';
  const f = (d, yr) => d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', ...(yr ? { year: 'numeric' } : {}), timeZone: 'UTC' });
  return x.getUTCFullYear() === y.getUTCFullYear() ? `${f(x)} – ${f(y, true)}` : `${f(x, true)} – ${f(y, true)}`;
};

/* ------------------------------------------------------------------------------------------------ registry state (URL is the source of truth) */
PL.CT_URL_KEYS = ['fy', 'q', 'status', 'type', 'department', 'sort', 'kpi'];
PL.CT_SORTS = [['newest', 'Newest'], ['code', 'Contract ID'], ['employee', 'Employee'], ['department', 'Department'], ['period', 'Review period'], ['weight', 'Weight total'], ['evidence', 'Evidence'], ['status', 'Status']];
PL.CT_STATUSES = [['draft', 'Draft'], ['in_review', 'In Review'], ['approved', 'Approved'], ['closed', 'Closed']];
PL.CT_PAGE = 25;
PL.cq = PL.cq || { q: '', fy: '', status: '', type: '', department: '', sort: '', kpi: '', page: 1, seen: null, data: null, error: null, loading: false, seq: 0, scroll: 0 };
PL.ctRouteId = () => { const m = location.pathname.match(/^\/performance\/contracts\/([^/]+)\/?$/); return m ? decodeURIComponent(m[1]) : ''; };
PL.ctParse = () => {
  const s = PL.cq; const p = new URLSearchParams(location.search);
  PL.CT_URL_KEYS.forEach((k) => { s[k] = p.get(k) || ''; });
  s.page = Math.max(1, parseInt(p.get('page'), 10) || 1);
  s.seen = location.search; s.forceQ = true;
};
PL.ctQuery = (forUrl, page, size) => {
  const s = PL.cq; const p = new URLSearchParams();
  PL.CT_URL_KEYS.forEach((k) => { if (s[k]) p.set(k, s[k]); });
  const pg = page || s.page; if (pg > 1) p.set('page', String(pg));
  if (!forUrl) { p.set('pageSize', String(size || PL.CT_PAGE)); if (!p.has('page')) p.set('page', '1'); }
  return p.toString();
};
/* The workspace owns the address bar while a contract is open (/performance/contracts/<id>): nothing the registry does may rewrite it, and neither may the
 * framework's own canonical-URL sync, which still holds the registry URL (it once flipped the bar to /performance/contracts?kpi=drafts under an open workspace).
 * Going back to the registry is always a pushState or history.back, never a replaceState, so replaceState onto the registry path is refused while a contract is open. */
PL.ctOnWorkspace = () => /^\/performance\/contracts\/[^/?#]+\/?$/.test(location.pathname);
if (!window.__PC_URL_GUARD__) {
  window.__PC_URL_GUARD__ = true; const rs = window.history.replaceState;
  window.history.replaceState = function (st, t, url) {
    try { if (url != null && PL.ctOnWorkspace() && /^\/performance\/contracts\/?$/.test(new URL(String(url), location.href).pathname)) { PL.ctUrlBlocked = (PL.ctUrlBlocked || 0) + 1; return; } } catch (_) { /* fall through to a normal replace */ }
    return rs.apply(this, arguments);
  };
}
PL.ctWriteUrl = () => {
  if (PL.ctRouteId() || PL.ctOnWorkspace()) return;
  const qs = PL.ctQuery(true); const search = qs ? '?' + qs : '';
  PL.cq.seen = search;
  if (location.search !== search) history.replaceState(history.state, '', location.pathname + search + location.hash);
};
PL.ctActive = () => { const s = PL.cq; return !!(s.q || s.status || s.type || s.department || s.kpi || (s.sort && s.sort !== 'newest')); };

/* ------------------------------------------------------------------------------------------------ data */
PL.ctFx = (v) => (v == null || v === '' ? null : Number(v));
PL.ctSt = (r) => String(r.status || r.state || '').toLowerCase();
/* The API's shape (statuses upper case, flat KPI numbers, avatarUrl / role / evidencePct) mapped to what the markup below reads. */
PL.ctNormRow = (r) => {
  const e = r.employee ? { ...r.employee, roleTitle: r.employee.roleTitle || r.employee.role || '', photoUrl: r.employee.photoUrl || r.employee.avatarUrl || null } : null;
  const sg = r.signatures ? { given: r.signatures.given != null ? r.signatures.given : r.signatures.signed, needed: r.signatures.needed != null ? r.signatures.needed : r.signatures.total } : null;
  return { ...r, employee: e, evidenceCoverage: r.evidenceCoverage != null ? r.evidenceCoverage : r.evidencePct, signatures: sg, state: PL.ctSt(r) };
};
PL.ctNorm = (d) => {
  if (!d || Array.isArray(d) || !Array.isArray(d.rows)) throw new Error('The registry answered in an unexpected shape.');
  const f = d.facets || {}; const k = d.kpis || {}; const cc = k.contractCoverage || (k.coverage && typeof k.coverage === 'object' ? k.coverage : null);
  const kpis = {
    coverage: cc ? { pct: cc.pct, covered: cc.covered, eligible: cc.eligible, filter: 'no_contract' } : null,
    approved: { count: typeof k.approved === 'object' ? k.approved.count : k.approved, pctOfActive: k.approvedPctOfOpen != null ? k.approvedPctOfOpen : (k.approved && k.approved.pctOfActive), filter: 'approved' },
    inReview: { count: typeof k.inReview === 'object' ? k.inReview.count : k.inReview, filter: 'in_review' },
    drafts: { count: typeof k.drafts === 'object' ? k.drafts.count : k.drafts, filter: 'drafts' },
    evidence: { pct: k.evidenceCoverage != null ? k.evidenceCoverage : (k.evidence && k.evidence.pct), contractsNeedingEvidence: k.evidenceNeedingCount != null ? k.evidenceNeedingCount : (k.evidence && k.evidence.contractsNeedingEvidence), filter: 'evidence_gap' },
    overdue: { count: typeof k.overdue === 'object' ? k.overdue.count : k.overdue, filter: 'overdue' },
  };
  return { ...d, fy: d.fy, facets: { fiscalYears: (d.availableFiscalYears || f.fiscalYears || []).map(Number), departments: (f.departments || []).map((x) => (typeof x === 'object' ? x.name : x)), types: Array.isArray(f.types) ? f.types.map((t) => ({ value: String(t.value || '').toUpperCase(), count: Number(t.count) || 0 })) : null }, kpis, rows: d.rows.map(PL.ctNormRow), total: Number(d.total != null ? d.total : d.rows.length), page: Number(d.page || 1), pageSize: Number(d.pageSize || PL.CT_PAGE) };
};
PL.ctFetch = () => {
  const s = PL.cq; const seq = ++s.seq; s.loading = true;
  const qs = PL.ctQuery(false);
  // the host installs its HTTP bridge a moment after the runtime mounts: wait for it rather than fail the first read
  const p = (async () => { for (let i = 0; i < 150 && !PL.http(); i++) await new Promise((r) => setTimeout(r, 100)); return PL.get('/performance/contracts/registry?' + qs); })().then((d) => {
    if (seq !== s.seq) return;
    const n = PL.ctNorm(d);
    // a page past the end (rows deleted, filter narrowed): land on the last page instead of an empty one
    if (!n.rows.length && n.total > 0 && s.page > 1) { s.page = Math.max(1, Math.ceil(n.total / n.pageSize)); PL.ctWriteUrl(); s.seq++; return PL.ctFetch(); }
    s.data = n; s.dataQs = qs; s.error = null;
  }).catch((e) => { if (seq !== s.seq) return; s.error = PL.msg(e); }).finally(() => { if (seq !== s.seq) return; s.loading = false; const w = document.querySelector('#workspace'); if (w && w.querySelector('[data-pc-root]')) PL.ctPaint(w); PL.redraw(); });
  s.pending = p; Promise.resolve().then(() => PL.redraw());
  return p;
};
/** Re-read the registry in place (rows and cards update, nothing remounts). Called after any contract write. */
PL.contractsReload = () => PL.ctFetch();
PL.ctApply = () => { PL.ctWriteUrl(); return PL.ctFetch(); };

/* While the role's access is being read (first load) or re-read (after any write), this page keeps drawing: the server refuses what the role cannot see
 * (the registry answers 403, which shows "no access"), so the generic "Loading…" gate would only replace a good page with a flash. */
{ const base = PL.pageGate; PL.pageGate = (page) => { if (page === 'contracts') { const e = PL.accessEntry(); if (e.state === 'loading') return ''; } return base ? base(page) : ''; }; }
/* the module's own post-write refresh and the server-push refresh also re-read this registry, quietly */
{
  const base = PL.refreshAll; PL.refreshAll = async (...a) => { const r = base(...a); try { if (typeof state === 'object' && state.page === 'contracts' && !PL.ctRouteId() && PL.cq.data) PL.ctFetch(); } catch (_) { /* cosmetic */ } return r; };
  const push = window.__PERF_RELOAD_LAYER__; window.__PERF_RELOAD_LAYER__ = async (...a) => { try { if (typeof state === 'object' && state.page === 'contracts' && !PL.ctRouteId() && PL.cq.data) PL.ctFetch(); } catch (_) { /* cosmetic */ } return push ? push(...a) : undefined; };
}

/* ------------------------------------------------------------------------------------------------ markup */
PL.ctInitials = (n) => String(n || '?').split(/\s+/).filter(Boolean).map((p) => p[0]).slice(0, 2).join('').toUpperCase() || '?';
PL.ctAvatar = (name, photo, extra) => {
  let hue = 0; for (const ch of String(name || '')) hue = (hue * 31 + ch.charCodeAt(0)) % 360;
  return `<span class="pc-av" data-i="${h(PL.ctInitials(name))}" style="--pc-h:${hue}" aria-hidden="true">${photo ? `<img src="${h(photo)}" alt="" loading="lazy" onerror="this.remove()">` : ''}</span>`;
};
PL.ctChip = (label, tone, title) => `<span class="v13-chip pc-chip ${h(tone || '')}"${title ? ` title="${h(title)}"` : ''}>${h(label)}</span>`;
PL.CT_KPIS = [
  ['coverage', 'Contract coverage', 'no_contract', 'up'], ['approved', 'Approved', 'approved', 'up'], ['inReview', 'In review', 'in_review', 'neutral'],
  ['drafts', 'Drafts', 'drafts', 'neutral'], ['evidence', 'Evidence coverage', 'evidence_gap', 'up'], ['overdue', 'Overdue', 'overdue', 'down'],
];
PL.ctKpiText = (key, k, d) => {
  const n = (v) => (v == null || !Number.isFinite(Number(v)) ? '—' : PL.num(v));
  switch (key) {
    case 'coverage': return k ? [k.pct == null ? '—' : PL.pct(k.pct), `${n(k.covered)} of ${n(k.eligible)} employees`] : ['—', ''];
    case 'approved': return k ? [n(k.count), k.pctOfActive == null ? 'Approved contracts' : `${PL.pct(k.pctOfActive)} of active contracts`] : ['—', ''];
    case 'inReview': return k ? [n(k.count), 'Manager / employee sign-off'] : ['—', ''];
    case 'drafts': return k ? [n(k.count), 'Need completion'] : ['—', ''];
    case 'evidence': return k ? [k.pct == null ? '—' : PL.pct(k.pct), k.contractsNeedingEvidence == null ? 'Objectives with a check-in' : `${n(k.contractsNeedingEvidence)} contract${Number(k.contractsNeedingEvidence) === 1 ? '' : 's'} need${Number(k.contractsNeedingEvidence) === 1 ? 's' : ''} evidence`] : ['—', ''];
    case 'overdue': return k ? [n(k.count), 'Missed check-in or period end'] : ['—', ''];
    default: return ['—', ''];
  }
};
PL.ctKpisHtml = () => {
  const s = PL.cq; const d = s.data; const loading = !d;
  const own = d && (!d.kpis.coverage || Number(d.kpis.coverage.eligible) <= 1); // a role that sees only its own contract has no coverage figure to speak of
  return PL.CT_KPIS.map(([key, label, filter, trend], i) => {
    const k = d ? d.kpis[key] : null; const f = (k && k.filter) || filter;
    if (loading && !s.error) return `<div class="kpi v11-kpi pc-kpi pc-skel-card" data-trend="${trend}" aria-hidden="true"><span class="v11-kpi-label">${h(label)}</span><div class="v11-kpi-main"><strong><span class="pc-skel" style="width:46px;height:20px"></span></strong><i></i></div><span class="v11-kpi-sub"><span class="pc-skel" style="width:46%;height:8px"></span></span></div>`;
    if (key === 'coverage' && own) { const r0 = d.rows.find((x) => x.rowKind !== 'missing'); return `<div class="kpi v11-kpi pc-kpi" data-trend="neutral"><span class="v11-kpi-label">Your contract</span><div class="v11-kpi-main"><strong>${h(r0 ? (r0.statusLabel || PL.CT_LIFE && PL.CT_LIFE[r0.status] || 'In place') : 'None yet')}</strong><i></i></div><span class="v11-kpi-sub">${h(r0 ? (r0.code || 'FY' + d.fy) : 'No FY' + d.fy + ' contract')}</span></div>`; }
    const [val, sub] = PL.ctKpiText(key, k, d); const on = s.kpi === f;
    return `<button type="button" class="kpi v11-kpi pc-kpi${on ? ' is-active' : ''}" data-pl="ct-kpi" data-kpi="${h(f)}" data-trend="${trend}" aria-pressed="${on}" title="${on ? 'Showing this list. Select again to clear.' : 'Show these in the registry'}"><span class="v11-kpi-label">${h(label)}</span><div class="v11-kpi-main"><strong>${h(val)}</strong><i></i></div><span class="v11-kpi-sub">${h(sub)}</span></button>`;
  }).join('');
};
PL.ctRowHtml = (r) => {
  const emp = r.employee || {}; const name = emp.name || r.subjectName || ''; const missing = r.rowKind === 'missing';
  const code = r.code || r.contractCode || ''; const mgr = (r.manager && r.manager.name) || r.managerName || r.reviewerName || '';
  const dept = r.department || r.departmentName || ''; const st = PL.ctSt(r);
  const person = name || r.title || '—'; const role = emp.roleTitle || r.roleTitle || (name ? '' : (PL.CT_TYPE[r.type || r.contractType] || '') + (r.type || r.contractType ? ' contract' : ''));
  const attrs = missing ? `data-pl="ct-create-for" data-user="${h(emp.id || '')}"` : `data-pl="ct-open" data-id="${h(r.id)}"`;
  let status;
  if (missing) status = PL.ctChip('No contract', 'grey');
  else {
    const sig = r.signatures && r.signatures.needed ? `${r.signatures.given} of ${r.signatures.needed} signatures` : '';
    status = `${PL.ctChip(r.statusLabel || PL.CT_STATE[st] || st, r.tone || PL.ctTone(st) || 'grey', [sig, r.phase ? PL.label(r.phase) : ''].filter(Boolean).join(' · ') || null)}${r.overdue ? ' ' + PL.ctChip('Overdue', 'red') : ''}`;
  }
  const weightOk = r.weightValid !== false && (r.weightTotal == null || Math.abs(Number(r.weightTotal) - 100) < 0.01);
  const period = r.periodStart && r.periodEnd ? PL.ctPeriod(r.periodStart, r.periodEnd) : (r.fy || (PL.cq.data && PL.cq.data.fy) ? `FY${r.fy || PL.cq.data.fy}` : (r.periodLabel || '—'));
  return `<tr class="pc-row" ${attrs} tabindex="0" role="link" aria-label="${h(missing ? `Create a contract for ${person}` : `Open contract ${code || r.title || ''}`)}">
    <td><strong title="${h(r.title || '')}">${h(missing ? '—' : code || '—')}</strong></td>
    <td><div class="v13-person pc-person">${PL.ctAvatar(person, emp.photoUrl)}<div><strong>${h(person)}</strong>${role ? `<span>${h(role)}</span>` : ''}</div></div></td>
    <td>${h(dept || '—')}</td><td>${h(mgr || '—')}</td><td class="pc-nowrap">${h(period)}</td>
    <td>${missing || r.weightTotal == null ? '—' : `<strong class="${weightOk ? '' : 'pc-bad'}"${weightOk ? '' : ' title="Objective weights must total 100%"'}>${h(PL.pct(r.weightTotal, Number.isInteger(Number(r.weightTotal)) ? 0 : 1))}</strong>`}</td>
    <td>${missing || r.evidenceCoverage == null ? '—' : h(PL.pct(r.evidenceCoverage, 0))}</td>
    <td class="pc-nowrap">${status}</td>
    <td class="pc-nowrap">${missing ? '—' : h(r.version || (r.versionNo ? 'v' + r.versionNo : '—'))}</td></tr>`;
};
PL.CT_COLS = 9;
PL.ctRowsHtml = () => {
  const s = PL.cq; const d = s.data;
  if (s.error && (!d || s.dataQs !== PL.ctQuery(false))) return `<tr class="pc-state-row"><td colspan="${PL.CT_COLS}">${PL.ctErrorHtml(s.error)}</td></tr>`;
  if (!d) return Array.from({ length: 10 }, () => `<tr class="pc-skelrow" aria-hidden="true">${[78, 120, 70, 90, 100, 36, 30, 56, 36].map((w, i) => `<td>${i === 1 ? `<div class="v13-person pc-person"><span class="pc-av"></span><div><span class="pc-skel" style="width:${w}px;height:9px"></span><span class="pc-skel" style="width:70px;height:7px;margin-top:5px"></span></div></div>` : `<span class="pc-skel" style="width:${w}px;height:9px"></span>`}</td>`).join('')}</tr>`).join('');
  if (!d.rows.length) {
    const fy = d.fy || s.fy;
    const msg = s.kpi === 'no_contract' ? 'Every eligible employee already has a contract for this year.' : PL.ctActive() ? 'No contracts match these filters.' : `No contracts${fy ? ` for FY${fy}` : ''} yet.`;
    const act = PL.ctActive() ? `<button type="button" class="btn small" data-pl="ct-clear">Clear filters</button>` : (d.access && d.access.canCreate === false ? '' : `<button type="button" class="btn small primary" data-pl="ct-new">Create contract</button>`);
    return `<tr class="pc-state-row"><td colspan="${PL.CT_COLS}"><div class="pc-state"><strong>${h(msg)}</strong>${act}</div></td></tr>`;
  }
  return d.rows.map(PL.ctRowHtml).join('');
};
PL.ctErrorHtml = (msg) => (/insufficient permissions|forbidden|not authorized|access denied/i.test(msg || '')
  ? `<div class="pc-state pc-noaccess" role="alert"><strong>You do not have access to this page</strong><span>Your role does not include it. Ask an administrator if you need it.</span></div>`
  : `<div class="pc-state pc-error" role="alert"><strong>Contracts could not be loaded</strong><span>${h(msg)}</span><button type="button" class="btn small primary" data-pl="ct-retry">Try again</button></div>`);
PL.ctPagerHtml = () => {
  const s = PL.cq; const d = s.data; if (!d || (s.error && s.dataQs !== PL.ctQuery(false))) return '<span class="muted">&nbsp;</span>'; /* after a failed read the old "Showing 1–6 of 6" no longer describes the list */
  const pages = Math.max(1, Math.ceil(d.total / d.pageSize)); const from = d.total ? (d.page - 1) * d.pageSize + 1 : 0; const to = Math.min(d.total, d.page * d.pageSize);
  return `<span class="pc-count">${d.total ? `Showing ${from}–${to} of ${PL.num(d.total)}` : '0 contracts'}${s.kpi === 'no_contract' ? ' without a contract' : ''}</span><div class="pc-pager-btns"><button type="button" class="btn small" data-pl="ct-page" data-to="prev"${d.page <= 1 ? ' disabled' : ''}>Previous</button><span class="pc-pageno">Page ${d.page} of ${pages}</span><button type="button" class="btn small" data-pl="ct-page" data-to="next"${d.page >= pages ? ' disabled' : ''}>Next</button></div>`;
};
PL.ctOpts = (list, cur, all) => `<option value="">${h(all)}</option>${list.map(([v, l]) => `<option value="${h(v)}">${h(l)}</option>`).join('')}`;
PL.ctFilterOptions = () => {
  const d = PL.cq.data; const f = d ? d.facets : { fiscalYears: [], departments: [], types: null, statuses: null };
  const s = PL.cq;
  const fys = f.fiscalYears.slice(); [d && d.fy, s.fy && Number(s.fy)].filter(Boolean).forEach((y) => { if (!fys.includes(Number(y))) fys.push(Number(y)); }); fys.sort((a, b) => b - a);
  const depts = f.departments.slice(); if (s.department && !depts.includes(s.department)) depts.push(s.department);
  return {
    fy: (fys.length ? fys : [new Date().getUTCFullYear()]).map((y) => `<option value="${y}">FY${y}</option>`).join(''),
    status: PL.ctOpts(PL.CT_STATUSES, s.status, 'Status: all'),
    /* only the types this role can see: a type with no visible contracts (CEO / Board for a department manager) is not offered */
    type: PL.ctOpts(Object.entries(PL.CT_TYPE).filter(([v]) => { const t = f.types && f.types.find((x) => x.value === v); return !f.types || (t && t.count > 0) || s.type === v; }), s.type, 'Type: all'),
    department: PL.ctOpts(depts.map((x) => [x, x]), s.department, 'Department: all'),
    sort: PL.CT_SORTS.map(([v, l]) => `<option value="${v}">Sort: ${h(l)}</option>`).join(''),
  };
};
PL.ctHeadBtns = () => {
  const d = PL.cq.data; const canCreate = !(d && d.access && d.access.canCreate === false);
  return `${PL.btn('Export register', 'ct-export', '', 'download', d && d.total ? '' : 'disabled')}${canCreate ? PL.btn('Create contract', 'ct-new', 'primary', 'plus') : ''}`;
};

/* The page shell never changes between redraws, so a redraw never replaces it: PL.ctPaint then updates only what differs (cards, rows, pager, controls). */
PL.CT_SHELL = `<div class="page v13-page pc-page" data-pc-root>
  <div class="page-head"><div><div class="eyebrow">People Performance</div><h1>Performance Contracts</h1><p>Govern performance expectations, weighted objectives, measures, evidence, review cadence and signatures in one controlled contract workspace.</p></div><div class="actions"><span class="pc-btns" data-pc-region="btns"></span></div></div>
  <div class="kpis pc-kpis" data-pc-region="kpis"></div>
  <section class="v13-card pc-card" data-pc-region="card">
    <div class="v13-card-head"><div><h3>Performance contract registry</h3><p>Open a contract to inspect objectives, evidence, check-ins, governance and signatures.</p></div>
      <div class="v13-toolbar"><input type="search" class="v13-input" data-pcf="q" placeholder="Search employee, department or contract ID" aria-label="Search contracts" autocomplete="off"><select class="v13-select" data-pcf="fy" aria-label="Financial year"></select></div></div>
    <div class="pc-filters" role="group" aria-label="Filters"><select class="v13-select pc-sel" data-pcf="status" aria-label="Status"></select><select class="v13-select pc-sel" data-pcf="type" aria-label="Type"></select><select class="v13-select pc-sel" data-pcf="department" aria-label="Department"></select><select class="v13-select pc-sel" data-pcf="sort" aria-label="Sort"></select><span class="pc-kpichip" data-pc-region="kpichip" hidden></span><button type="button" class="btn small pc-clear" data-pl="ct-clear" disabled>Clear filters</button></div>
    <div class="pc-banner" data-pc-region="banner" role="alert" hidden></div>
    <div class="v13-table-wrap"><table class="v13-table pc-table"><thead><tr><th>Contract</th><th>Employee</th><th>Department</th><th>Manager</th><th>Review period</th><th>Weight total</th><th>Evidence</th><th>Status</th><th>Version</th></tr></thead><tbody data-pc-region="rows"></tbody></table></div>
    <div class="pc-pager" data-pc-region="pager"></div>
  </section></div>`;
/* The cards are patched in place (class, aria-pressed, text), never recreated, so a click on a card keeps keyboard focus and nothing flashes. */
PL.ctPatchKpis = (el, html) => {
  if (!el || el.__pc === html) return; el.__pc = html;
  const t = document.createElement('div'); t.innerHTML = html; const next = [...t.children]; const cur = [...el.children];
  const same = next.length === cur.length && next.every((n, i) => n.tagName === cur[i].tagName && n.classList.contains('pc-skel-card') === cur[i].classList.contains('pc-skel-card'));
  if (!same) { el.innerHTML = html; return; }
  next.forEach((n, i) => { const c = cur[i]; ['class', 'aria-pressed', 'title', 'data-kpi', 'data-trend', 'aria-hidden'].forEach((a) => { const v = n.getAttribute(a); if (v == null) c.removeAttribute(a); else if (c.getAttribute(a) !== v) c.setAttribute(a, v); }); if (c.innerHTML !== n.innerHTML) c.innerHTML = n.innerHTML; });
};
PL.ctPaint = (w) => {
  const root = w.querySelector('[data-pc-root]'); if (!root) return;
  const s = PL.cq; const d = s.data;
  const region = (n) => root.querySelector(`[data-pc-region="${n}"]`);
  const set = (el, html) => { if (el && el.__pc !== html) { el.innerHTML = html; el.__pc = html; } };
  set(region('btns'), PL.ctHeadBtns());
  PL.ctPatchKpis(region('kpis'), PL.ctKpisHtml());
  set(region('rows'), PL.ctRowsHtml());
  set(region('pager'), PL.ctPagerHtml());
  const bn = region('banner'); if (bn) { const show = !!(s.error && d && s.dataQs === PL.ctQuery(false)); bn.hidden = !show; set(bn, show ? `<span>Could not refresh the registry: ${h(s.error)}</span><button type="button" class="btn small" data-pl="ct-retry">Try again</button>` : ''); }
  const opts = PL.ctFilterOptions();
  root.querySelectorAll('select[data-pcf]').forEach((sel) => { const k = sel.dataset.pcf; set(sel, opts[k]); const want = k === 'fy' ? (s.fy || (d && d.fy) || '') : k === 'sort' ? (s.sort || 'newest') : s[k]; if (sel.value !== String(want)) sel.value = String(want); });
  const q = root.querySelector('input[data-pcf="q"]'); if (q && q.value !== s.q && (document.activeElement !== q || s.forceQ)) { q.value = s.q; s.forceQ = false; }
  const clear = root.querySelector('.pc-clear'); if (clear) clear.disabled = !PL.ctActive();
  const chip = region('kpichip'); const kdef = s.kpi && PL.CT_KPIS.find((k) => ((d && d.kpis[k[0]] && d.kpis[k[0]].filter) || k[2]) === s.kpi);
  if (chip) { chip.hidden = !kdef; set(chip, kdef ? `Showing: ${h(kdef[1])} <button type="button" data-pl="ct-kpi" data-kpi="${h(s.kpi)}" aria-label="Remove this filter">×</button>` : ''); }
  const card = region('card'); if (card) card.setAttribute('aria-busy', s.loading ? 'true' : 'false');
  const exp = root.querySelector('[data-pl="ct-export"]'); if (exp) exp.disabled = !(d && d.total) || exp.classList.contains('pl-busy');
};

/* ------------------------------------------------------------------------------------------------ the page */
PL.pages.contracts = () => {
  const rid = PL.ctRouteId();
  if (rid && typeof PL.ctWorkspacePage === 'function') return PL.ctWorkspacePage(rid);
  if (location.search !== PL.cq.seen) { PL.ctParse(); PL.ctFetch(); }
  else if (!PL.cq.data && !PL.cq.loading && !PL.cq.error) PL.ctFetch();
  return PL.CT_SHELL;
};
PL.wire.contracts = (w) => {
  const rid = PL.ctRouteId();
  if (rid && typeof PL.ctWorkspacePage === 'function') { if (typeof PL.ctWorkspaceWire === 'function') PL.ctWorkspaceWire(w, rid); return; }
  PL.ctPaint(w);
  if (PL.cq.restore != null && PL.cq.data) { w.scrollTop = PL.cq.restore; PL.cq.restore = null; }
};

/* controls */
let ctTimer = null;
document.addEventListener('input', (ev) => {
  const t = ev.target; if (!t || !t.dataset || t.dataset.pcf !== 'q') return;
  const s = PL.cq; s.q = t.value.trim(); s.page = 1; clearTimeout(ctTimer); ctTimer = setTimeout(() => PL.ctApply(), 250);
}, true);
document.addEventListener('change', (ev) => {
  const t = ev.target; if (!t || !t.dataset || !t.dataset.pcf || t.dataset.pcf === 'q') return;
  const s = PL.cq; const k = t.dataset.pcf; s[k] = t.value; if (k === 'sort' && t.value === 'newest') s.sort = ''; s.page = 1;
  if (k === 'status' && t.value) s.kpi = ''; // a status and a card filter would contradict each other
  PL.ctApply();
}, true);
PL.actions['ct-kpi'] = (el) => { const s = PL.cq; const v = el.dataset.kpi; s.kpi = el.getAttribute('aria-pressed') === 'true' || el.closest('.pc-kpichip') ? '' : v; /* set from what is on screen, not toggled, so a repeated event cannot undo it */ if (s.kpi) s.status = ''; s.page = 1; PL.ctApply(); };
PL.actions['ct-clear'] = () => { const s = PL.cq; s.forceQ = true; s.q = ''; s.status = ''; s.type = ''; s.department = ''; s.sort = ''; s.kpi = ''; s.page = 1; PL.ctApply(); };
PL.actions['ct-page'] = (el) => { const s = PL.cq; const d = s.data; if (!d) return; const pages = Math.max(1, Math.ceil(d.total / d.pageSize)); s.page = Math.min(pages, Math.max(1, d.page + (el.dataset.to === 'next' ? 1 : -1))); PL.ctApply(); };
PL.actions['ct-retry'] = () => { PL.cq.error = null; PL.ctFetch(); };
document.addEventListener('keydown', (ev) => { const t = ev.target; if ((ev.key === 'Enter' || ev.key === ' ') && t && t.matches && t.matches('tr.pc-row')) { ev.preventDefault(); t.click(); } }, true);
// Back / Forward between registry views and the workspace: the address bar is the source of truth
window.addEventListener('popstate', () => { setTimeout(() => { try { if (typeof state === 'object' && state.page === 'contracts') PL.redraw(); } catch (_) { /* n/a */ } }, 0); });

/* Export register is the header group's CSV: one builder (live/117 PL.contractsExportRegister: every row of the current filter, all pages, one branded file, one toast). */
PL.actions['ct-export'] = async (el) => {
  if (el.disabled || el.classList.contains('pl-busy')) return;
  el.classList.add('pl-busy'); el.disabled = true;
  try { await PL.contractsExportRegister('csv'); } finally { el.classList.remove('pl-busy'); el.disabled = !(PL.cq.data && PL.cq.data.total); }
};

/* hooks for the workspace, form and document layers */
PL.contractsOpen = (id) => {
  if (!id) return;
  if (typeof PL.ctWorkspacePage !== 'function') return PL.ctDetail(id);
  if (PL.ctRouteId() === String(id)) return; // already there (a repeated event must not stack a second history entry)
  const w = document.querySelector('#workspace'); PL.cq.restore = w ? w.scrollTop : null;
  PL.ctWriteUrl(); const back = location.pathname + location.search;
  history.pushState({ ...(history.state || {}), contractReturnPath: back }, '', '/performance/contracts/' + encodeURIComponent(id));
  PL.redraw(); if (w) w.scrollTop = 0;
};
PL.ctLegacyNew = null;
PL.contractsOpenForm = (mode, id, opts) => {
  if (typeof PL.contractForm === 'function') return PL.contractForm(mode, id, opts);
  if (mode === 'create' && PL.ctLegacyNew) return PL.ctLegacyNew();
  toast('Not available', 'The contract editor is not loaded yet.');
};
PL.actions['ct-new'] = () => PL.contractsOpenForm('create');
PL.actions['ct-create-for'] = (el) => PL.contractsOpenForm('create', null, { subjectUserId: el.dataset.user || '', fy: PL.cq.data && PL.cq.data.fy });
PL.actions['ct-open'] = (el) => PL.contractsOpen(el.dataset.id);


/* Fallback creator while the 5-section editor (PL.contractForm) is not loaded. */
PL.ctLegacyNew = () => {
  const deps = ((PL.cq.data && PL.cq.data.facets.departments) || []).map((n) => ({ name: n }));
  PL.form({ title: 'New performance contract', sub: 'One contract per subject and year. It is signed by the people named on it.', wide: true, submitLabel: 'Create contract', doneTitle: 'Contract created',
    fields: [
      { k: 'type', label: 'Contract type', type: 'select', required: true, options: Object.entries(PL.CT_TYPE).map(([value, label]) => ({ value, label })) },
      { k: 'periodYear', label: 'Year', type: 'number', min: 2020, max: 2100, step: 1, required: true },
      { k: 'title', label: 'Title (optional)', maxlength: 255, span2: true },
      { k: 'subjectUserId', label: 'Employee / executive (individual and CEO)', type: 'user' },
      { k: 'departmentName', label: 'Department (department contracts)', type: 'select', options: deps.map((d) => d.name) },
      { k: 'reviewerUserId', label: 'Reviewer', type: 'user' }, { k: 'approverUserId', label: 'Approver', type: 'user' },
    ], initial: { periodYear: String(new Date().getFullYear()) },
    validate: (v) => (v.type === 'DEPARTMENT' && !v.departmentName ? 'Choose the department.' : v.type === 'EMPLOYEE' && !v.subjectUserId ? 'Choose the employee.' : v.reviewerUserId && v.reviewerUserId === v.approverUserId ? 'The reviewer and the approver must be different people.' : ''),
    onSubmit: async (v) => {
      const yr = Number(v.periodYear); const body = { title: v.title || undefined, periodYear: yr, periodLabel: String(yr), periodStart: `${yr}-01-01T00:00:00.000Z`, periodEnd: `${yr}-12-31T23:59:59.999Z`, reviewerUserId: v.reviewerUserId || undefined, approverUserId: v.approverUserId || undefined };
      const path = { EMPLOYEE: 'employee', DEPARTMENT: 'department', CEO: 'ceo', BOARD: 'board' }[v.type];
      if (v.type === 'DEPARTMENT') body.departmentName = v.departmentName; else if (v.subjectUserId) body.subjectUserId = v.subjectUserId;
      const r = await PL.http().post(`/performance/contracts/${path}`, body); PL.cq.fy = String(yr); PL.ctWriteUrl(); return `${(r && (r.contract && r.contract.title)) || 'The contract'} was created.`;
    } });
};

/* How a row is judged: the comparison (at least / at most / exactly / by a date) and the allowable variance. Targets that are dates carry their date in `activities`. */
PL.ctRule = (g) => {
  const act = g.activities && typeof g.activities === 'object' ? g.activities : {}; const isDate = act.targetType === 'date';
  const op = isDate ? 'by' : g.targetOperator === '<=' || (!g.targetOperator && g.isReverseKpi) ? 'at most' : g.targetOperator === '=' ? 'exactly' : 'at least';
  const v = g.allowableVariance == null ? null : Number(g.allowableVariance); const abs = g.allowableVarianceUnit === 'absolute';
  const va = v == null || !Number.isFinite(v) ? '' : `${g.allowableVarianceSide === 'above' ? '+' : g.allowableVarianceSide === 'below' ? '-' : '±'}${abs ? PL.num(v, 2) : PL.num(v <= 1 ? v * 100 : v, 2) + '%'}`;
  return `${h(op)}${isDate && act.targetDate ? ' ' + h(PL.fmtDate(act.targetDate)) : ''}${va ? `<div class="muted pl-sub">variance ${h(va)}</div>` : ''}`;
};
PL.ctHasBudget = (c) => c.contractType === 'EMPLOYEE' || c.contractType === 'DEPARTMENT';
PL.ctDocs = (c) => {
  const id = c.id; const closed = c.status === 'CLOSED'; const bud = (c.metadata && c.metadata.budget) || {}; const tpl = c.qualitativeTemplate || {};
  const money = (v) => (v == null || v === '' ? '—' : `${bud.currency ? h(bud.currency) + ' ' : ''}${PL.num(v, 2)}`);
  const summary = PL.ctHasBudget(c) ? `<div class="metric-pair">${`<div class="metric-box"><span>Budget allocation</span><strong style="font-size:14px">${money(c.allocatedBudget)}</strong></div>`}<div class="metric-box"><span>Actual spend</span><strong style="font-size:14px">${money(c.actualSpend)}</strong></div><div class="metric-box"><span>Budget allowable variance</span><strong style="font-size:14px">${money(bud.allowableVariance)}</strong></div></div>` : '';
  return `${summary}<div class="actions" style="margin:10px 0 14px;flex-wrap:wrap;gap:8px">${PL.btn('Export contract (Word)', 'ct-doc-docx', '', 'download', `data-id="${h(id)}"`)}${PL.btn('Export contract (PDF)', 'ct-doc-pdf', '', 'download', `data-id="${h(id)}"`)}${PL.ctHasBudget(c) && !closed ? PL.btn('Budget', 'ct-budget', '', 'edit', `data-id="${h(id)}"`) : ''}${PL.ctHasBudget(c) && !closed ? PL.btn('Overall comments', 'ct-summary', '', 'edit', `data-id="${h(id)}"`) : ''}</div>${PL.ctHasBudget(c) && (tpl.overallComments || tpl.careerPotential) ? `<div class="list" style="margin-bottom:12px">${tpl.overallComments ? `<div class="list-row"><div class="list-main"><strong>Overall comments</strong><span>${h(tpl.overallComments)}</span></div></div>` : ''}${tpl.careerPotential ? `<div class="list-row"><div class="list-main"><strong>Appraisee's potential regarding career progression</strong><span>${h(tpl.careerPotential)}</span></div></div>` : ''}</div>` : ''}`;
};
PL.actions['ct-rule'] = (el) => {
  const id = el.dataset.id; const c = (PL.cache['contract:' + id] || {}).data; if (!c) return; const g = c.goals.find((x) => x.id === el.dataset.goal); if (!g) return;
  PL.form({ title: 'How this objective is judged', sub: `${g.title} · target ${PL.num(g.targetValue, 2)} ${g.targetUnit || ''}`, wide: true, submitLabel: 'Save', doneTitle: 'Rule saved', after: () => { PL.invalidate('contract:' + id); PL.ctDetail(id); },
    fields: PL.RULE_FIELDS, initial: PL.ruleInitial(g),
    validate: (v) => PL.ruleTargetError({ ...v, targetValue: g.targetValue }),
    onSubmit: async (v) => { await PL.put(`/performance/goals/${g.id}`, PL.ruleBody(v)); PL.invalidate('objectives'); return 'The scorecard now rates this objective by this rule.'; } });
};
PL.actions['ct-budget'] = (el) => {
  const id = el.dataset.id; const c = PL.cache['contract:' + id].data; const bud = (c.metadata && c.metadata.budget) || {};
  const ini = { allocatedBudget: c.allocatedBudget == null ? '' : String(Number(c.allocatedBudget)), actualSpend: c.actualSpend == null ? '' : String(Number(c.actualSpend)), allowableVariance: bud.allowableVariance == null ? '' : String(bud.allowableVariance), allowableVarianceUnit: 'absolute', currency: bud.currency || '' };
  PL.form({ title: 'Budget performance', sub: c.title, wide: true, submitLabel: 'Save budget', doneTitle: 'Budget saved', after: PL.ctAfter(),
    fields: [{ k: 'allocatedBudget', label: 'Budget allocation', type: 'number', min: 0, step: 'any' }, { k: 'allowableVariance', label: 'Allowable variance (+/-)', type: 'number', min: 0, step: 'any' }, { k: 'allowableVarianceUnit', label: 'Variance given as', type: 'select', blank: false, options: [{ value: 'absolute', label: 'An amount' }, { value: 'percent', label: 'A percent of the allocation' }] }, { k: 'actualSpend', label: 'Actual utilisation', type: 'number', min: 0, step: 'any' }, { k: 'currency', label: 'Currency', maxlength: 8 }],
    initial: ini,
    onSubmit: async (v) => {
      const body = {}; const changed = (k) => String(v[k] == null ? '' : v[k]) !== String(ini[k]);
      if (changed('allocatedBudget')) body.allocatedBudget = v.allocatedBudget === '' ? null : Number(v.allocatedBudget);
      if (changed('actualSpend')) body.actualSpend = v.actualSpend === '' ? null : Number(v.actualSpend);
      if (changed('allowableVariance') || (changed('allowableVarianceUnit') && v.allowableVariance !== '')) { body.allowableVariance = v.allowableVariance === '' ? null : Number(v.allowableVariance); body.allowableVarianceUnit = v.allowableVarianceUnit; }
      if (changed('currency')) body.currency = v.currency;
      if (!Object.keys(body).length) throw new Error('Nothing has changed.');
      await PL.put(`/performance/contracts/${id}/budget`, body); PL.invalidate('contract:' + id); return 'The budget block is saved and feeds the scorecard.';
    } });
};
PL.actions['ct-summary'] = (el) => {
  const id = el.dataset.id; const c = PL.cache['contract:' + id].data; const tpl = c.qualitativeTemplate || {};
  PL.form({ title: 'Overall comments', sub: c.title, wide: true, submitLabel: 'Save', doneTitle: 'Comments saved', after: PL.ctAfter(),
    fields: [{ k: 'overallComments', label: 'Overall comments', type: 'textarea', rows: 6, span2: true, maxlength: 8000 }, { k: 'careerPotential', label: "Appraisee's potential regarding career progression", type: 'textarea', rows: 4, span2: true, maxlength: 2000 }],
    initial: { overallComments: tpl.overallComments || '', careerPotential: tpl.careerPotential || '' },
    onSubmit: async (v) => { await PL.put(`/performance/contracts/${id}/qualitative-summary`, { overallComments: v.overallComments, careerPotential: v.careerPotential }); PL.invalidate('contract:' + id); return 'Printed in Part V of the appraisal document.'; } });
};

PL.ctDetail = (id) => {
  const key = 'contract:' + id; const ev = PL.cache[key] || PL.res(key, () => PL.get(`/performance/contracts/${id}/detail`));
  PL.ctOpenId = id;
  if (ev.state === 'loading' && ev.pending) ev.pending.then(() => { if (PL.ctOpenId === id && document.querySelector('.modal') && !document.getElementById('plForm')) PL.ctDetail(id); });
  if (ev.state !== 'ok') { modal('Contract', '', PL.gate(ev, { key }) || '', '<button class="btn" data-action="close-overlays" type="button">Close</button>', 'xl'); return; }
  const c = ev.data; const me = PL.me(); const closed = c.status === 'CLOSED';
  const mySign = c.signers.filter((s) => s.userId === me.id && !s.signed);
  const foot = `<button class="btn" data-action="close-overlays" type="button">Close</button>${closed ? PL.btn('Reopen', 'ct-reopen', '', '', `data-id="${h(id)}"`) : `${c.lifecycleStatus === 'DRAFT' ? PL.btn('Publish', 'ct-publish', 'primary', '', `data-id="${h(id)}"`) : ''}${PL.btn('Amend', 'ct-amend', '', '', `data-id="${h(id)}"`)}${mySign.length ? PL.btn('Sign', 'ct-sign', 'primary', '', `data-id="${h(id)}"`) : ''}${PL.btn('Close contract', 'ct-close', 'danger', '', `data-id="${h(id)}"`)}`}`;
  const stat = (l, v) => `<div class="metric-box"><span>${h(l)}</span><strong style="font-size:14px">${v}</strong></div>`;
  const objHead = PL.ctObjHead(c, id);
  const goals = objHead + (c.goals.length ? `<div class="table-wrap"><table><thead><tr><th>Objective</th><th>Measure</th><th>Target</th><th>Progress</th><th>Weight</th><th>Rule</th><th>Last check-in</th><th>Owner tag</th><th></th></tr></thead><tbody>${c.goals.map((g) => `<tr><td>${g.scorecardSection ? h(g.scorecardSection) + ' · ' : ''}${h(g.title)}</td><td>${h(g.kpiName || '—')}</td><td>${PL.num(g.targetValue, 2)} ${h(g.targetUnit || '')}</td><td>${PL.pct(g.progressPercentage, 1)}</td><td>${g.scorecardWeight == null ? '—' : PL.num(g.scorecardWeight <= 1 ? g.scorecardWeight * 100 : g.scorecardWeight, 1) + '%'}</td><td>${PL.ctRule(g)}</td><td>${h(PL.fmtDate(g.lastCheckDate))}</td><td>${h(g.ownerTag || '—')}</td><td style="white-space:nowrap">${closed ? '' : `${c.lifecycleStatus === 'DRAFT' && !((c.contractType === 'CEO' || c.contractType === 'BOARD') && !g.scorecardSection) ? (c.contractType !== 'CEO' && c.contractType !== 'BOARD' ? PL.btn('Weight', 'ct-obj-weight', 'small', '', `data-id="${h(id)}" data-goal="${h(g.id)}"`) : PL.btn('Edit', 'ct-obj-edit', 'small', '', `data-id="${h(id)}" data-goal="${h(g.id)}"`) + PL.btn('Remove', 'ct-obj-del', 'small', '', `data-id="${h(id)}" data-goal="${h(g.id)}"`)) : ''}${PL.btn('Rule', 'ct-rule', 'small', '', `data-id="${h(id)}" data-goal="${h(g.id)}"`)}${PL.btn('Template fields', 'ct-tpl', 'small', '', `data-id="${h(id)}" data-goal="${h(g.id)}"`)}`}</td></tr>`).join('')}</tbody></table></div>` : PL.empty('No objectives are linked to this contract yet.'));
  const signers = c.signers.length ? `<div class="list">${c.signers.map((s) => `<div class="list-row"><div class="list-main"><strong>${h(PL.label(s.role))} · ${h(s.name || '—')}</strong><span>${s.signed ? `Signed ${h(PL.fmtDateTime(s.signed.signedAt))}` : 'Not signed on this version'}</span></div>${PL.badge(s.signed ? 'Signed' : 'Waiting', s.signed ? 'green' : 'amber')}</div>`).join('')}</div>` : PL.empty('No signatories are named on this contract. Add a reviewer or approver by amending it.');
  const hist = c.events.length ? `<div class="list">${c.events.map((x) => `<div class="list-row"><div class="list-main"><strong>${h(PL.label(x.event))}</strong><span>${h(PL.fmtDateTime(x.createdAt))} · ${h(x.actorName || '—')}${x.note ? ' · ' + h(x.note) : ''}</span></div></div>`).join('')}</div>` : PL.empty('No history yet.');
  modal(c.title, `${PL.CT_TYPE[c.contractType] || c.contractType} contract · v${c.versionNo}`, `<div class="metric-pair">${stat('Status', h(PL.CT_LIFE[c.lifecycleStatus] || PL.CT_STATE[c.state] || c.state))}${stat('Period', h(`${PL.fmtDate(c.periodStart)} – ${PL.fmtDate(c.periodEnd)}`))}${stat('Employee', h(c.subjectName || '—'))}${stat('Department', h(c.departmentName || '—'))}${stat('Reviewer', h(c.reviewerName || 'Not assigned'))}${stat('Approver', h(c.approverName || 'Not assigned'))}${stat('Weight total', Math.abs(Number(c.weightTotal) - 100) > 0.01 ? `${h(PL.pct(c.weightTotal, 2))} ${PL.badge('Must be 100% to publish', 'amber')}` : h(PL.pct(c.weightTotal, 2)))}${stat('Stretch scoring', c.stretchScoringEnabled ? 'On' : 'Off')}</div><div class="divider"></div>${PL.ctDocs(c)}<h4 style="margin:0 0 8px">Objectives</h4>${goals}${PL.ctVersions(c)}<div class="divider"></div><h4 style="margin:0 0 8px">Signatures</h4>${signers}<div class="divider"></div><h4 style="margin:0 0 8px">History</h4>${hist}`, foot, 'xl');
};
/** Published versions kept on the contract: each with its weights, when it took effect and who published it. */
PL.ctVersions = (c) => { const vs = (c.versions || []).slice().sort((a, b) => b.versionNo - a.versionNo); if (!vs.length) return ''; return `<div class="divider"></div><h4 style="margin:0 0 8px">Versions</h4><div class="list">${vs.map((v) => `<div class="list-row"><div class="list-main"><strong>v${h(v.versionNo)} · ${h(PL.pct(v.weightTotal, 2))}</strong><span>${v.effectiveFrom ? 'Effective ' + h(PL.fmtDateTime(v.effectiveFrom)) : 'Not published'}${v.publishedById ? ' · ' + h((c.signers.find((s) => s.userId === v.publishedById) || {}).name || 'published') : ''}${v.amendmentReason ? ' · ' + h(v.amendmentReason) : ''}</span><span>${(v.objectives || []).map((o) => `${h(o.title)} ${h(PL.num(o.scorecardWeight, 2))}%`).join(' · ')}</span></div>${PL.badge(v.versionNo === c.versionNo ? 'Current' : 'Superseded', v.versionNo === c.versionNo ? 'green' : '')}</div>`).join('')}</div>`; };
PL.actions['ct-publish'] = (el) => { const c = PL.cache['contract:' + el.dataset.id].data; PL.form({ title: 'Publish scorecard', sub: `${c.title} · v${c.versionNo} · weights ${PL.pct(c.weightTotal, 2)}`, fields: [], submitLabel: 'Publish', doneTitle: 'Published', after: PL.ctAfter(), onSubmit: async () => { const r = await PL.post(`/performance/contracts/${c.id}/request-signatures`, {}); return `Version ${(r && (r.contract || r).versionNo) || c.versionNo} is published and ACTIVE.`; } }); };
PL.ctAfter = () => () => { PL.invalidate('contract:' + PL.ctOpenId); if (PL.ctOpenId) PL.ctDetail(PL.ctOpenId); };
PL.actions['ct-sign'] = (el) => { const c = PL.cache['contract:' + el.dataset.id].data; PL.form({ title: 'Sign contract', sub: `${c.title} · v${c.versionNo}`, fields: [{ k: 'note', label: 'Note (optional)', type: 'textarea', span2: true, maxlength: 500 }], submitLabel: 'Sign', doneTitle: 'Contract signed', after: PL.ctAfter(), onSubmit: async (v) => { await PL.post(`/performance/contracts/${c.id}/sign`, { note: v.note || null }); return 'Your signature was recorded.'; } }); };
PL.actions['ct-amend'] = (el) => {
  const c = PL.cache['contract:' + el.dataset.id].data;
  PL.form({ title: 'Amend contract', sub: `${c.title} · saving creates v${c.versionNo + 1} and every signatory signs again`, wide: true, fields: [{ k: 'title', label: 'Title', maxlength: 255, span2: true }, { k: 'reviewerUserId', label: 'Reviewer', type: 'user' }, { k: 'approverUserId', label: 'Approver', type: 'user' }, { k: 'periodEnd', label: 'Period end', type: 'date' }, { k: 'stretchScoringEnabled', label: 'Stretch scoring', type: 'checkbox' }, { k: 'reason', label: 'Reason for the amendment', type: 'textarea', required: true, span2: true, maxlength: 500 }], initial: { title: c.title, reviewerUserId: c.reviewerUserId || '', approverUserId: c.approverUserId || '', periodEnd: PL.isoDay(c.periodEnd), stretchScoringEnabled: c.stretchScoringEnabled }, submitLabel: 'Save amendment', doneTitle: 'Contract amended', after: PL.ctAfter(),
    validate: (v) => (v.reviewerUserId && v.reviewerUserId === v.approverUserId ? 'The reviewer and the approver must be different people.' : ''),
    onSubmit: async (v) => { await PL.put(`/performance/contracts/${c.id}/amend`, { title: v.title, reviewerUserId: v.reviewerUserId || null, approverUserId: v.approverUserId || null, periodEnd: v.periodEnd || undefined, stretchScoringEnabled: !!v.stretchScoringEnabled, reason: v.reason }); return `The contract is now v${c.versionNo + 1}.`; } });
};
PL.ctMove = (label, path, noteLabel, danger) => (el) => { const c = PL.cache['contract:' + el.dataset.id].data; PL.form({ title: label, sub: c.title, danger, fields: [{ k: 'note', label: noteLabel, type: 'textarea', required: true, span2: true, maxlength: 500 }], submitLabel: label, doneTitle: `${label} done`, after: PL.ctAfter(), onSubmit: async (v) => { await PL.post(`/performance/contracts/${c.id}/${path}`, { note: v.note }); return `${c.title}: ${label.toLowerCase()}.`; } }); };
PL.actions['ct-close'] = PL.ctMove('Close contract', 'close', 'Why it is being closed', true);
PL.actions['ct-reopen'] = PL.ctMove('Reopen', 'reopen', 'Why it is being reopened');
