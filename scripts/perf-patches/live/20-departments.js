/* Departments & Business Units: the original's card grid, four-tab drawer and full workspace (?department=<id>).
 * Server: GET /performance/org/departments[/:id], POST/PUT /performance/org/departments. Definitions: design-refs/performance-redesign-notes-C.md. */
PL.deptLoad = () => PL.res('departments', async () => { const r = await PL.get('/performance/org/departments?includeInactive=true'); return Array.isArray(r) ? r : []; });
PL.dept = (id) => { const e = PL.cache.departments; return e && e.data ? e.data.find((d) => d.id === id) : null; };
PL.dp = { page: 1, SIZE: 12, hidden: false, tab: 'summary', openId: '' };
PL.dpPct = (v) => (v == null ? '—' : PL.pct(v, 1));
PL.dpTone = (s) => (s === 'On Track' ? 'on-track' : s === 'At Risk' ? 'at-risk' : '');
PL.dpAvg = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : null);
PL.dpId = () => new URLSearchParams(location.search).get('department') || '';
PL.dpCanWrite = () => !(PL.writeBlocked && PL.writeBlocked({ dataset: { pl: 'dept-edit' } }));
/* inactive and test units are hidden by default; someone whose only units are such sees them */
PL.dpShown = (rows) => { const live = rows.filter((d) => d.isActive && !d.isTest); return PL.dp.hidden || !live.length ? rows : live; };
const dpNoExport = '<span data-performance-page-exports="none" hidden></span>';
const dpPlural = (n, w) => `${PL.num(n)} ${n === 1 ? w : w === 'person' ? 'people' : w + 's'}`;
const dpInitials = (n) => String(n || '?').split(/\s+/).map((x) => x[0]).slice(0, 2).join('').toUpperCase();
const dpPerson = (d) => `<div class="v8-person"><span class="dp-avatar" aria-hidden="true">${h(d.leaderName ? dpInitials(d.leaderName) : '—')}</span><div><strong>${h(d.leaderName || 'No leader assigned')}</strong><span>Department leader</span></div></div>`;
const dpTile = (label, value, sub, ico, tone, act) => { const c = { brand: ['var(--brand)', 'var(--brand-soft)'], green: ['var(--emerald)', 'var(--emerald-soft)'], amber: ['var(--amber)', 'var(--amber-soft)'], red: ['var(--red)', 'var(--red-soft)'], blue: ['var(--blue)', 'var(--blue-soft)'] }[tone]; return `<article class="v8-kpi sig-kpi" style="--tone:${c[0]};--soft:${c[1]}" data-pl="dept-tile" data-kind="${act}" tabindex="0"><header><span>${h(label)}</span><i>${PL.icon(ico)}</i></header><strong>${h(value)}</strong><small>${h(sub)}</small></article>`; };

PL.dpSummary = (rows) => {
  const units = rows.filter((d) => d.isActive);
  const scored = units.filter((d) => d.scorePct != null); const prev = scored.filter((d) => d.previousScorePct != null);
  const people = units.reduce((n, d) => n + d.capacityPeople, 0);
  return {
    units, scored, people,
    employees: units.reduce((n, d) => n + d.employeeCount, 0),
    score: PL.dpAvg(scored.map((d) => d.scorePct)),
    change: prev.length ? PL.dpAvg(prev.map((d) => d.scorePct)) - PL.dpAvg(prev.map((d) => d.previousScorePct)) : null,
    capacity: people ? units.reduce((n, d) => n + (d.capacityUsedPct || 0) * d.capacityPeople, 0) / people : null,
    overloaded: units.reduce((n, d) => n + d.overloadedCount, 0),
    submitted: units.filter((d) => d.departmentScorecard).length,
    exceptions: units.reduce((n, d) => n + d.openCorrectiveActions + d.openAlerts, 0),
    exceptionUnits: units.filter((d) => d.openCorrectiveActions + d.openAlerts > 0).length,
  };
};

PL.dpCard = (d) => `<article class="v8-record dp-card" data-pl="dept-open" data-id="${h(d.id)}" tabindex="0" aria-label="${h(d.name)} workspace"><header><div><span class="eyebrow">Business unit</span><h4 title="${h(d.name)}">${h(d.name)}</h4></div><span title="${h((d.statusReasons || []).join('. '))}">${PL.badge(d.isActive ? d.status : 'Inactive', d.isActive ? PL.dpTone(d.status) : '')}</span></header>${dpPerson(d)}<div class="v8-stat-row" style="margin-top:11px"><div class="v8-stat" title="${h(d.scoreBasis || 'No final scorecard yet')}"><span>Score</span><strong>${PL.dpPct(d.scorePct)}</strong></div><div class="v8-stat" title="${h(d.capacityUsedPct == null ? 'No approved timesheet hours in the last 4 weeks' : `${d.capacityPeople} of ${d.employeeCount} people have approved hours`)}"><span>Capacity</span><strong>${PL.dpPct(d.capacityUsedPct)}</strong></div><div class="v8-stat"><span>Active KPIs</span><strong>${PL.num(d.kpiCount)}</strong></div></div><div style="margin-top:10px">${PL.bar(d.scorePct || 0, d.status === 'At Risk' ? 'amber' : 'emerald')}</div><footer><span>${h(dpPlural(d.activeProjects, 'active project'))}</span><span>Open workspace →</span></footer></article>`;

