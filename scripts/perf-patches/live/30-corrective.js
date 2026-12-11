/* Corrective Actions: /performance/corrective-actions (list, create, PATCH with controlled transitions, history). */
PL.CA_STATUS = { open: 'Open', in_progress: 'In progress', blocked: 'Blocked', closed: 'Closed' };
PL.CA_SEV = { low: 'Low', medium: 'Medium', high: 'High', critical: 'Critical' };
PL.CA_ROOT = ['Process gap', 'People or capacity', 'Tools or systems', 'Data quality', 'Third party or vendor', 'Governance or policy', 'External or market', 'Other'];
PL.CA_NEXT = { open: ['in_progress', 'blocked', 'closed'], in_progress: ['blocked', 'closed'], blocked: ['in_progress', 'closed'], closed: ['open'] };
PL.caLoad = () => PL.res('corrective', async () => {
  const [actions, departments] = await Promise.all([PL.get('/performance/corrective-actions'), PL.get('/departments').catch(() => [])]);
  return { actions: Array.isArray(actions) ? actions : [], departments: Array.isArray(departments) ? departments : [] };
});
PL.ca = (id) => { const e = PL.cache.corrective; return e && e.data ? e.data.actions.find((a) => a.id === id) : null; };
PL.caOwner = (a) => (a.owner ? PL.person(a.owner) : 'Unassigned');
PL.caSevTone = (s) => (s === 'critical' || s === 'high' ? 'red' : s === 'medium' ? 'amber' : '');

