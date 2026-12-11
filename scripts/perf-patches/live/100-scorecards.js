/* Scorecards: /performance/scorecards (shell). The page is five tabs over one balanced-scorecard matrix read from the governance API
 * (930-sc-core.js state + loaders, 931-sc-matrix.js matrix / toolbar / edit mode, 932-sc-employee.js review-driven mode, 933-sc-perspective.js layer 2).
 * What stays here: the tab list, scope helpers, the shell page, the contract rating / acknowledge / linked-task actions and the branded document emitter
 * (Contracts uses PL.scEmit). Controls, Preview, Export, Submit / publish and the KPI page belong to 940-944. */
PL.SC_TABS = [['org', 'Organization BSC'], ['dept', 'Department Scorecards'], ['board', 'Board Scorecard'], ['ceo', 'CEO Scorecard'], ['emp', 'Employee Scorecards']];
/* A general employee (self scope, not an administrator) sees only their own scorecard: no tabs and no picker. The server enforces the same (personInScope). */
PL.scSelfOnly = () => { const a = PL.acc && PL.acc(); return !!a && a.scope === 'self' && !a.isAdmin && !a.systemAdmin && !!(PL.me() && PL.me().id); };
PL.scDefaultTab = () => (!PL.tabAllowed || PL.tabAllowed('scorecards', 'org') ? 'org' : 'dept');
PL.scTab = () => PL.scSel().tab;

/* The older per-record endpoints (contract table, rating overrides, acknowledgement, branded documents) are read on demand only. */
PL.scPath = () => {
  const sel = PL.scSel(); const t = sel.tab; let p = null;
  if (t === 'org') p = { base: '/performance/scorecards/org-bsc', gen: null };
  else if (t === 'dept') p = sel.dept ? { base: `/performance/scorecards/department/${encodeURIComponent(sel.dept)}`, gen: `/performance/scorecards/department/${encodeURIComponent(sel.dept)}/generate` } : null;
  else if (t === 'board') p = { base: '/performance/scorecards/board', gen: '/performance/scorecards/board/generate' };
  else if (t === 'ceo') p = { base: '/performance/scorecards/ceo', gen: '/performance/scorecards/ceo/generate' };
  else p = sel.person ? { base: `/performance/scorecards/employee/${sel.person}`, gen: `/performance/scorecards/employee/${sel.person}/generate` } : null;
  if (!p) return null;
  const k = PL.scMxKey && PL.scMxKey(sel); const e = k && PL.cache[k]; const per = e && e.state === 'ok' && e.data && e.data.period;
  p.per = per ? { periodStart: per.start, periodEnd: per.end, periodLabel: per.label } : null;
  p.qs = p.per ? '?' + new URLSearchParams(p.per).toString() : ''; p.key = 'scorecard:' + p.base + p.qs;
  return p;
};
PL.scLoad = () => { const p = PL.scPath(); if (!p) return null; return PL.res(p.key, async () => { const d = await PL.get(p.base + p.qs); if (p.gen && d && !d.savedRecord) { const per = await PL.get(p.base + '/persisted' + p.qs).catch(() => null); if (per && per.savedRecord) d.savedRecord = per.savedRecord; } return d; }); };
/* People who are not employees for this picker: the CEO, the Board chairperson and members, the subject of a CEO contract (the server decides). */
PL.scNonEmp = () => PL.res('scorecard:nonemp', async () => { const r = await PL.get('/performance/scorecards/non-employees'); return (r && r.userIds) || []; });
PL.scDepts = () => PL.res('scorecard:depts', async () => { const r = await PL.get('/departments'); return Array.isArray(r) ? r : []; });
PL.scNum = (v, d = 1) => (v == null || v === '' ? '—' : PL.num(v, d));
PL.scScale = (d) => (d && (d.ratingScale || (d.document && d.document.ratingScale) || (d.scores && d.scores.ratingScale))) || null;
PL.scAllRows = (d, tab) => {
  if (!d) return [];
  if (tab === 'board' || tab === 'ceo') return Object.entries(d.sections || {}).flatMap(([k, s]) => (s.indicators || []).map((i) => Object.assign({}, i, { _section: k, _name: i.indicatorName || i.goalName || '', _target: i.targetValue, _actual: i.computedActual, _unit: i.unit, _goalId: i.goalId || i.id })));
  const pm = d.document && d.document.performanceMatrix;
  return Array.isArray(pm) ? pm.map((r) => Object.assign({}, r, { _name: r.goal, _target: r.target, _actual: r.actualDirect != null ? r.actualDirect : r.actual, _unit: r.kpiOrMeasure, _goalId: r.goalId })) : [];
};