PL.pages.departments = () => {
  const e = PL.deptLoad();
  const rows = e.state === 'ok' ? e.data : [];
  const actions = `${PL.btn('Export directory', 'dept-export', '', 'download', rows.length ? '' : 'disabled')}${PL.dpCanWrite() ? PL.btn('New department', 'dept-new', 'primary', 'plus') : ''}`;
  const head = PL.head('Configuration', 'Departments & Business Units', 'Manage performance ownership, scorecard assignment, capacity, KPI coverage and review accountability across the enterprise.', actions);
  const gate = PL.gate(e, { key: 'departments', errorTitle: 'Departments could not be loaded' });
  if (gate) return `<div class="page">${dpNoExport}${head}${gate}</div>`;
  if (PL.dpId()) return PL.dpFull(PL.dpId());
  const shown = PL.dpShown(rows); const s = PL.dpSummary(shown); const n = s.units.length;
  const pages = Math.max(1, Math.ceil(shown.length / PL.dp.SIZE)); PL.dp.page = Math.min(PL.dp.page, pages);
  const slice = shown.slice((PL.dp.page - 1) * PL.dp.SIZE, PL.dp.page * PL.dp.SIZE);
  const blk = (k, v, cls) => `<div class="sg-meta-block${cls || ''}"><span>${h(k)}</span><strong>${h(v)}</strong></div>`;
  const dec = (k, v, sub) => `<div><span>${h(k)}</span><strong>${h(v)}</strong><small>${h(sub)}</small></div>`;
  const atRisk = s.units.filter((d) => d.status === 'At Risk').length;
  const ctx = `<details class="sg-system-meta"><summary><strong>System &amp; governance context</strong><span>Audit on · governed data</span></summary><div class="sg-meta-grid">${blk('Workspace', 'Departments')}${blk('Entity', PL.brand().org)}${blk('Role scope', PL.me().role || '—')}${blk('Data state', 'Live')}${blk('Control status', 'Audit enabled', ' status grow')}</div><div class="sg-meta-strip">${dec('Units at risk', String(atRisk), `Of ${n} shown`)}${dec('Without a leader', String(s.units.filter((d) => !d.leaderId).length), 'Needs assignment')}${dec('Unscored units', String(n - s.scored.length), 'No final scorecard')}${dec('Open exceptions', String(s.exceptions), 'Corrective actions and alerts')}${dec('Hours coverage', `${s.people} of ${PL.num(s.employees)}`, 'People with approved hours')}</div></details>`;
  const change = s.change == null ? 'No earlier final period' : `${s.change >= 0 ? '+' : ''}${s.change.toFixed(1)}pp`;
  const tiles = `<div class="v8-kpi-grid">${dpTile('Departments', String(n), rows.length === n ? 'All active' : `${rows.length - n} hidden or inactive`, 'users', 'brand', 'units')}${dpTile('Employees', PL.num(s.employees), `Across ${dpPlural(n, 'unit')}`, 'users', 'blue', 'people')}${dpTile('Avg performance', PL.dpPct(s.score), s.score == null ? 'No final scorecards yet' : change, 'chart', 'green', 'score')}${dpTile('Capacity used', PL.dpPct(s.capacity), s.capacity == null ? 'No approved hours in 4 weeks' : `${dpPlural(s.overloaded, 'employee')} overloaded`, 'clock', 'amber', 'capacity')}${dpTile('Scorecards submitted', `${s.submitted} / ${n}`, `${n ? Math.round((s.submitted / n) * 100) : 0}% coverage`, 'check', 'green', 'scorecards')}${dpTile('Exceptions', String(s.exceptions), `Across ${dpPlural(s.exceptionUnits, 'unit')}`, 'alerts', 'red', 'exceptions')}</div>`;
  const grid = slice.length ? `<div class="v8-record-grid">${slice.map(PL.dpCard).join('')}</div>` : PL.empty('No departments yet. Use “New department”.');
  const liveN = rows.filter((d) => d.isActive && !d.isTest).length;
  const foot = `<div class="dp-foot">${liveN && rows.length > liveN ? PL.btn(PL.dp.hidden ? 'Hide inactive and test units' : `Show ${dpPlural(rows.length - liveN, 'inactive or test unit')}`, 'dept-hidden', 'small') : '<span></span>'}${pages > 1 ? `<div class="actions"><span class="muted">Page ${PL.dp.page} of ${pages}</span>${PL.btn('Previous', 'dept-page', 'small', '', `data-to="-1"${PL.dp.page <= 1 ? ' disabled' : ''}`)}${PL.btn('Next', 'dept-page', 'small', '', `data-to="1"${PL.dp.page >= pages ? ' disabled' : ''}`)}</div>` : ''}</div>`;
  return `<div class="page">${dpNoExport}${head}${ctx}${tiles}${grid}${foot}</div>`;
};
PL.actions['dept-page'] = (el) => { PL.dp.page += Number(el.dataset.to); PL.redraw(); };
PL.actions['dept-hidden'] = () => { PL.dp.hidden = !PL.dp.hidden; PL.dp.page = 1; PL.redraw(); };