PL.pages.corrective = () => {
  const e = PL.caLoad();
  const head = PL.head('Performance recovery', 'Corrective Actions', 'Enterprise recovery workspace for underperforming KPIs, missed objectives, audit findings and governance exceptions.',
    `${PL.btn('Export register', 'ca-export', '', 'download', e.state === 'ok' && e.data.actions.length ? '' : 'disabled')}${PL.btn('Log action', 'ca-new', 'primary', 'plus')}`);
  const gate = PL.gate(e, { key: 'corrective', errorTitle: 'Corrective actions could not be loaded' });
  if (gate) return `<div class="page">${head}${gate}</div>`;
  const { actions, departments } = e.data;
  // ?action=<id> (Document Vault "Open source record"): open that record once, then drop it from the address
  const want = new URLSearchParams(window.location.search).get('action');
  if (want) {
    const u = new URL(window.location.href); u.searchParams.delete('action'); window.history.replaceState(window.history.state, '', u.pathname + u.search);
    setTimeout(() => { if (PL.ca(want)) PL.caDetail(want); else toast('Record not available', 'This corrective action was removed or is outside what your role can see.'); }, 0);
  }
  const open = actions.filter((a) => a.status !== 'closed');
  const closed = actions.filter((a) => a.status === 'closed' && a.closedAt);
  const days = closed.map((a) => (new Date(a.closedAt) - new Date(a.createdAt)) / 86400000);
  const overdue = open.filter((a) => a.isOverdue);
  const tiles = PL.tiles([
    ['Open actions', String(open.length), open.length ? `${actions.filter((a) => a.status === 'blocked').length} blocked` : 'None open'],
    ['Overdue', String(overdue.length), 'Past target date'],
    ['High severity', String(open.filter((a) => a.severity === 'high' || a.severity === 'critical').length), 'Open, high and critical'],
    ['Closed', String(actions.filter((a) => a.status === 'closed').length), 'Total closed to date'],
    ['Avg. resolution', days.length ? `${PL.num(days.reduce((a, b) => a + b, 0) / days.length, 1)} days` : '—', days.length ? `across ${days.length} closed action${days.length === 1 ? '' : 's'}` : 'No action closed yet'],
  ], 5);
  const owners = [...new Map(actions.filter((a) => a.owner).map((a) => [a.owner.id, PL.person(a.owner)])).entries()].map(([value, label]) => ({ value, label }));
  const list = PL.listHtml({
    key: 'corrective', rows: actions, placeholder: 'Search reference, action, trigger or owner', exportName: 'corrective-actions', empty: 'No corrective actions yet. Use “Log action” to raise the first one.',
    search: (a) => `${a.reference} ${a.title} ${a.trigger || ''} ${PL.caOwner(a)} ${a.rootCause || ''}`,
    filters: [
      { k: 'status', label: 'Status', get: (a) => a.status, options: Object.entries(PL.CA_STATUS).map(([value, label]) => ({ value, label })) },
      { k: 'severity', label: 'Severity', get: (a) => a.severity, options: Object.entries(PL.CA_SEV).map(([value, label]) => ({ value, label })) },
      { k: 'owner', label: 'Owner', get: (a) => (a.owner ? a.owner.id : ''), options: owners },
      { k: 'department', label: 'Department', get: (a) => (a.department ? a.department.id : ''), options: departments.filter((d) => actions.some((a) => a.department && a.department.id === d.id)).map((d) => ({ value: d.id, label: d.name })) },
      { k: 'overdue', label: 'Timing', get: (a) => (a.isOverdue ? 'overdue' : 'ontime'), options: [{ value: 'overdue', label: 'Overdue only' }, { value: 'ontime', label: 'Not overdue' }] },
    ],
    sorts: [{ k: 'newest', label: 'Newest', get: (a) => a.createdAt, dir: 'desc' }, { k: 'target', label: 'Target date', get: (a) => a.targetDate || '9999', dir: 'asc' }, { k: 'severity', label: 'Severity', get: (a) => ['low', 'medium', 'high', 'critical'].indexOf(a.severity), dir: 'desc' }, { k: 'progress', label: 'Progress', get: (a) => (a.progress == null ? -1 : a.progress), dir: 'asc' }],
    rowAttrs: (a) => `data-pl="ca-open" data-id="${h(a.id)}" style="cursor:pointer"`,
    cols: [
      { label: 'ID', get: (a) => a.reference, nowrap: true },
      { label: 'Corrective action', get: (a) => a.title, html: (a) => `<strong>${h(a.title)}</strong>${a.department ? `<div class="muted pl-sub">${h(a.department.name)}</div>` : ''}` },
      { label: 'Trigger', get: (a) => a.trigger || '—' },
      { label: 'Owner', get: (a) => PL.caOwner(a) },
      { label: 'Severity', get: (a) => PL.CA_SEV[a.severity] || a.severity, html: (a) => PL.badge(PL.CA_SEV[a.severity] || a.severity, PL.caSevTone(a.severity)) },
      { label: 'Progress', get: (a) => (a.progress == null ? '—' : `${a.progress}%`), html: (a) => (a.progress == null ? '<span class="muted">Not reported</span>' : `${PL.bar(a.progress)}<small>${a.progress}%</small>`) },
      { label: 'Target', get: (a) => PL.fmtDate(a.targetDate), html: (a) => `${h(PL.fmtDate(a.targetDate))}${a.isOverdue ? ' <span class="badge red">Overdue</span>' : ''}`, nowrap: true },
      { label: 'Status', get: (a) => PL.CA_STATUS[a.status] || a.status, html: (a) => PL.badge(PL.CA_STATUS[a.status] || a.status, a.status === 'closed' ? 'green' : a.status === 'blocked' ? 'red' : a.status === 'in_progress' ? 'amber' : '') },
    ],
  });
  // recovery trend: open, opened and closed per month, from the actions' own dates
  const months = []; const now = new Date();
  for (let i = 5; i >= 0; i--) { const d = new Date(now.getFullYear(), now.getMonth() - i, 1); months.push({ label: d.toLocaleDateString('en-GB', { month: 'short' }), start: d, end: new Date(d.getFullYear(), d.getMonth() + 1, 1) }); }
  const series = months.map((m) => ({ label: m.label, opened: actions.filter((a) => new Date(a.createdAt) >= m.start && new Date(a.createdAt) < m.end).length, closed: actions.filter((a) => a.closedAt && new Date(a.closedAt) >= m.start && new Date(a.closedAt) < m.end).length, open: actions.filter((a) => new Date(a.createdAt) < m.end && (!a.closedAt || new Date(a.closedAt) >= m.end)).length }));
  const peak = Math.max(1, ...series.map((s) => Math.max(s.opened, s.closed, s.open)));
  const trend = actions.length ? `<div class="bars">${series.map((s) => `<div class="bar-row"><span>${h(s.label)}</span><div class="bar-track" title="${s.open} open at month end"><div class="bar-fill" style="width:${(s.open / peak) * 100}%"></div></div><strong>${s.open}</strong></div><div class="tiny muted" style="margin:-6px 0 4px 0">Opened ${s.opened} · Closed ${s.closed}</div>`).join('')}</div>` : PL.empty('Nothing to chart yet.');
  const causes = {}; actions.filter((a) => a.rootCause).forEach((a) => { causes[a.rootCause] = (causes[a.rootCause] || 0) + 1; });
  const causeRows = Object.entries(causes).sort((a, b) => b[1] - a[1]); const causeMax = causeRows.length ? causeRows[0][1] : 1;
  const rc = causeRows.length ? `<div class="bars">${causeRows.map(([k, n]) => `<div class="bar-row"><span>${h(k)}</span><div class="bar-track"><div class="bar-fill" style="width:${(n / causeMax) * 100}%"></div></div><strong>${n}</strong></div>`).join('')}</div>` : PL.empty(actions.length ? 'No action has a root cause recorded yet. It is captured when an action is closed.' : 'Nothing to analyse yet.');
  const blocked = open.filter((a) => a.status === 'blocked');
  const insights = `<div class="list">
    <div class="list-row"><div class="list-main"><strong>${overdue.length} overdue</strong><span>${overdue.length ? overdue.slice(0, 3).map((a) => `${a.reference} (${PL.caOwner(a)})`).join(' · ') : 'No corrective action is past its target date.'}</span></div></div>
    <div class="list-row"><div class="list-main"><strong>${blocked.length} blocked</strong><span>${blocked.length ? blocked.slice(0, 3).map((a) => a.reference).join(' · ') : 'Nothing is waiting on a blocker.'}</span></div></div>
    <div class="list-row"><div class="list-main"><strong>${open.filter((a) => !a.owner).length} without an owner</strong><span>Every open action needs one accountable person.</span></div></div>
  </div>`;
  return `<div class="page">${head}${tiles}${PL.section('Corrective action portfolio', 'Every action, its owner and where it stands', list)}
    <div class="grid two">${PL.section('Recovery trend', 'Open actions at the end of each month', trend)}${PL.section('Root cause concentration', 'Why closed actions were needed', rc)}</div>
    ${PL.section('Executive insights', 'What needs a decision', insights)}</div>`;
};