// ------------------------------------------------------------------------------------------------ the page
PL.scSysMeta = (sel, m) => {
  const cov = m && m.evidence && m.evidence.coverage != null ? `${PL.scN(m.evidence.coverage, 1)}% evidence coverage` : 'evidence coverage pending';
  const acc = PL.acc() || {}; const meta = (l, v, cls = '') => `<div class="meta-block${cls}"><span>${h(l)}</span><strong>${h(v == null || v === '' ? '—' : v)}</strong></div>`;
  return `<details class="sc-sysmeta"><summary><strong>System &amp; governance context</strong><span>Audit on · governed data · ${h(cov)}</span></summary><div class="enterprise-page-meta-v7">${meta('Object', 'Scorecards')}${meta('Record ID', m && m.record ? m.record.id : 'Not saved yet')}${meta('Entity', m && m.entity ? m.entity.name : '')}${meta('Access scope', PL.label(acc.scope || 'self'))}${meta('Data state', m && m.asOf ? `As of ${PL.scDT(m.asOf)}` : 'Loading')}${meta('Control status', m && m.controls ? `${m.controls.cycleLock === 'LOCKED' ? 'Cycle locked' : 'Cycle open'} / Audit enabled` : '', ' status grow')}</div></details>`;
};
PL.scTabsHtml = (sel) => {
  const list = PL.SC_TABS.filter((t) => !PL.tabAllowed || PL.tabAllowed('scorecards', t[0]));
  return `<div class="scorecard-tabs-v73" role="tablist">${list.map((t) => `<button type="button" class="${sel.tab === t[0] ? 'active' : ''}" role="tab" aria-selected="${sel.tab === t[0]}" data-pl="sc-tab" data-id="${h(t[0])}">${h(t[1])}</button>`).join('')}</div>`;
};
PL.scHead = (sel, m, rm) => {
  const can = m && m.permissions ? m.permissions : {}; const pub = m && m.publication ? m.publication.state : '';
  const frozen = ['SUBMITTED', 'PUBLISHED'].includes(pub); const loading = !m;
  const saveOff = loading || !can.canEdit || frozen; const saveTitle = loading ? '' : !can.canEdit ? 'Your role cannot save changes to this scorecard' : frozen ? 'This scorecard is submitted or published: start a correction to change it' : '';
  const subOff = loading || !can.canSubmit; const subTitle = loading ? '' : !can.canSubmit ? 'Your role cannot submit this scorecard' : '';
  const ack = sel.tab === 'emp' && PL.scSelfOnly() && pub === 'PUBLISHED' ? PL.btn('Acknowledge scorecard', 'sc-ack', '', 'check') : '';
  const attr = (off, t) => (off ? `disabled${t ? ` title="${h(t)}"` : ''}` : '');
  const desc = rm ? 'Balanced scorecards generated from governed performance-review outcomes, evidence and agreed next-period actions.' : 'Interactive balanced scorecard matrices with controlled editing, approvals, evidence, comparison and drill-through intelligence.';
  const task = sel.tab === 'emp' && m && can.canEdit && !PL.scSelfOnly() && sel.person !== PL.me().id ? PL.btn('Assign linked task', 'sc-task', '', 'plus') : '';
  const open = rm ? PL.btn('Open source review', 'sc-open-review', '', '', rm.id ? `data-id="${h(rm.id)}"` : 'disabled') : '';
  return PL.head('Scorecards', 'Performance Scorecards', desc, `${open}${task}${ack}${PL.btn('Save draft', 'sc-save-draft', '', 'save', attr(saveOff, saveTitle))}${PL.btn('Submit / publish', 'sc-finalize', 'primary', 'check', attr(subOff, subTitle))}`);
};
PL.scNoticeHtml = (kind, title, text, action) => `<div class="notice pl-state ${kind}" role="alert"><div><strong>${h(title)}</strong><p>${h(text)}</p></div></div>${action || ''}`;
PL.pages.scorecards = () => {
  const sel = PL.scSel(); const key = PL.scMxKey(sel); const e = key ? PL.scMx(sel) : null; const m = e && e.state === 'ok' ? e.data : null;
  // drill-through layers (Layer 3 KPI: 944, Layer 2 perspective: 933) replace the page, as in the original; Back returns to the same scorecard state
  const layer = sel.kpi ? 'kpi' : sel.perspective ? 'perspective' : '';
  if (layer && PL.scView.get(layer) && (e || layer === 'kpi')) {
    let body = ''; try { body = PL.scView.get(layer)({ sel, m, key: PL.scKeyOf(sel), period: (m && m.period && m.period.key) || sel.period, goalId: sel.kpi, perspectiveKey: sel.perspective, state: e ? e.state : 'loading', error: e && e.state === 'error' ? e.error : '', back: PL.scBack }) || ''; } catch (err) { body = PL.scNoticeHtml('pl-error', 'This view could not be drawn', PL.msg(err)); if (window.console) console.error('[sc layer]', layer, err); }
    return `<div class="page sc83-root v10-signature-page${sel.edit ? ' sc83-edit-mode' : ''}" data-sc-layer="${layer}">${body}</div>`;
  }
  const rm = sel.review ? PL.scReviewState(sel) : null; // 932: { id, state, data, error }
  const head = PL.scHead(sel, m, rm && rm.state === 'ok' ? rm.data : (sel.review ? { id: sel.review } : null));
  const tabs = PL.scSelfOnly() ? '' : PL.scTabsHtml(sel);
  const bar = (mm, loading) => PL.scToolbar(sel, mm, loading);
  const wrap = (inner) => `<div class="page sc83-root v10-signature-page${sel.edit ? ' sc83-edit-mode' : ''}">${head}${PL.scSysMeta(sel, m)}${tabs}${inner}</div>`;
  // review-driven mode: the review's own read decides who and when
  if (sel.review && rm && rm.state === 'error') { const x = PL.scErr(rm.key); return wrap(`${PL.scReviewBanner(sel, null)}${PL.scNoticeHtml(x.noAccess ? 'pl-noaccess' : 'pl-error', x.noAccess ? 'No access to this review scorecard' : 'This review scorecard could not be loaded', x.noAccess ? 'The review belongs to someone outside what your role can see.' : rm.error, `<div style="margin:10px 0"><button class="btn" data-pl="sc-review-back">Back to Employee Scorecards</button></div>`)}`); }
  if (!key && sel.tab === 'dept' && PL.scComboItems('dept') === null) return wrap(`${bar(null, true)}${PL.scSkeleton(sel)}`);
  if (!key) {
    const msg = sel.tab === 'dept' ? 'No department is available for your role.' : sel.review ? '' : 'Choose an employee to see their scorecard.';
    return wrap(`${bar(null, false)}${sel.review ? `${PL.scReviewBanner(sel, rm)}${PL.scSkeleton(sel)}` : `<div class="sc83-empty">${h(msg)}</div>`}`);
  }
  if (!e || e.state === 'loading') return wrap(`${PL.scReviewBanner(sel, rm)}${bar(null, true)}${PL.scSkeleton(sel)}`);
  if (e.state === 'error') {
    const x = PL.scErr(key); const own = sel.tab === 'emp' && sel.person && sel.person === PL.me().id;
    if (x.notPublished) return wrap(`${PL.scReviewBanner(sel, rm)}${bar(null, false)}${PL.scNoticeHtml('pl-state', own ? 'Your scorecard is not published yet' : 'This scorecard is not published yet', x.message || 'It becomes visible to you once the approvals are complete.')}`);
    if (x.noAccess) return wrap(`${PL.scReviewBanner(sel, rm)}${PL.scNoticeHtml('pl-noaccess', 'No access to this scorecard', x.message || 'This scorecard is outside what your role can see.', !PL.scSelfOnly() && PL.me().id && sel.person !== PL.me().id && sel.tab === 'emp' ? `<div style="margin:10px 0"><button class="btn" data-pl="sc-mine">Show my scorecard</button></div>` : '')}`);
    return wrap(`${PL.scReviewBanner(sel, rm)}${bar(null, false)}${PL.scNoticeHtml('pl-error', 'This scorecard could not be loaded', e.error)}<div style="margin:10px 0"><button class="btn primary" data-pl="retry" data-key="${h(key)}">Try again</button></div>`);
  }
  return wrap(`${PL.scReviewBanner(sel, rm)}${bar(m, false)}${PL.scRights(sel, m)}${PL.scNotices(sel, m)}${PL.scStatusLine(sel, m)}${PL.scMatrixCard(sel, m)}`);
};