// ------------------------------------------------------------------------------------------------ record links
const dpRows = (list) => (list.length ? `<div class="v8-insight-list">${list.join('')}</div>` : '');
const dpLine = (title, sub, right, act, attrs, ico = 'target') => `<div class="v8-insight" ${act ? `data-pl="${act}" ${attrs || ''} tabindex="0"` : ''}><div class="ico">${PL.icon(ico)}</div><div><strong>${h(title)}</strong><span>${h(sub)}</span></div><b>${h(right)}</b></div>`;
const dpModal = (title, sub, body) => modal(title, sub, body, '<button class="btn" data-action="close-overlays" type="button">Close</button>', 'xl');
PL.actions['dept-tile'] = (el) => {
  const kind = el.dataset.kind; if (kind === 'units') { const g = document.querySelector('.v8-record-grid'); if (g) g.scrollIntoView({ behavior: 'smooth' }); return; }
  const units = PL.dpSummary(PL.dpShown(PL.cache.departments.data)).units;
  const m = {
    people: ['Employees by unit', (d) => dpPlural(d.employeeCount, 'person'), (d) => d.leaderName || 'No leader'],
    score: ['Performance by unit', (d) => PL.dpPct(d.scorePct), (d) => d.scoreBasis || 'No final scorecard yet'],
    capacity: ['Capacity by unit', (d) => PL.dpPct(d.capacityUsedPct), (d) => (d.capacityUsedPct == null ? 'No approved hours in the last 4 weeks' : `${d.capacityPeople} of ${d.employeeCount} people with approved hours, ${d.overloadedCount} overloaded`)],
    scorecards: ['Scorecard submission', (d) => (d.departmentScorecard ? 'Submitted' : 'Not submitted'), (d) => d.leaderName || 'No leader'],
    exceptions: ['Exceptions by unit', (d) => String(d.openCorrectiveActions + d.openAlerts), (d) => `${d.openCorrectiveActions} corrective action(s), ${d.openAlerts} alert(s)`],
  }[kind];
  dpModal(m[0], 'Select a unit to open its workspace', dpRows(units.map((d) => dpLine(d.name, m[2](d), m[1](d), 'dept-open', `data-id="${h(d.id)}"`, 'users'))));
};
/* the host writes the page's own path on navigation: set the record's query once it has settled */
PL.actions['dept-kpi'] = (el) => { const id = el.dataset.id; closeOverlays(); PL.go('kpiManagement'); setTimeout(() => { PL.gkUrl.set({ kpi: id }, { keep: false, push: false }); PL.redraw(); }, 400); };
PL.actions['dept-project'] = (el) => { closeOverlays(); PL.tp.go('project', el.dataset.id); };
PL.actions['dept-task'] = (el) => { closeOverlays(); PL.tp.go('task', el.dataset.id); };
PL.actions['dept-risk'] = (el) => { closeOverlays(); PL.rkDetail(el.dataset.id); };
PL.actions['dept-action'] = async (el) => { closeOverlays(); PL.caLoad(); const c = PL.cache.corrective; if (c.pending) await c.pending; if (PL.ca(el.dataset.id)) PL.caDetail(el.dataset.id); else PL.go('corrective'); };
PL.actions['dept-review'] = (el) => { closeOverlays(); if (PL.rvOpenReview) PL.rvOpenReview(el.dataset.id); else PL.go('reviews'); };
PL.actions['dept-scorecard'] = (el) => {
  const x = PL.cache[`dept:${PL.dp.openId}`].data.scorecards.find((s) => s.id === el.dataset.id);
  closeOverlays();
  modal(x.subject || 'Scorecard', `${PL.label(x.type)} scorecard · ${x.period || '—'}`, `<div class="v8-stat-row"><div class="v8-stat"><span>Status</span><strong>${h(PL.label(x.status))}</strong></div><div class="v8-stat"><span>Rating</span><strong>${x.rating == null ? '—' : h(String(x.rating))}</strong></div></div>`, '<button class="btn" data-action="close-overlays" type="button">Close</button><button class="btn primary" data-page="scorecards" type="button">Open Scorecards</button>', '');
};
PL.actions['dept-month'] = (el) => {
  const m = PL.cache[`dept:${PL.dp.openId}`].data.tasks.trend.find((x) => x.month === el.dataset.month);
  closeOverlays();
  dpModal(`Tasks due in ${el.dataset.label}`, `${m.completed} of ${m.due} completed`, dpRows(m.tasks.map((t) => dpLine(t.title, PL.label(t.stage), '', 'dept-task', `data-id="${h(t.id)}"`, 'check'))) || PL.empty('No tasks were due that month.'));
};