PL.caFields = (departments) => [
  { k: 'title', label: 'Action', required: true, maxlength: 255, span2: true },
  { k: 'description', label: 'What has to be done', type: 'textarea', maxlength: 4000, span2: true },
  { k: 'trigger', label: 'Trigger (KPI breach, audit finding, review outcome…)', maxlength: 500, span2: true },
  { k: 'ownerId', label: 'Owner', type: 'user', required: true },
  { k: 'departmentId', label: 'Department', type: 'select', options: departments.map((d) => ({ value: d.id, label: d.name })) },
  { k: 'severity', label: 'Severity', type: 'select', required: true, options: Object.entries(PL.CA_SEV).map(([value, label]) => ({ value, label })) },
  { k: 'targetDate', label: 'Target date', type: 'date', required: true },
];
PL.caBody = (v) => ({ title: v.title, description: v.description || null, trigger: v.trigger || null, ownerId: v.ownerId || null, departmentId: v.departmentId || null, severity: v.severity, targetDate: v.targetDate || null });
PL.actions['ca-new'] = () => {
  const e = PL.cache.corrective; const deps = e && e.data ? e.data.departments : [];
  PL.form({ title: 'Log corrective action', sub: 'Raises an action with one accountable owner and a target date.', fields: PL.caFields(deps), initial: { severity: 'medium' }, submitLabel: 'Log action', doneTitle: 'Action logged',
    validate: (v) => (v.targetDate && v.targetDate < PL.isoDay(new Date()) ? 'The target date cannot be in the past.' : ''),
    onSubmit: async (v) => { const r = await PL.post('/performance/corrective-actions', PL.caBody(v)); return `${r.reference} was raised.`; } });
};
PL.actions['ca-export'] = () => PL.actions['list-export']({ dataset: { key: 'corrective' } });