// ------------------------------------------------------------------------------------------------ tabs, selects, searching
PL.actions['sc-tab'] = (el) => { const t = el.dataset.id; const sel = PL.scSel(); if (t === sel.tab && !sel.review) return; PL.scGo({ tab: t, period: null, dept: null, person: null, review: null, kpi: null, perspective: null, q: null, status: null }, { leavesCard: true }); };
PL.actions['sc-mine'] = () => PL.scGo({ person: PL.me().id, review: null }, { leavesCard: true });
PL.actions['sc-clear-filters'] = () => PL.scGo({ q: null, status: null });
let scQTimer = null;
document.addEventListener('input', (ev) => {
  const t = ev.target; if (!t || !t.dataset || t.dataset.plSc !== 'q') return;
  clearTimeout(scQTimer);
  scQTimer = setTimeout(() => {
    PL.scGo({ q: t.value.trim() || null });
    const n = document.querySelector('[data-pl-sc="q"]'); if (n) { n.focus(); try { n.setSelectionRange(t.selectionStart, t.selectionEnd); } catch (_) { /* n/a */ } }
  }, 400);
}, true);
window.addEventListener('change', (ev) => {
  const t = ev.target; if (!t || !t.dataset || !t.dataset.plSc || t.dataset.plSc === 'q') return;
  const k = t.dataset.plSc; const v = t.value;
  if (k === 'ctx') PL.scGo({ context: v }, { leavesCard: true });
  else if (k === 'period') PL.scGo({ period: v }, { leavesCard: true });
  else if (k === 'dept') PL.scGo({ dept: v }, { leavesCard: true });
  else if (k === 'mode') PL.scGo({ mode: v });
  else if (k === 'status') PL.scGo({ status: v || null });
}, true);
/* Searchable picker for the Employee tab: type to filter, pick one, the scorecard changes in place. */
PL.scCombo = (kind, ph, cur, busy) => `<div class="pl-userpick" data-sc-combo="${kind}"><input type="search" autocomplete="off" aria-label="${h(ph)}" placeholder="${h(ph)}" value="${h(cur || '')}"${busy ? ' aria-busy="true"' : ''}><div class="pl-userlist" hidden></div></div>`;
/* What the picker offers follows the server's row scope: organisation sees everyone, a department scope its own department and people, self only themselves. */
PL.scComboItems = (kind) => {
  const acc = PL.acc(); if (!acc) return null;
  const org = acc.scope === 'organization'; const mine = String(acc.department || '').trim().toLowerCase(); const meId = acc.userId || PL.me().id;
  if (kind === 'dept') { const d = PL.scDepts(); if (d.state !== 'ok') return null; return d.data.filter((x) => org || (acc.scope === 'department' && mine && String(x.name || '').trim().toLowerCase() === mine)).map((x) => ({ v: x.name, l: x.name, s: '' })); }
  const list = PL.staff(); const e = PL.cache.staff;
  if (!list.length && e && e.state === 'loading') return null;
  const ne = PL.scNonEmp(); if (ne.state === 'loading') return null; const skip = new Set(ne.state === 'ok' ? ne.data : []);
  return list.filter((x) => !skip.has(x.id)).filter((x) => org || x.id === meId || (acc.scope === 'department' && mine && String(x.department || '').trim().toLowerCase() === mine)).map((x) => ({ v: x.id, l: x.name || PL.person(x), s: [x.role, x.department].filter(Boolean).join(' · ') }));
};
PL.scComboShow = (box) => {
  const kind = box.dataset.scCombo; const input = box.querySelector('input'); const list = box.querySelector('.pl-userlist');
  const items = PL.scComboItems(kind);
  if (items === null) { list.innerHTML = '<div class="pl-empty">Loading…</div>'; list.hidden = false; const wait = kind === 'dept' ? PL.scDepts().pending : Promise.all([PL.staffReady(), PL.scNonEmp().pending]); if (wait) Promise.resolve(wait).then(() => { if (document.activeElement === input) PL.scComboShow(box); }); return; }
  const q = input.value.trim().toLowerCase(); const sel = PL.scSel(); const cur = kind === 'dept' ? sel.dept : PL.userName(sel.person);
  const hits = items.filter((x) => !q || q === String(cur || '').toLowerCase() || `${x.l} ${x.s}`.toLowerCase().includes(q)).slice(0, 12);
  list.innerHTML = hits.length ? hits.map((x) => `<button type="button" data-sc-pick="${h(x.v)}" data-sc-label="${h(x.l)}"><strong>${h(x.l)}</strong>${x.s ? `<span>${h(x.s)}</span>` : ''}</button>`).join('') : `<div class="pl-empty">${kind === 'dept' ? 'No department matches.' : 'No employee matches.'}</div>`;
  list.hidden = false;
};
document.addEventListener('input', (e) => { const box = e.target && e.target.closest && e.target.closest('[data-sc-combo]'); if (box && e.target.matches('input')) PL.scComboShow(box); }, true);
document.addEventListener('focusin', (e) => { const box = e.target && e.target.closest && e.target.closest('[data-sc-combo]'); if (box && e.target.matches('input')) { if (box.dataset.scCombo === 'emp') PL.staff(); PL.scComboShow(box); } }, true);
document.addEventListener('click', (e) => {
  const b = e.target && e.target.closest && e.target.closest('[data-sc-pick]'); if (!b) return;
  const box = b.closest('[data-sc-combo]'); const list = box && box.querySelector('.pl-userlist'); if (list) list.hidden = true;
  if (box.dataset.scCombo === 'dept') PL.scGo({ dept: b.dataset.scPick }, { leavesCard: true }); else PL.scGo({ person: b.dataset.scPick, review: null }, { leavesCard: true });
}, true);