// ------------------------------------------------------------------------------------------------ workspace content
const dpStat = (list) => `<div class="v8-stat-row">${list.map((m) => `<div class="v8-stat"><span>${h(m[0])}</span><strong>${h(m[1])}</strong></div>`).join('')}</div>`;
const dpBox = (list) => `<div class="drawer-enterprise-grid-v7">${list.map((m) => `<div class="drawer-stat-v7"><span>${h(m[0])}</span><strong>${h(m[1])}</strong><small>${h(m[2])}</small></div>`).join('')}</div>`;
const dpSec = (title, sub, body) => `<section class="drawer-section-v7"><header><strong>${h(title)}</strong><span>${h(sub)}</span></header><div class="content">${body}</div></section>`;
const dpPanel = (title, sub, body) => `<section class="panel-v6"><div class="panel-head-v6"><div><h3>${h(title)}</h3><p>${h(sub)}</p></div></div><div class="panel-body-v6">${body}</div></section>`;
const dpDense = (a, b, c, act, attrs) => `<div class="dense-line-v7" ${act ? `data-pl="${act}" ${attrs || ''} tabindex="0"` : ''}><strong>${h(a)}</strong><span>${h(b)}</span><em>${h(c)}</em></div>`;
const dpMonth = (m) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' });
PL.dpChart = (trend, label) => {
  const pts = trend.map((t, i) => ({ ...t, x: 30 + i * 94, y: t.pct == null ? null : 150 - t.pct * 1.2 })); const have = pts.filter((p) => p.y != null);
  if (!have.length) return PL.empty('No tasks fell due in the last 7 months, so there is no trend to draw.');
  const line = have.map((p, i) => `${i ? 'L' : 'M'}${p.x} ${p.y}`).join(' ');
  return `<svg class="v5-chart dp-chart" viewBox="0 0 620 190" role="img" aria-label="${h(label)}">${[30, 70, 110, 150].map((y) => `<line class="grid" x1="20" x2="605" y1="${y}" y2="${y}"/>`).join('')}<path style="fill:var(--brand-soft);opacity:.6" d="${line} L${have[have.length - 1].x} 150 L${have[0].x} 150Z"/><path d="${line}" style="fill:none;stroke:var(--brand);stroke-width:2.5"/>${pts.map((p) => `<text x="${p.x}" y="176" text-anchor="middle">${dpMonth(p.month)}</text>${p.y == null ? '' : `<g data-pl="dept-month" data-month="${p.month}" data-label="${dpMonth(p.month)}" tabindex="0"><circle cx="${p.x}" cy="${p.y}" r="5" style="fill:var(--brand)"/><text x="${p.x}" y="${p.y - 10}" text-anchor="middle">${p.pct}%</text><title>${p.completed} of ${p.due} tasks due completed</title></g>`}`).join('')}</svg>`;
};
PL.dpDecision = (v) => {
  if (!v.unit.leaderId) return ['Assign a department leader.', 'No active user holds the head role for this unit.'];
  const late = v.actions.filter((a) => a.overdue).length;
  if (late) return ['Close the overdue corrective actions.', `${late} open action(s) are past their target date.`];
  if (v.tasks.overdue) return ['Rebalance or reschedule overdue work.', `${v.tasks.overdue} of ${v.tasks.open} open task(s) are overdue.`];
  if (!v.unit.departmentScorecard) return ['Submit the department scorecard.', 'There is no department scorecard beyond draft.'];
  return ['No action is required from the records held.', 'No leader gap, overdue work or missing scorecard.'];
};
PL.dpPanels = (v, full) => {
  const u = v.unit; const t = v.tasks; const top = v.actions[0]; const risk = v.risks[0]; const last = v.history[0];
  const diff = u.scorePct != null && u.previousScorePct != null ? u.scorePct - u.previousScorePct : null;
  const change = diff == null ? '—' : `${diff >= 0 ? '+' : ''}${diff.toFixed(1)}pp`;
  const passed = v.controls.filter((c) => c.state === 'Passed').length; const applicable = v.controls.filter((c) => c.state !== 'Not applicable').length;
  const dec = PL.dpDecision(v);
  const insights = dpRows([
    dpLine('Primary driver', u.scoreBasis || 'No final scorecard yet', change, v.scorecards[0] ? 'dept-scorecard' : '', v.scorecards[0] ? `data-id="${h(v.scorecards[0].id)}"` : '', 'target'),
    risk ? dpLine('Material risk', `${risk.reference} · ${risk.title}`, `Score ${risk.score}`, 'dept-risk', `data-id="${h(risk.id)}"`, 'alerts')
      : top ? dpLine('Material risk', `${top.reference} · ${top.title}`, PL.label(top.severity), 'dept-action', `data-id="${h(top.id)}"`, 'alerts') : dpLine('Material risk', 'No open risk or corrective action is recorded', '—', '', '', 'alerts'),
    dpLine('Control assurance', applicable ? `${passed} of ${applicable} control checks passed` : 'No control applies yet', applicable ? `${Math.round((passed / applicable) * 100)}%` : '—', 'dept-tab', 'data-tab="controls"', 'shield'),
    dpLine('Recent change', last ? `${last.text} · ${last.by}` : 'No change has been recorded', last ? PL.fmtDay(last.at) : '—', 'dept-tab', 'data-tab="history"', 'history'),
  ]);
  const metric = (label, value, sub, tone, tab) => `<div class="metric-v6" style="--tone:${tone}"${tab ? ` data-pl="dept-tab" data-tab="${tab}" tabindex="0"` : ''}><span>${h(label)}</span><strong>${h(value)}</strong><small>${h(sub)}</small></div>`;
  const loads = t.workloads.length ? t.workloads.map((w) => `<div class="dp-load" data-pl="org-profile" data-id="${h(w.id)}" tabindex="0"><span>${h(w.name)}</span><div class="bar-track"><div class="bar-fill" style="width:${w.sharePct}%"></div></div><strong title="${w.openTasks} of ${t.open} open tasks">${w.sharePct}%</strong></div>`).join('') : PL.empty('No open task is assigned to a member of this unit.');
  const canW = PL.dpCanWrite();
  const records = (title, sub, list, empty) => dpSec(title, sub, list.length ? list.join('') : PL.empty(empty));
  const people = v.people.slice(0, full ? 200 : 15);
  const summary = `${dpStat([['Score', PL.dpPct(u.scorePct)], ['Capacity', PL.dpPct(u.capacityUsedPct)], ['Reviews', PL.dpPct(v.reviews.pct)]])}<div class="divider"></div>${insights}
    <div class="drawer-context-v6"><div class="metrics-v6">${metric('Health', PL.dpPct(v.healthPct), 'Score, delivery, reviews', '#6517ff', 'analytics')}${metric('Capacity', PL.dpPct(v.capacity.pct), v.capacity.pct == null ? 'No approved hours' : 'Last 4 weeks', '#ffad00', 'analytics')}${metric('At risk', String(t.overdue), 'Overdue work items', '#ff3b5c', 'analytics')}${metric('Forecast', '—', 'No forecast model', '#00b779')}</div>
    <div class="context-split-v6">${dpPanel('Delivery trend', 'Share of tasks due each month now completed', PL.dpChart(t.trend, 'Delivery trend'))}${dpPanel('Concentration risk', 'Top workloads, share of open tasks', loads)}</div>
    ${dpPanel('Decision support', 'Next step from the records', `<div class="insight-callout-v5"><strong>${h(dec[0])}</strong><p>${h(dec[1])}</p></div>`)}</div>
    ${records('Scorecards', 'Department and employee scorecards', v.scorecards.map((x) => dpDense(x.subject || '—', `${PL.label(x.type)} · ${x.period || '—'}`, PL.label(x.status), 'dept-scorecard', `data-id="${h(x.id)}"`)), 'No scorecard is recorded for this unit.')}
    ${records('Reviews', `${v.reviews.completed} of ${v.reviews.total} complete`, v.reviews.rows.map((x) => dpDense(x.reviewee || '—', x.title, PL.label(x.status), 'dept-review', `data-id="${h(x.id)}"`)), 'No review is recorded for the people in this unit.')}
    ${records('Active KPIs', dpPlural(v.kpis.length, 'KPI'), v.kpis.map((x) => dpDense(x.code || '—', x.name, PL.label(x.approvalStatus), 'dept-kpi', `data-id="${h(x.id)}"`)), 'No active KPI is assigned to this unit.')}
    ${records('Projects', dpPlural(v.projects.length, 'project'), v.projects.map((x) => dpDense(x.code || 'Project', x.name, PL.label(x.status), 'dept-project', `data-id="${h(x.id)}"`)), 'No project is assigned to this unit.')}
    ${records('Risks and corrective actions', `${v.risks.length} risk(s), ${v.actions.length} open action(s)`, [...v.risks.slice(0, 8).map((x) => dpDense(x.reference, x.title, `Score ${x.score}`, 'dept-risk', `data-id="${h(x.id)}"`)), ...v.actions.slice(0, 8).map((x) => dpDense(x.reference, x.title, x.overdue ? 'Overdue' : PL.label(x.status), 'dept-action', `data-id="${h(x.id)}"`))], 'Nothing open.')}
    ${records('People and reporting lines', `${dpPlural(v.people.length, 'person')}${v.people.length > people.length ? `, first ${people.length} shown` : ''}`, people.map((p) => `<div class="dense-line-v7"><strong data-pl="org-profile" data-id="${h(p.id)}" tabindex="0">${h(p.name)}</strong><span>${h([p.jobTitle, p.reportsTo ? `reports to ${p.reportsTo}` : null].filter(Boolean).join(' · ') || '—')}</span><em>${canW ? `<button class="btn small" type="button" data-pl="org-edit" data-id="${h(p.id)}" data-name="${h(p.name)}" data-mgr="${h(p.reportingManagerId || '')}" data-dept="${h(u.id)}" data-role="${h(p.departmentRole || '')}">Reporting line</button>` : h(PL.label(p.departmentRole || 'member'))}</em></div>`), 'No one is assigned to this department yet.')}`;
  const analytics = `${dpBox([['Completion', PL.dpPct(t.completionPct), `${t.completed}/${t.total} tasks`], ['Schedule', String(t.overdue), 'overdue open tasks'], ['Capacity', PL.dpPct(v.capacity.pct), v.capacity.pct == null ? 'no approved hours' : `${v.capacity.overloaded} over 40h a week`], ['Forecast', '—', 'no forecast model']])}
    ${dpSec('Delivery trajectory', 'Actual completion of work due, by month', PL.dpChart(t.trend, 'Delivery trajectory'))}
    ${dpSec('Critical-path concentration', 'Overdue and highest-priority open work', t.critical.length ? t.critical.map((x) => dpDense(x.title, `${PL.label(x.stage)} · due ${PL.fmtDay(x.due)}`, x.overdue ? 'Overdue' : PL.label(x.priority), 'dept-task', `data-id="${h(x.id)}"`)).join('') : PL.empty('No open task.'))}
    ${v.capacity.people.length ? dpSec('Capacity by person', 'Approved hours, last 4 weeks', v.capacity.people.map((p) => dpDense(p.name, `${p.hours}h over ${p.weeks} week(s)`, `${p.pct}%`, 'org-profile', `data-id="${h(p.userId)}"`)).join('')) : ''}`;
  const cells = v.risks.slice(0, 4).map((r) => { const lvl = r.score >= 15 ? ['high', 'High'] : r.score >= 8 ? ['med', 'Medium'] : ['low', 'Low']; return `<div class="${lvl[0]}" data-pl="dept-risk" data-id="${h(r.id)}" tabindex="0"><strong>${lvl[1]}</strong>${h(r.title)}</div>`; }).join('');
  const controls = `${dpBox([['Control posture', applicable ? (passed === applicable ? 'Passed' : 'Attention') : '—', `${passed}/${applicable} controls`], ['Access', 'Scoped', 'role based'], ['Audit', 'Enabled', `${v.history.length} event(s)`], ['Evidence', PL.dpPct(v.evidencePct), 'KPIs with an evidence rule']])}
    ${dpSec('Control matrix', 'Checks computed from the records of this unit', v.controls.map((c) => dpDense(c.name, `${c.rule} (${c.result})`, c.state)).join(''))}
    ${dpSec('Risk posture', 'Open residual risk', cells ? `<div class="risk-matrix-v7">${cells}</div>` : PL.empty('No open risk is recorded for this unit.'))}`;
  const history = `${dpBox([['Events', String(v.history.length), 'retained'], ['Actors', String(v.historyActors), 'unique'], ['Last change', last ? PL.fmtDay(last.at) : '—', last ? last.by : 'none recorded'], ['Anomalies', '—', 'no detection rule']])}
    ${dpSec('Object change history', 'Audit trail for this unit', v.history.length ? v.history.map((x) => dpDense(PL.fmtDateTime(x.at), x.text, x.by)).join('') : PL.empty('No change has been recorded for this unit.'))}`;
  return { summary, analytics, controls, history };
};
PL.dpWorkspace = (id, full) => {
  const key = `dept:${id}`; const e = PL.res(key, () => PL.get(`/performance/org/departments/${id}`));
  const gate = PL.gate(e, { key, errorTitle: 'This department could not be loaded' });
  if (gate) return { e, html: `<div style="padding:14px">${gate}</div>` };
  const u = e.data.unit; const panels = PL.dpPanels(e.data, full);
  const parent = u.parentId && PL.dept(u.parentId);
  const chips = `<div class="dp-chips"><span><strong>${h(u.name)}</strong></span><span>Entity <strong>${h(PL.brand().org)}</strong></span><span>Status <strong>${h(u.isActive ? u.status : 'Inactive')}</strong></span>${parent ? `<span>Parent <strong>${h(parent.name)}</strong></span>` : ''}<span>Access <strong>${h(PL.me().role || '—')}</strong></span><span>Audit <strong>On</strong></span></div>`;
  const tabs = [['summary', 'Summary'], ['analytics', 'Analytics'], ['controls', 'Controls'], ['history', 'History']];
  return { e, html: `${chips}<nav class="drawer-tabs-v7" role="tablist">${tabs.map((t) => `<button type="button" role="tab" aria-selected="${PL.dp.tab === t[0]}" class="${PL.dp.tab === t[0] ? 'active' : ''}" data-pl="dept-tab" data-tab="${t[0]}">${t[1]}</button>`).join('')}</nav>${tabs.map((t) => `<div class="drawer-panel-v7 ${PL.dp.tab === t[0] ? 'active' : ''}" data-dp-panel="${t[0]}">${panels[t[0]]}</div>`).join('')}` };
};
PL.dpDrawer = () => {
  const id = PL.dp.openId; const w = PL.dpWorkspace(id); const el = document.querySelector('#drawer'); if (!el) return;
  const edit = PL.dpCanWrite() && PL.dept(id) ? PL.btn('Edit department', 'dept-edit', '', '', `data-id="${h(id)}"`) : '';
  el.innerHTML = `<div class="drawer-head"><div><h2>Department Performance Workspace</h2><p>Scorecard, capacity, review completion, projects and risks</p></div><button class="close-x" data-action="close-overlays" aria-label="Close">${PL.icon('x')}</button></div><div class="drawer-body dp-drawer">${w.html}<div class="actions dp-actions"><button class="btn" data-action="close-overlays" type="button">Close</button>${edit}${PL.btn('Open full workspace', 'dept-full', 'primary', '', `data-id="${h(id)}"`)}</div></div>`;
  el.classList.add('on'); document.querySelector('#scrim').classList.add('on');
  if (w.e.state === 'loading' && w.e.pending) w.e.pending.then(() => { if (PL.dp.openId === id && el.classList.contains('on')) PL.dpDrawer(); });
};
PL.dpFull = (id) => {
  PL.dp.openId = id; const w = PL.dpWorkspace(id, true); const u = PL.dept(id);
  const actions = u && PL.dpCanWrite() ? PL.btn('Edit department', 'dept-edit', 'primary', '', `data-id="${h(id)}"`) : '';
  return `<div class="page dp-full">${dpNoExport}<button class="v20-back" data-pl="dept-back" type="button">← Return to Departments</button>${PL.head('Business unit', u ? u.name : 'Department', 'Scorecard, capacity, review completion, projects and risks', actions)}<div class="dp-sheet">${w.html}</div></div>`;
};
PL.actions['dept-open'] = (el) => { closeOverlays(); PL.dp.openId = el.dataset.id; PL.dp.tab = 'summary'; delete PL.cache[`dept:${el.dataset.id}`]; PL.dpDrawer(); };
PL.actions['dept-tab'] = (el) => {
  PL.dp.tab = el.dataset.tab; const root = el.closest('#drawer') || document.querySelector('#workspace');
  root.querySelectorAll('[role="tab"]').forEach((b) => { const on = b.dataset.tab === PL.dp.tab; b.classList.toggle('active', on); b.setAttribute('aria-selected', String(on)); });
  root.querySelectorAll('[data-dp-panel]').forEach((p) => p.classList.toggle('active', p.dataset.dpPanel === PL.dp.tab));
};
const dpNav = (id) => { PL.gkUrl.set({ department: id }, { keep: false, push: true }); PL.redraw(); const w = document.querySelector('#workspace'); if (w) w.scrollTop = 0; };
PL.actions['dept-full'] = (el) => { closeOverlays(); dpNav(el.dataset.id); };
PL.actions['dept-back'] = () => dpNav('');
if (!window.__DP_HOOKS__) {
  window.__DP_HOOKS__ = true;
  window.addEventListener('popstate', () => { if (state.page === 'departments') setTimeout(() => window.PerfLive.redraw(), 0); });
  window.addEventListener('click', (ev) => { if (ev.target && ev.target.closest && ev.target.closest('#nav [data-page="departments"]') && window.PerfLive.dpId()) window.PerfLive.actions['dept-back'](); }, true);
  window.addEventListener('keydown', (ev) => { const t = ev.target; if ((ev.key === 'Enter' || ev.key === ' ') && t && t.matches && t.matches('[data-pl^="dept-"][tabindex]')) { ev.preventDefault(); t.dispatchEvent(new MouseEvent('click', { bubbles: true })); } });
}