PL.caDetail = (id) => {
  const a = PL.ca(id); if (!a) return;
  const ev = PL.res('corrective:ev:' + id, () => PL.get(`/performance/corrective-actions/${id}/events`));
  if (ev.state === 'loading' && ev.pending) ev.pending.then(() => { if (PL.caOpenId === id && document.querySelector('.modal') && !document.getElementById('plForm')) PL.caDetail(id); });
  const next = PL.CA_NEXT[a.status] || [];
  const btnFor = { in_progress: a.status === 'blocked' ? ['Resume work', 'ca-resume'] : ['Start work', 'ca-start'], blocked: ['Mark blocked', 'ca-block'], closed: ['Close action', 'ca-close'], open: ['Reopen', 'ca-reopen'] };
  const foot = `<button class="btn" data-action="close-overlays" type="button">Close</button>${a.status === 'closed' ? '' : PL.btn('Edit', 'ca-edit', '', '', `data-id="${h(a.id)}"`)}${a.status === 'closed' ? '' : PL.btn('Update progress', 'ca-progress', '', '', `data-id="${h(a.id)}"`)}${next.map((n) => PL.btn(btnFor[n][0], btnFor[n][1], n === 'closed' ? 'primary' : '', '', `data-id="${h(a.id)}"`)).join('')}${PL.btn('Delete', 'ca-delete', 'danger', '', `data-id="${h(a.id)}"`)}`;
  const stat = (l, v) => `<div class="metric-box"><span>${h(l)}</span><strong style="font-size:14px">${v}</strong></div>`;
  const timeline = ev.state !== 'ok' ? PL.gate(ev, { key: 'corrective:ev:' + id }) || '' : (ev.data.length ? `<div class="list">${ev.data.map((x) => `<div class="list-row"><div class="list-main"><strong>${x.eventType === 'created' ? `Logged as ${h(PL.CA_STATUS[x.toStatus] || x.toStatus || 'open')}` : x.toStatus && x.toStatus !== x.fromStatus ? `${h(PL.CA_STATUS[x.fromStatus] || x.fromStatus || '—')} → ${h(PL.CA_STATUS[x.toStatus] || x.toStatus)}` : h(PL.label(x.eventType))}${x.progress != null ? ` · ${x.progress}%` : ''}</strong><span>${h(PL.fmtDateTime(x.createdAt))}${x.actorName ? ` · ${h(x.actorName)}` : ''}${x.note ? ` · ${h(x.note)}` : ''}</span></div></div>`).join('')}</div>` : PL.empty('No history recorded yet.'));
  const body = `<div class="metric-pair">${stat('Status', h(PL.CA_STATUS[a.status] || a.status))}${stat('Severity', h(PL.CA_SEV[a.severity] || a.severity))}${stat('Owner', h(PL.caOwner(a)))}${stat('Department', h(a.department ? a.department.name : '—'))}${stat('Target date', h(PL.fmtDate(a.targetDate)) + (a.isOverdue ? ' (overdue)' : ''))}${stat('Progress', a.progress == null ? 'Not reported' : a.progress + '%')}</div>
    ${a.description ? `<p style="margin:12px 0 0">${h(a.description)}</p>` : ''}${a.trigger ? `<p class="muted" style="margin:8px 0 0">Trigger: ${h(a.trigger)}</p>` : ''}
    ${a.status === 'closed' ? `<div class="notice" style="margin-top:12px"><div><strong>Resolved · ${h(a.rootCause || '')}</strong><p>${h(a.resolutionNotes || '')}</p></div></div>` : ''}
    <div class="divider"></div><h4 style="margin:0 0 8px">History</h4>${timeline}`;
  modal(`${a.reference} · ${a.title}`, `Logged ${PL.fmtDate(a.createdAt)}${a.createdBy ? ' by ' + PL.person(a.createdBy) : ''}`, body, foot, 'xl');
  PL.caOpenId = id;
};
PL.actions['ca-open'] = (el) => PL.caDetail(el.dataset.id);
PL.caReopen = () => () => { if (PL.caOpenId) PL.caDetail(PL.caOpenId); };
PL.caPatch = (id, body) => PL.patch(`/performance/corrective-actions/${id}`, body);
PL.actions['ca-edit'] = (el) => {
  const a = PL.ca(el.dataset.id); if (!a) return; const deps = PL.cache.corrective.data.departments;
  PL.form({ title: 'Edit corrective action', sub: a.reference, fields: PL.caFields(deps), initial: { ...a, ownerId: a.ownerId, targetDate: PL.isoDay(a.targetDate) }, submitLabel: 'Save changes', doneTitle: 'Action updated', after: PL.caReopen(),
    onSubmit: async (v) => { await PL.caPatch(a.id, PL.caBody(v)); return `${a.reference} was updated.`; } });
};
PL.actions['ca-progress'] = (el) => {
  const a = PL.ca(el.dataset.id); if (!a) return;
  PL.form({ title: 'Update progress', sub: `${a.reference} · ${a.title}`, fields: [{ k: 'progress', label: 'Progress (%)', type: 'number', min: 0, max: 99, step: 1, required: true }, { k: 'note', label: 'What changed', type: 'textarea', span2: true, maxlength: 1000 }], initial: { progress: a.progress == null ? 0 : a.progress }, submitLabel: 'Save progress', doneTitle: 'Progress updated', after: PL.caReopen(),
    validate: (v) => (Number(v.progress) < 0 || Number(v.progress) > 99 ? 'Progress is between 0 and 99. Close the action to reach 100.' : ''),
    onSubmit: async (v) => { await PL.caPatch(a.id, { progress: Number(v.progress), note: v.note || null }); return `${a.reference} is at ${v.progress}%.`; } });
};
PL.caMove = (label, status, fields, extra) => (el) => {
  const a = PL.ca(el.dataset.id); if (!a) return;
  PL.form({ title: label, sub: `${a.reference} · ${a.title}`, fields, initial: { rootCause: a.rootCause || '', resolutionNotes: a.resolutionNotes || '' }, submitLabel: label, doneTitle: label === 'Close action' ? 'Action closed' : 'Status changed', after: PL.caReopen(),
    onSubmit: async (v) => { await PL.caPatch(a.id, { status, note: v.note || null, ...(extra ? extra(v) : {}) }); return `${a.reference} is now ${PL.CA_STATUS[status].toLowerCase()}.`; } });
};
PL.actions['ca-start'] = PL.caMove('Start work', 'in_progress', [{ k: 'note', label: 'Note', type: 'textarea', span2: true, maxlength: 1000 }]);
PL.actions['ca-resume'] = PL.caMove('Resume work', 'in_progress', [{ k: 'note', label: 'What cleared the blocker', type: 'textarea', span2: true, maxlength: 1000 }]);
PL.actions['ca-block'] = PL.caMove('Mark blocked', 'blocked', [{ k: 'note', label: 'What is blocking it', type: 'textarea', required: true, span2: true, maxlength: 1000 }]);
PL.actions['ca-reopen'] = PL.caMove('Reopen', 'open', [{ k: 'note', label: 'Why it is being reopened', type: 'textarea', required: true, span2: true, maxlength: 1000 }]);
PL.actions['ca-close'] = PL.caMove('Close action', 'closed', [{ k: 'rootCause', label: 'Root cause', type: 'select', required: true, options: PL.CA_ROOT }, { k: 'resolutionNotes', label: 'How it was resolved', type: 'textarea', required: true, span2: true, maxlength: 2000 }, { k: 'note', label: 'Closing note', type: 'textarea', span2: true, maxlength: 1000 }], (v) => ({ rootCause: v.rootCause, resolutionNotes: v.resolutionNotes }));
PL.actions['ca-delete'] = (el) => {
  const a = PL.ca(el.dataset.id); if (!a) return;
  PL.confirm({ title: 'Delete corrective action', sub: `${a.reference} · ${a.title}`, confirmLabel: 'Delete action', danger: true, body: 'The action and its history are removed from the register.', doneTitle: 'Action deleted',
    onConfirm: async () => { await PL.del(`/performance/corrective-actions/${a.id}`); return `${a.reference} was deleted.`; } });
};