// ------------------------------------------------------------------------------------------------ contract rating, acknowledgement, linked task (writes the server checks)
PL.actions['sc-ack'] = async (el) => {
  const leg = PL.scLoad(); if (leg && leg.state === 'loading') { await leg.pending; } const e = PL.scLoad(); const d = e && e.state === 'ok' ? e.data : null; const id = d && d.savedRecord && d.savedRecord.id;
  if (!id) { toast('Nothing to acknowledge', 'There is no saved scorecard record for this period yet.'); return; }
  PL.form({ title: 'Acknowledge scorecard', sub: d.contract ? d.contract.title : '', fields: [{ k: 'comment', label: 'Comment (optional)', type: 'textarea', span2: true, maxlength: 500 }], submitLabel: 'Acknowledge', doneTitle: 'Scorecard acknowledged',
    onSubmit: async (v) => { const r = await PL.post(`/performance/scorecards/${id}/acknowledge`, { comment: v.comment || undefined }); return r.already ? 'You had already acknowledged this scorecard.' : 'Your acknowledgement is recorded in the audit trail.'; } });
};
/* Appraiser rating on a DRAFT contract scorecard: the system's suggestion stays visible; the appraiser confirms it or allocates another level
 * with a justification (required when it differs from the suggestion, and for any level the scale marks as needing one). PATCH .../ratings. */