// ------------------------------------------------------------------------------------------------ create, edit, export
PL.DP_LEADER_HINT = 'A new leader is moved into this department as its Head when you save, and leaves their current department. The previous head stays on as a member.';
/** Once someone is picked, name them and where they move from. */
PL.dpLeaderNote = (d) => {
  const hidden = document.querySelector('#plForm input[name="headUserId"]'); const field = hidden && hidden.closest('.field'); const note = field && field.querySelector('small'); if (!note) return;
  const show = () => {
    const u = hidden.value && (!d || hidden.value !== d.leaderId) && PL.staff().find((x) => x.id === hidden.value);
    const target = (d && d.name) || 'the new department';
    note.textContent = u ? `Saving moves ${u.name || PL.person(u)}${u.department && u.department !== (d && d.name) ? ` out of ${u.department}` : ''} into ${target} as its Head.${d && d.leaderName ? ` ${d.leaderName} stays on as a member.` : ''}` : PL.DP_LEADER_HINT;
  };
  field.addEventListener('click', show); field.addEventListener('input', show);
};
PL.deptFields = (d) => [
  { k: 'name', label: 'Department name', required: true, maxlength: 120, span2: true },
  { k: 'headUserId', label: 'Department leader', type: 'user', hint: PL.DP_LEADER_HINT },
  { k: 'parentId', label: 'Parent unit', type: 'select', options: ((PL.cache.departments && PL.cache.departments.data) || []).filter((x) => x.isActive && (!d || x.id !== d.id)).map((x) => ({ value: x.id, label: x.name })) },
  { k: 'status', label: 'Status', type: 'select', blank: false, options: ['Active', 'Inactive'] },
  { k: 'branch', label: 'Branch or location', maxlength: 120 },
  { k: 'description', label: 'Purpose', type: 'textarea', maxlength: 2000, span2: true },
];
const dpBody = (v) => { const { status, ...rest } = v; return { ...rest, isActive: status !== 'Inactive', parentId: v.parentId || null, headUserId: v.headUserId || undefined }; };
PL.actions['dept-new'] = () => { closeOverlays(); PL.form({ title: 'New department', sub: 'Adds a business unit to the organisation.', fields: PL.deptFields(), initial: { status: 'Active' }, submitLabel: 'Create department', doneTitle: 'Department created',
  onSubmit: async (v) => { await PL.post('/performance/org/departments', dpBody(v)); return `${v.name} is now in the directory.`; } }); PL.dpLeaderNote(); };
PL.actions['dept-edit'] = (el) => {
  const d = PL.dept(el.dataset.id); if (!d) return; closeOverlays();
  const people = d.employeeCount && d.isActive ? [{ k: 'confirmWithPeople', label: `If set to Inactive, deactivate even though ${d.employeeCount} active people are assigned`, type: 'checkbox', span2: true }] : [];
  PL.form({ title: 'Edit department', sub: d.name, fields: [...PL.deptFields(d), ...people], initial: { ...d, headUserId: d.leaderId, status: d.isActive ? 'Active' : 'Inactive' }, submitLabel: 'Save changes', doneTitle: 'Department updated',
    onSubmit: async (v) => { const body = dpBody(v); if (body.headUserId === d.leaderId) delete body.headUserId; await PL.put(`/performance/org/departments/${d.id}`, body); return `${v.name} was updated.`; } });
  PL.dpLeaderNote(d);
};
PL.actions['dept-export'] = () => modal('Export directory', `${dpPlural(PL.dpShown(PL.cache.departments.data).length, 'unit')} on screen`, `<div class="v20-toolbar">${[['pdf', 'PDF'], ['excel', 'Excel'], ['csv', 'CSV']].map((k) => `<button class="btn" type="button" data-pl="dept-export-run" data-kind="${k[0]}">${k[1]}</button>`).join('')}</div>`, '<button class="btn" data-action="close-overlays" type="button">Close</button>', '');
PL.actions['dept-export-run'] = (el) => {
  const rows = PL.dpShown(PL.cache.departments.data); closeOverlays();
  PL.gkEmit(el.dataset.kind, { title: 'Departments & Business Units', subtitle: dpPlural(rows.length, 'unit'), filename: 'performance-departments',
    meta: [['Records', String(rows.length)], ['Organisation', PL.brand().org], ['Exported by', PL.me().name || '—'], ['Exported on', PL.fmtDateTime(new Date())]],
    columns: ['Department', 'Parent unit', 'Leader', 'Status', 'Employees', 'Score', 'Capacity', 'Active KPIs', 'Active projects', 'Scorecard', 'Exceptions'],
    rows: rows.map((d) => [d.name, (d.parentId && PL.dept(d.parentId) && PL.dept(d.parentId).name) || '—', d.leaderName || '—', d.isActive ? d.status : 'Inactive', String(d.employeeCount), PL.dpPct(d.scorePct), PL.dpPct(d.capacityUsedPct), String(d.kpiCount), String(d.activeProjects), d.departmentScorecard ? 'Submitted' : 'Not submitted', String(d.openCorrectiveActions + d.openAlerts)]) });
};