PL.scCurrentLegacy = () => { const p = PL.scPath(); return p && PL.cache[p.key] && PL.cache[p.key].state === 'ok' ? { p, d: PL.cache[p.key].data } : null; };
PL.scRowOf = (goalId) => { const c = PL.scCurrentLegacy(); if (!c) return null; const tab = PL.scTab(); const r = PL.scAllRows(c.d, tab).find((x) => String(x._goalId) === String(goalId)); return r ? { c, r, tab } : null; };
PL.actions['sc-rate'] = (el) => {
  const f = PL.scRowOf(el.dataset.goal); if (!f) return; const { c, r } = f; const scale = PL.scScale(c.d); const levels = PL.scaleLevelsOf(scale).reverse();
  if (!levels.length || !c.d.savedRecord) { toast('Rating not available', 'Save a draft of this scorecard first.'); return; }
  const need = levels.filter((l) => l.requiresJustification).map((l) => l.value);
  const sug = r.suggestedRawRating != null ? `${r.suggestedRawRating} · ${PL.scaleText(r.suggestedRawRating, scale)}` : 'none (no actual recorded)';
  PL.form({ title: 'Rate indicator', sub: `${r._name} · system suggestion: ${sug}`, wide: true, submitLabel: 'Save rating', doneTitle: 'Rating saved',
    fields: [
      { k: 'rawRating', label: 'Rating', type: 'select', required: true, blank: false, options: levels.map((l) => ({ value: String(l.value), label: `${l.value} · ${l.description}` })) },
      { k: 'nothingAccomplished', label: 'Nothing was accomplished on this row', type: 'checkbox', span2: true },
      { k: 'justification', label: `Justification${need.length ? ` (required when the rating differs from the suggestion, and for rating ${need.join(', ')})` : ' (required when the rating differs from the suggestion)'}`, type: 'textarea', span2: true, rows: 4, maxlength: 2000 },
    ],
    initial: { rawRating: String(r.rawRating != null ? r.rawRating : r.suggestedRawRating != null ? r.suggestedRawRating : ''), nothingAccomplished: !!r.nothingAccomplished, justification: r.ratingJustification || '' },
    validate: (v) => { const differs = r.suggestedRawRating == null || Number(v.rawRating) !== Number(r.suggestedRawRating); const lv = PL.scaleLevel(v.rawRating, scale); if ((differs || (lv && lv.requiresJustification) || v.nothingAccomplished) && String(v.justification || '').trim().length < 20) return 'Give a justification of at least 20 characters for this rating.'; return ''; },
    onSubmit: async (v) => { await PL.patch(`/performance/scorecards/${c.d.savedRecord.id}/ratings`, { rows: [{ goalId: f.r._goalId, rawRating: Number(v.rawRating), justification: String(v.justification || '').trim() || undefined, nothingAccomplished: !!v.nothingAccomplished }] }); PL.invalidate(c.p.key); PL.scInvalidate(); return 'The weighted, section and final scores were recalculated.'; } });
};
PL.actions['sc-rate-clear'] = (el) => {
  const f = PL.scRowOf(el.dataset.goal); if (!f) return; const { c, r } = f;
  PL.form({ title: 'Clear the override', sub: r._name, submitLabel: 'Clear override', doneTitle: 'Override cleared', fields: [], extra: `<div class="notice full" style="grid-column:1/-1"><div><p>The row returns to the system's suggested rating${r.suggestedRawRating != null ? ` (${h(r.suggestedRawRating)} · ${h(PL.scaleText(r.suggestedRawRating, PL.scScale(c.d)))})` : ''}.</p></div></div>`,
    onSubmit: async () => { await PL.patch(`/performance/scorecards/${c.d.savedRecord.id}/ratings`, { rows: [{ goalId: r._goalId, clear: true }] }); PL.invalidate(c.p.key); PL.scInvalidate(); return 'The suggested rating applies again.'; } });
};
/* Assign a task linked to one of this employee's scorecard goals (UAT PM-01-005). The API only lets a manager do this for their own reports. */
PL.actions['sc-task'] = () => {
  const sel = PL.scSel(); const cur = PL.scCurrent(); if (!cur || !sel.person) return;
  const name = (cur.m.entity && cur.m.entity.name) || PL.userName(sel.person) || 'the employee';
  const goals = PL.scPerspectives(cur.m).flatMap((p) => (p.kpis || []).filter((k) => k.goalId).map((k) => ({ value: k.goalId, label: k.name })));
  PL.form({ title: 'Assign linked task', sub: `${name} - linked to a goal on this scorecard`, wide: true,
    fields: [{ k: 'title', label: 'Task', required: true, maxlength: 255, span2: true }, { k: 'date', label: 'Due date', type: 'date', required: true }, { k: 'priority', label: 'Priority', type: 'select', required: true, options: PL.TK_PRI || [{ value: 'medium', label: 'Medium' }] }, { k: 'goalId', label: 'Linked goal', type: 'select', required: true, options: goals }],
    initial: { priority: 'medium', goalId: goals[0] ? goals[0].value : '' }, submitLabel: 'Assign task', doneTitle: 'Task assigned',
    validate: (v) => (v.date < PL.isoDay(new Date()) ? 'The due date cannot be in the past.' : ''),
    onSubmit: async (v) => { await PL.http().post('/tasks', { title: v.title, team: [sel.person], date: v.date, priority: v.priority, stage: 'todo', goalId: v.goalId }); PL.invalidate('objectives', 'tasks'); return `${v.title} was assigned to ${name}.`; } });
};