/* Reporting lines (UAT PM-01-002/003): who reports to whom, editable per person. */
PL.actions['org-edit'] = (el) => {
  const deps = (PL.cache.departments && PL.cache.departments.data) || [];
  PL.form({ title: 'Reporting line', sub: el.dataset.name, fields: [{ k: 'reportingManagerId', label: 'Reports to', type: 'user' }, { k: 'departmentId', label: 'Department', type: 'select', options: deps.filter((d) => d.isActive).map((d) => ({ value: d.id, label: d.name })) }, { k: 'departmentRole', label: 'Role in department', type: 'select', options: [{ value: 'HEAD', label: 'Head' }, { value: 'MANAGER', label: 'Manager' }, { value: 'MEMBER', label: 'Member' }] }],
    initial: { reportingManagerId: el.dataset.mgr, departmentId: el.dataset.dept, departmentRole: el.dataset.role }, submitLabel: 'Save', doneTitle: 'Reporting line saved', after: () => { PL.invalidate('departments', 'dept:' + PL.dp.openId); PL.redraw(); },
    onSubmit: async (v) => { await PL.put(`/performance/org/people/${el.dataset.id}/reporting`, { reportingManagerId: v.reportingManagerId || null, departmentId: v.departmentId || null, departmentRole: v.departmentRole || 'MEMBER' }); return 'Saved.'; } });
};

PL.actions['org-profile'] = async (el) => {
  let p; try { p = await PL.get(`/performance/org/people/${encodeURIComponent(el.dataset.id)}`); } catch (e) { toast('Profile not available', PL.msg(e)); return; }
  const line = (x) => `<div class="list-row"><div class="list-main"><strong>${h(x.name)}</strong><span>${h([x.jobTitle || x.role, x.departmentName].filter(Boolean).join(' · '))}</span></div></div>`;
  const chain = (p.chain || []).length ? `<div class="list">${p.chain.map(line).join('')}</div>` : PL.empty('Reports to no one.');
  const reps = (p.directReports || []).length ? `<div class="list">${p.directReports.map(line).join('')}</div>` : PL.empty('No direct reports.');
  const stat = (l, v) => `<div class="metric-box"><span>${h(l)}</span><strong>${h(v)}</strong></div>`;
  const body = `<div class="metric-pair">${stat('Department', p.departmentName || '-')}${stat('Reports to', (p.chain && p.chain[0] && p.chain[0].name) || '-')}${stat('Head of department', (p.departmentHead && p.departmentHead.name) || '-')}${stat('Direct reports', String((p.directReports || []).length))}</div><h4 style="margin:12px 0 6px">Reporting line (up)</h4>${chain}<h4 style="margin:12px 0 6px">Direct reports</h4>${reps}`;
  modal(p.name, [p.jobTitle || p.role, p.departmentName].filter(Boolean).join(' · '), body, `<button class="btn" data-action="close-overlays" type="button">Close</button>`, 'xl');
};

PL.actions['org-assign'] = () => {
  const deps = (PL.cache.departments && PL.cache.departments.data) || [];
  PL.form({ title: 'Assign reporting line', sub: 'Puts a person under a manager and in a department.', fields: [{ k: 'personId', label: 'Person', type: 'user', required: true }, { k: 'reportingManagerId', label: 'Reports to', type: 'user', required: true }, { k: 'departmentId', label: 'Department', type: 'select', options: deps.filter((d) => d.isActive).map((d) => ({ value: d.id, label: d.name })) }, { k: 'departmentRole', label: 'Role in department', type: 'select', options: [{ value: 'HEAD', label: 'Head' }, { value: 'MANAGER', label: 'Manager' }, { value: 'MEMBER', label: 'Member' }] }],
    submitLabel: 'Save', doneTitle: 'Reporting line saved', after: () => { PL.invalidate('departments', 'dept:' + PL.dp.openId); PL.redraw(); },
    onSubmit: async (v) => { await PL.put(`/performance/org/people/${v.personId}/reporting`, { reportingManagerId: v.reportingManagerId, departmentId: v.departmentId || null, departmentRole: v.departmentRole || 'MEMBER' }); return 'Saved.'; } });
};