/* Branded documents (client templates): the React host renders the PDF / Word file from the loaded scorecard data. Contracts uses PL.scEmit too. */
PL.scDocType = () => ({ org: 'ORG', dept: 'DEPARTMENT', board: 'BOARD', ceo: 'CEO', emp: 'EMPLOYEE' })[PL.scTab()];
/* One path to the document builder (host event): used by the Scorecards page (either mode) and by the Contracts page (Contract mode). */
PL.scEmit = (el, detail) => {
  if (el) { el.disabled = true; el.classList.add('pl-busy'); }
  const done = () => { if (el) { el.disabled = false; el.classList.remove('pl-busy'); } window.removeEventListener('matanho:performance-scorecard-document-downloaded', ok); window.removeEventListener('matanho:performance-scorecard-document-error', bad); };
  const ok = (ev) => { done(); toast('Document downloaded', (ev.detail && ev.detail.filename) || ''); };
  const bad = (ev) => { done(); toast('Document not generated', (ev.detail && ev.detail.message) || 'Try again.'); };
  window.addEventListener('matanho:performance-scorecard-document-downloaded', ok); window.addEventListener('matanho:performance-scorecard-document-error', bad);
  window.dispatchEvent(new CustomEvent('matanho:performance-scorecard-document', { detail }));
};
PL.scDoc = (kind, forced) => async (el) => {
  const sel = PL.scSel(); if (!sel || (el && el.disabled)) return; const type = PL.scDocType();
  const leg = PL.scLoad(); if (leg && leg.state === 'loading') await leg.pending; const c = PL.scCurrentLegacy(); if (!c) { toast('Document not ready', 'The scorecard record could not be read.'); return; }
  if ((type === 'CEO' || type === 'BOARD') && !(c.d.boardChairperson && c.d.boardChairperson.name)) { const w = document.getElementById('scChairWarn'); if (w) { w.scrollIntoView({ block: 'nearest' }); w.style.outline = '2px solid #d97706'; } }
  const base = String((c.d.contract && c.d.contract.title) || (c.d.department && c.d.department.name) || (c.d.employee && c.d.employee.name) || 'organization-scorecard').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase();
  const mode = type === 'ORG' ? 'APPRAISAL' : (forced || 'APPRAISAL');
  PL.scEmit(el, { kind, type, mode, data: c.d, filename: base + '-' + (type === 'ORG' ? '' : mode.toLowerCase() + '-') + (c.d.reviewPeriod || (c.d.contract && c.d.contract.periodLabel) || '').toString().replace(/[^a-z0-9]+/gi, '-').toLowerCase() });
};
/* Board Chairperson is required on the CEO and Board contracts (Settings > Board Chairperson, else the contract signatory).
 * When neither is set the page says so inline, and the documents print "NOT SET" in the name line instead of a blank. */
PL.scChairWarn = (d, tab) => {
  if (!['ceo', 'board'].includes(tab) || !d || (d.boardChairperson && d.boardChairperson.name)) return '';
  return `<div class="notice pl-warn" id="scChairWarn" role="alert" style="margin:10px 0;border-left:4px solid #d97706;background:#fffbeb"><div><strong>Board Chairperson not set</strong><p>The ${tab === 'ceo' ? 'CEO' : 'Board'} contract names the Board Chairperson as a signatory. Set it under Performance Settings, or name the chairperson as the contract signatory. Until then the PDF and Word documents print "NOT SET" in that signature line.</p></div></div>`;
};
PL.actions['sc-doc-pdf'] = PL.scDoc('pdf');
PL.actions['sc-doc-docx'] = PL.scDoc('docx');
