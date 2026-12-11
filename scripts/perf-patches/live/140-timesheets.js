/* ===================================================================================================================
 * Timesheets (/performance/timesheets): the original's week grid, entries, allocation and approval views over
 * /accounting/timesheets/view/:weekEnding (one read model, so grid, ledger, allocation and tiles always agree) and the
 * shared server-side task timer (/performance/task-control/timer).
 * =================================================================================================================== */
const TS = '/accounting/timesheets';
const tsZone = 'Africa/Harare';
const tsDate = (day, o) => new Date(day + 'T00:00:00Z').toLocaleDateString('en-GB', Object.assign({ timeZone: 'UTC' }, o || { day: 'numeric', month: 'short', year: 'numeric' }));
const tsAdd = (day, n) => new Date(Date.parse(day + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const tsToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: tsZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const tsWeekOf = (day) => tsAdd(day, (7 - new Date(day + 'T00:00:00Z').getUTCDay()) % 7);
const tsWhen = (at) => new Date(at).toLocaleString('en-GB', { timeZone: tsZone, day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
const tsR = (v) => Math.round(v * 100) / 100;
const tsH = (v, d = 1) => `${Number(v || 0).toFixed(Math.abs(v * 10 - Math.round(v * 10)) > 1e-6 ? 2 : d)}h`;
const tsRange = (v) => { const a = v.weekStart; const b = v.weekEnding; return a.slice(0, 7) === b.slice(0, 7) ? `${Number(a.slice(8))}–${tsDate(b)}` : `${tsDate(a, { day: 'numeric', month: 'short' })} – ${tsDate(b)}`; };

PL.tsState = () => {
  const s = (PL.ui.ts = PL.ui.ts || { week: tsWeekOf(tsToday()), user: '', dirty: {}, page: 1, qpage: 1, url: null });
  if (/\/timesheets/.test(location.pathname) && location.search !== s.url) {
    s.url = location.search; const q = new URLSearchParams(location.search);
    if (q.get('week') && /^\d{4}-\d{2}-\d{2}$/.test(q.get('week'))) s.week = tsWeekOf(q.get('week'));
    s.user = q.get('user') || '';
  }
  return s;
};
const tsKey = (s) => `ts-view:${s.week}:${s.user || 'me'}`;
PL.tsView = () => { const s = PL.tsState(); const week = s.week; const user = s.user; return PL.res(tsKey(s), async () => { const v = await PL.get(`${TS}/view/${week}${user ? `?userId=${encodeURIComponent(user)}` : ''}`); v.clockOffset = Date.parse(v.timer.serverNow) - Date.now(); return v; }); };
PL.tsData = () => { const e = PL.cache[tsKey(PL.tsState())]; return e && e.data; };
/** Re-read every timesheet load without a loading flash. */
PL.tsRefresh = async () => {
  await Promise.all(Object.keys(PL.cache).filter((k) => k.startsWith('ts-')).map(async (k) => {
    const e = PL.cache[k];
    if (k.startsWith('ts-view:') && k !== tsKey(PL.tsState())) { delete PL.cache[k]; return; }
    try { e.data = await e.fetcher(); e.state = 'ok'; e.error = null; } catch (err) { if (!e.data) { e.state = 'error'; e.error = PL.msg(err); } }
  }));
  PL.redraw();
};

// ------------------------------------------------------------------------------------------------ the week as shown (saved lines plus unsaved cells)
const tsDirty = () => { const s = PL.tsState(); return s.user ? {} : (s.dirty[s.week] = s.dirty[s.week] || {}); };
const tsDirtyCount = () => Object.values((PL.ui.ts && PL.ui.ts.dirty) || {}).reduce((a, d) => a + Object.keys(d).length, 0);
const tsRows = (v) => {
  const rows = new Map();
  const add = (projectId, taskId, projectName, taskTitle, goalLinked) => { const k = `${projectId || ''}|${taskId || ''}`; if (!rows.has(k)) rows.set(k, { k, projectId, taskId: taskId || '', projectName, taskTitle, goalLinked }); };
  v.lines.forEach((l) => add(l.projectId, l.taskId, l.projectName, l.taskTitle, l.goalLinked));
  const o = PL.cache['ts-options'] && PL.cache['ts-options'].data;
  if (v.permissions.edit && o) o.tasks.filter((t) => t.projectId && !t.completed).slice(0, Math.max(0, 8 - rows.size)).forEach((t) => add(t.projectId, t.id, t.projectName, t.title, t.goalLinked));
  return [...rows.values()].sort((a, b) => a.projectName.localeCompare(b.projectName) || a.taskTitle.localeCompare(b.taskTitle));
};
const tsModel = (v) => {
  const dirty = tsDirty();
  const rows = tsRows(v).map((r) => {
    const cells = v.days.map((day) => {
      const here = v.lines.filter((l) => `${l.projectId || ''}|${l.taskId || ''}` === r.k && l.date === day);
      const saved = tsR(here.reduce((a, l) => a + l.hours, 0));
      const key = `${r.k}|${day}`;
      const fixed = tsR(here.filter((l) => !(l.kind === 'sheet' && l.source === 'Manual')).reduce((a, l) => a + l.hours, 0));
      return { day, key, saved, fixed, billable: here.some((l) => l.billable), value: key in dirty ? dirty[key] : saved };
    });
    return Object.assign({}, r, { cells, total: tsR(cells.reduce((a, c) => a + c.value, 0)) });
  });
  const byDay = v.days.map((_, i) => tsR(rows.reduce((a, r) => a + r.cells[i].value, 0)));
  const total = tsR(byDay.reduce((a, b) => a + b, 0));
  const goal = tsR(rows.reduce((a, r) => a + r.cells.reduce((x, c) => x + (r.goalLinked || c.billable ? c.value : 0), 0), 0));
  const projects = {}; rows.forEach((r) => { if (r.total) projects[r.projectName] = tsR((projects[r.projectName] || 0) + r.total); });
  return { rows, byDay, total, goal, projects, expected: v.totals.expected };
};

// ------------------------------------------------------------------------------------------------ page
const tsTiles = (v, m) => {
  const tile = (id, label, value, sub, tone) => `<div class="kpi v11-kpi" data-ts-tile="${id}" data-pl="ts-tile" tabindex="0"><span class="v11-kpi-label">${h(label)}</span><div class="v11-kpi-main"><strong>${h(value)}</strong><i${tone ? ` style="background:${tone}"` : ''}></i></div><span class="v11-kpi-sub">${h(sub)}</span></div>`;
  const t = v.timer;
  return `<div class="kpis">${tile('logged', 'Logged', tsH(m.total), 'Current captured time')}${tile('expected', 'Expected', `${m.expected}h`, `${Math.round((m.total / m.expected) * 100)}% captured`)}${tile('billable', 'Billable', tsH(m.goal), 'Goal-linked work')}${tile('overtime', 'Overtime', tsH(Math.max(0, m.total - m.expected)), 'Policy threshold', m.total > m.expected ? '#d97706' : '')}${tile('status', 'Submission', v.statusLabel, 'Manager approval workflow', v.status === 'RETURNED' ? '#dc2626' : v.status === 'CLARIFICATION' ? '#d97706' : '')}${tile('timer', 'Timer', v.own ? (t.running ? 'Running' : 'Stopped') : '—', v.own ? (t.running ? t.taskTitle : (PL.tsSelected(v) || { title: 'No task selected' }).title) : 'Own timer only')}</div>`;
};
PL.actions['ts-tile'] = (el) => { const id = el.dataset.tsTile; PL.tabState.timesheets = id === 'status' ? 'audit' : id === 'billable' || id === 'expected' || id === 'overtime' ? 'alloc' : id === 'logged' ? 'entries' : 'grid'; PL.redraw(); };

PL.pages.timesheets = () => {
  const s = PL.tsState(); const e = PL.tsView();
  PL.res('ts-options', () => PL.get(`${TS}/options`));
  const none = '<span data-performance-page-exports="none" hidden></span>';
  const v = e.data;
  const gate = PL.gate(e, { key: tsKey(s), errorTitle: 'Timesheets could not be loaded', loading: 'Loading the week…' });
  if (gate || !v) return `<div class="page">${none}${PL.head('Time & Utilisation', 'Weekly Timesheet', 'Capture project/task hours manually or with the live timer, validate the week and submit it for manager approval.', '')}${gate}${e.state === 'error' && s.user ? PL.btn('Return to my timesheet', 'ts-mine-back', '') : ''}</div>`;
  const m = tsModel(v);
  const p = v.permissions;
  const actions = v.own
    ? `${PL.btn('Copy previous week', 'ts-copy', '', 'history', p.edit ? '' : 'disabled')}${PL.btn('Save draft', 'ts-save', '', 'file', p.edit ? '' : 'disabled')}${PL.btn('Submit for approval', 'ts-submit', 'primary', 'check', p.submit ? '' : 'disabled')}`
    : `${PL.btn('Return to my timesheet', 'ts-mine-back', '')}${p.decide ? `${PL.btn('Request clarification', 'ts-clarify', '', '', `data-id="${h(v.sheet.id)}"`)}${PL.btn('Reject', 'ts-return', '', '', `data-id="${h(v.sheet.id)}"`)}${PL.btn('Approve', 'ts-approve', 'primary', 'check', `data-id="${h(v.sheet.id)}"`)}` : ''}${p.reopen ? PL.btn('Reopen week', 'ts-reopen', '', 'history', `data-id="${h(v.sheet.id)}"`) : ''}`;
  const title = `Weekly Timesheet — ${tsRange(v)}`;
  const head = PL.head('Time & Utilisation', title, 'Capture project/task hours manually or with the live timer, validate the week and submit it for manager approval.', actions);
  const tab = PL.tab('timesheets', 'grid');
  const tabs = `<div class="ts-bar"><div class="v14-time-tabs" role="tablist">${[['grid', 'Week grid'], ['entries', 'Time entries'], ['alloc', 'Allocation & utilisation'], ['audit', 'Approval & audit']].map((t) => `<button type="button" role="tab" aria-selected="${tab === t[0]}" class="${tab === t[0] ? 'active' : ''}" data-pl="tab" data-key="timesheets" data-id="${t[0]}">${t[1]}</button>`).join('')}</div>
    <div class="ts-week"><button type="button" class="btn small" data-pl="ts-prev" aria-label="Previous week">‹</button><input type="date" data-ts-week value="${h(v.weekEnding)}" max="${h(tsWeekOf(tsToday()))}" aria-label="Week ending"><button type="button" class="btn small" data-pl="ts-next" aria-label="Next week"${v.weekEnding >= tsWeekOf(tsToday()) ? ' disabled' : ''}>›</button><button type="button" class="btn small" data-pl="ts-today">This week</button>${PL.btn('Export', 'ts-export', 'small', 'download', 'data-what="week"')}</div></div>`;
  let note = '';
  if (!v.own) note += `<div class="notice ts-note"><div><strong>${h(v.ownerName)} · ${h(v.statusLabel)}</strong><p>Read-only view.${v.sheet && v.sheet.submitReason ? ` Reason for short hours: ${h(v.sheet.submitReason)}` : ''}</p></div></div>`;
  if (v.sheet && (v.status === 'RETURNED' || v.status === 'CLARIFICATION') && v.sheet.comment) note += `<div class="notice ts-note"><div><strong>${h(v.statusLabel)}${v.sheet.decidedBy ? ` by ${h(v.sheet.decidedBy)}` : ''}</strong><p>${h(v.sheet.comment)}</p></div></div>`;
  const n = Object.keys(tsDirty()).length;
  note += `<div class="notice ts-note" data-ts-unsaved${n ? '' : ' hidden'}><div><strong>Unsaved changes</strong><p>Select Save draft to keep them.</p></div><button type="button" class="btn small" data-pl="ts-discard">Discard</button></div>`;
  const body = tab === 'entries' ? PL.tsEntries(v) : tab === 'alloc' ? PL.tsAlloc(v, m) : tab === 'audit' ? PL.tsAudit(v, m) : PL.tsGrid(v, m);
  return `<div class="page ts-page">${none}${head}${tsTiles(v, m)}${tabs}${note}${body}</div>`;
};

// ------------------------------------------------------------------------------------------------ week grid
const tsEntryRow = (l) => `<div class="v12-entry ts-click" data-pl="ts-entry" data-id="${h(l.id)}" tabindex="0"><div><strong>${h(l.taskTitle)}</strong><span>${h(l.startedAt ? tsWhen(l.startedAt) : tsDate(l.date, { day: '2-digit', month: 'short' }))} · ${h(l.projectName)} · ${h(l.source)}</span></div><strong>${Number(l.hours).toFixed(2)}h</strong></div>`;
PL.tsGrid = (v, m) => {
  const head = `<tr><th>Project</th><th>Task</th>${v.days.map((d) => `<th>${h(tsDate(d, { weekday: 'short' }))} ${Number(d.slice(8))}</th>`).join('')}<th>Total</th></tr>`;
  const body = m.rows.length ? m.rows.map((r) => `<tr><td><strong>${h(r.projectName)}</strong></td><td>${h(r.taskTitle)}</td>${r.cells.map((c) => `<td><input type="number" step="0.25" min="0" max="24" inputmode="decimal" value="${c.value ? h(String(c.value)) : ''}" data-ts-cell="${h(c.key)}"${v.permissions.edit && (r.projectId || r.taskId) && c.day <= v.today ? '' : ' disabled'}${c.fixed ? ` title="Includes ${c.fixed}h from the timer or the task page"` : ''} aria-label="${h(r.taskTitle)} ${h(tsDate(c.day, { weekday: 'long', day: 'numeric', month: 'short' }))} hours"></td>`).join('')}<td><strong data-ts-row="${h(r.k)}">${tsH(r.total)}</strong></td></tr>`).join('')
    : `<tr><td colspan="10" class="pl-empty-cell">No time is recorded for this week.${v.permissions.edit ? ' Use Add time to start.' : ''}</td></tr>`;
  const foot = `<tr><td colspan="2"><strong>Daily total</strong></td>${m.byDay.map((t, i) => `<td><strong data-ts-day="${i}"${t > 24 ? ' style="color:var(--red)"' : ''}>${tsH(t)}</strong></td>`).join('')}<td><strong data-ts-total>${tsH(m.total)}</strong></td></tr>`;
  const recent = v.lines.slice().reverse().slice(0, 6);
  const checks = `<section class="v12-status-card"><h3>Submission checks</h3>${v.checks.map((c) => `<div class="v12-entry" title="${h(c.detail)}"><div><strong>${h(c.label)}</strong><span>${c.ok ? 'Passed' : 'Requires attention'}</span></div>${PL.badge(c.ok ? 'Passed' : 'Open', c.ok ? 'green' : 'amber')}</div>`).join('')}</section>`;
  return `<div class="v12-timesheet-grid"><main><div class="v12-timesheet-table"><table><thead>${head}</thead><tbody>${body}${foot}</tbody></table></div><div class="v12-status-card" style="margin-top:10px"><h3>Recent time entries</h3>${recent.length ? recent.map(tsEntryRow).join('') : PL.empty('No entries yet.')}</div></main><aside class="v12-timesheet-side">${v.own ? PL.tsTimerCard(v) : ''}${checks}${PL.tsApproverCard(v)}</aside></div>`;
};
const tsInitials = (n) => String(n || '').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
PL.tsApproverCard = (v) => {
  const a = v.approver;
  if (!a) return '<section class="v12-status-card"><h3>Approver</h3><p class="muted">No approver: no line manager is set and there is no timesheet administrator. Ask HR to set a line manager.</p></section>';
  return `<section class="v12-status-card"><h3>Approver</h3><div class="v8-person"><span class="avatar">${h(tsInitials(a.name))}</span><div><strong>${h(a.name)}</strong><span>${h(a.title)}</span></div></div>${a.hasLineManager ? '' : `<p class="muted" style="margin:8px 0 0">${h(a.basis)}</p>`}<button class="btn" type="button" style="width:100%;margin-top:9px" data-pl="ts-message"${v.permissions.message ? '' : ' disabled'}>${v.own ? 'Send message' : 'Message employee'}</button></section>`;
};
const tsClock = (secs) => { const s = Math.max(0, Math.floor(secs)); return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((n) => String(n).padStart(2, '0')).join(':'); };
/** The task the timer card shows when stopped: the one switched to, otherwise the last one worked on. */
PL.tsSelected = (v) => {
  const o = PL.cache['ts-options'] && PL.cache['ts-options'].data; if (!o) return null;
  const open = o.tasks.filter((t) => !t.completed);
  let saved = ''; try { saved = localStorage.getItem(`perf.timerTask.${v.userId}`) || ''; } catch (_) { /* n/a */ }
  const last = v.lines.slice().reverse().find((l) => open.some((t) => t.id === l.taskId));
  return open.find((t) => t.id === saved) || (last && open.find((t) => t.id === last.taskId)) || open[0] || null;
};
PL.tsTimerCard = (v) => {
  const t = v.timer; const sel = t.running ? null : PL.tsSelected(v);
  PL.tsClockBase = t.running ? { start: Date.parse(t.startedAt), offset: Number.isFinite(v.clockOffset) ? v.clockOffset : 0 } : null;
  return `<section class="v12-timer-card"><span class="v12-timer-state">${t.running ? 'Timer running · live' : `Timer ready · ${h(tsDate(v.today, { day: '2-digit', month: 'short', year: 'numeric' }))}`}</span><div class="v12-timer" id="plTsClock">${t.running ? tsClock((Date.now() + PL.tsClockBase.offset - PL.tsClockBase.start) / 1000) : '00:00:00'}</div><div class="v12-timer-task"><strong>${h(t.running ? t.taskTitle : sel ? sel.title : 'No assigned task')}</strong><span>${h(t.running ? t.projectName : sel ? sel.projectName : 'Ask for a task in Tasks & Projects')}</span></div><div class="v12-timer-actions"><button type="button" data-pl="ts-switch">Switch task</button><button type="button" data-pl="ts-add"${v.permissions.edit ? '' : ' disabled'}>Add time</button><button type="button" class="primary ${t.running ? 'stop' : ''}" data-pl="${t.running ? 'ts-timer-stop' : 'ts-timer-start'}"${t.running || (sel && v.weekEnding === tsWeekOf(v.today) && v.permissions.edit) ? '' : ' disabled'}>${t.running ? 'Stop timer' : 'Start timer'}</button></div></section>`;
};
setInterval(() => { const c = document.getElementById('plTsClock'); const b = PL.tsClockBase; if (c && b) c.textContent = tsClock((Date.now() + b.offset - b.start) / 1000); }, 500);
window.addEventListener('focus', () => { if (state.page === 'timesheets' && PL.tsData() && !tsDirtyCount() && !document.querySelector('.modal.on, .modal-backdrop.on')) PL.tsRefresh(); });

const tsBusy = async (el, run) => {
  if (el.disabled || el.classList.contains('pl-busy')) return;
  el.classList.add('pl-busy'); el.disabled = true;
  try { await run(); } catch (e) { toast('Not saved', PL.msg(e)); } finally { el.classList.remove('pl-busy'); el.disabled = false; }
};
PL.actions['ts-timer-start'] = (el) => tsBusy(el, async () => {
  const sel = PL.tsSelected(PL.tsData()); if (!sel) return;
  await PL.post(`/performance/task-control/tasks/${encodeURIComponent(sel.id)}/timer/start`, {});
  toast('Timer started', sel.title); await PL.tsRefresh();
});
PL.actions['ts-timer-stop'] = (el) => tsBusy(el, async () => {
  try {
    const r = await PL.post('/performance/task-control/timer/stop', {});
    toast('Timer stopped', `${r && r.entry ? tsClock(r.entry.minutes * 60).slice(0, 5) : ''} added.`);
  } finally { await PL.tsRefresh(); }
});
const tsTaskLabel = (t) => `${t.title} · ${t.projectName}`;
PL.actions['ts-switch'] = () => {
  const v = PL.tsData(); const o = PL.cache['ts-options'].data; const open = o.tasks.filter((t) => !t.completed);
  if (!open.length) { toast('No assigned task', 'You have no open task. Tasks come from Tasks & Projects.'); return; }
  PL.form({ title: 'Switch timer task', sub: 'Choose the task that the live timer should track.', submitLabel: 'Switch task', doneTitle: 'Task switched', fields: [{ k: 'taskId', label: 'Task', type: 'select', required: true, span2: true, blank: false, options: open.map((t) => ({ value: t.id, label: tsTaskLabel(t) })) }],
    initial: { taskId: v.timer.running ? v.timer.taskId : (PL.tsSelected(v) || {}).id },
    onSubmit: async (x) => {
      try { localStorage.setItem(`perf.timerTask.${v.userId}`, x.taskId); } catch (_) { /* n/a */ }
      if (v.timer.running && x.taskId !== v.timer.taskId) { await PL.post(`/performance/task-control/tasks/${encodeURIComponent(x.taskId)}/timer/start`, { switch: true }); return 'The earlier time was logged and the timer now runs on this task.'; }
      return 'The timer will track this task.';
    }, after: () => PL.tsRefresh() });
};

// ------------------------------------------------------------------------------------------------ add, edit, delete entries
const tsWorkOptions = (o) => [...o.tasks.map((t) => ({ value: `t:${t.id}`, label: tsTaskLabel(t) })), ...o.projects.map((p) => ({ value: `p:${p.id}`, label: `General project work · ${p.name}` }))];
const tsEntryFields = (v, o, locked) => [
  ...(locked ? [] : [{ k: 'work', label: 'Task', type: 'select', required: true, span2: true, options: tsWorkOptions(o) }]),
  { k: 'date', label: 'Date', type: 'date', required: true, min: v.weekStart, max: v.today < v.weekEnding ? v.today : v.weekEnding },
  { k: 'hours', label: 'Hours', type: 'number', min: 0.01, max: 24, step: 'any', required: true },
  { k: 'notes', label: 'Notes', type: 'textarea', span2: true, maxlength: 500, placeholder: 'Work performed / evidence reference' }
];
const tsWork = (o, work) => {
  const [kind, id] = [work.slice(0, 1), work.slice(2)];
  if (kind === 'p') return { projectId: id, taskId: null };
  const t = o.tasks.find((x) => x.id === id); return { projectId: t.projectId, taskId: id };
};
PL.actions['ts-add'] = () => {
  const v = PL.tsData(); const o = PL.cache['ts-options'].data; const s = PL.tsState();
  if (!v.permissions.edit) { toast('Read-only week', `This week is ${v.statusLabel.toLowerCase()}.`); return; }
  PL.form({ title: 'Add Time Entry', sub: 'Add audited time without using the live timer.', submitLabel: 'Add time', doneTitle: 'Time added', fields: tsEntryFields(v, o),
    initial: { date: v.today >= v.weekStart && v.today <= v.weekEnding ? v.today : v.weekStart, hours: 1 },
    validate: (x) => (Number(x.hours) > 0 && Number.isInteger(Number(x.hours) * 4) ? null : 'Hours are recorded in quarter hours (0.25, 0.5, 0.75).'),
    onSubmit: async (x) => {
      const w = tsWork(o, x.work);
      if (w.projectId) await PL.post(`${TS}/${s.week}/entries`, { projectId: w.projectId, taskId: w.taskId, date: x.date, hours: Number(x.hours), notes: x.notes || null, billable: false });
      else await PL.post(`/performance/task-control/tasks/${encodeURIComponent(w.taskId)}/time`, { date: x.date, hours: Number(x.hours), note: x.notes || '' });
      return `${tsH(Number(x.hours), 2)} added.`;
    }, after: () => PL.tsRefresh() });
};
PL.actions['ts-entry'] = (el) => {
  const v = PL.tsData(); const l = v.lines.find((x) => x.id === el.dataset.id); if (!l) return;
  const o = PL.cache['ts-options'].data;
  const info = `${l.taskTitle} · ${l.projectName} · ${l.source}${l.startedAt ? ` · started ${tsWhen(l.startedAt)}` : ''}`;
  if (!v.permissions.edit) { modal('Time entry', info, `<div class="v13-side-row"><span>Date</span><strong>${h(tsDate(l.date))}</strong></div><div class="v13-side-row"><span>Duration</span><strong>${Number(l.hours).toFixed(2)}h</strong></div><div class="v13-side-row"><span>Notes</span><strong>${h(l.notes || '—')}</strong></div><div class="v13-side-row"><span>Approval state</span><strong>${h(v.statusLabel)}</strong></div>`, '<button class="btn" type="button" data-action="close-overlays">Close</button>', ''); return; }
  PL.form({ title: 'Edit time entry', sub: info, submitLabel: 'Save entry', doneTitle: 'Entry saved', fields: tsEntryFields(v, o, true),
    extra: `<div class="field full"><button type="button" class="btn danger" data-pl="ts-del" data-id="${h(l.id)}">Delete entry</button></div>`,
    initial: { date: l.date, hours: l.hours, notes: l.notes || '' },
    validate: (x) => (Number(x.hours) === Number(l.hours) || (Number(x.hours) > 0 && Number.isInteger(Number(x.hours) * 4)) ? null : 'Hours are recorded in quarter hours (0.25, 0.5, 0.75).'),
    onSubmit: async (x) => {
      if (l.kind === 'task') await PL.put(`${TS}/task-time/${l.id}`, { date: x.date, hours: Number(x.hours), notes: x.notes });
      else await PL.put(`${TS}/entries/${l.id}`, { projectId: l.projectId, taskId: l.taskId, date: x.date, hours: Number(x.hours), notes: x.notes || null, billable: !!l.billable });
      return 'The entry is updated.';
    }, after: () => PL.tsRefresh() });
};
PL.actions['ts-del'] = (el) => {
  const v = PL.tsData(); const l = v.lines.find((x) => x.id === el.dataset.id); if (!l) return;
  PL.confirm({ title: 'Delete time entry', sub: `${l.taskTitle} · ${tsDate(l.date)} · ${Number(l.hours).toFixed(2)}h`, danger: true, confirmLabel: 'Delete entry', body: 'The entry is removed from the week. The removal is kept in the audit trail.', doneTitle: 'Entry deleted',
    onConfirm: async () => { await PL.del(l.kind === 'task' ? `${TS}/task-time/${l.id}` : `${TS}/entries/${l.id}`); return 'The entry was removed.'; }, after: () => PL.tsRefresh() });
};

// ------------------------------------------------------------------------------------------------ grid editing, save, copy
const tsRepaint = () => {
  const v = PL.tsData(); if (!v) return; const m = tsModel(v);
  m.rows.forEach((r) => { const el = document.querySelector(`[data-ts-row="${CSS.escape(r.k)}"]`); if (el) el.textContent = tsH(r.total); });
  m.byDay.forEach((t, i) => { const el = document.querySelector(`[data-ts-day="${i}"]`); if (el) { el.textContent = tsH(t); el.style.color = t > 24 ? 'var(--red)' : ''; } });
  const tot = document.querySelector('[data-ts-total]'); if (tot) tot.textContent = tsH(m.total);
  const tiles = document.querySelector('.ts-page .kpis'); if (tiles) tiles.outerHTML = tsTiles(v, m);
  const note = document.querySelector('[data-ts-unsaved]'); if (note) note.hidden = !Object.keys(tsDirty()).length;
};
window.addEventListener('change', (ev) => {
  const t = ev.target; if (!t || !t.dataset) return;
  if ('tsWeek' in t.dataset) { if (t.value) tsGoWeek(tsWeekOf(t.value)); return; }
  const key = t.dataset.tsCell; if (!key) return;
  const v = PL.tsData(); if (!v) return;
  const cell = tsModel(v).rows.flatMap((r) => r.cells).find((c) => c.key === key); if (!cell) return;
  const raw = t.value.trim(); const n = raw === '' ? 0 : Number(raw);
  let bad = '';
  if (t.validity && t.validity.badInput) bad = 'Enter the hours as a number.';
  else if (!Number.isFinite(n) || n < 0 || n > 24) bad = 'Hours must be between 0 and 24.';
  else if (n !== cell.saved && Math.abs(n * 4 - Math.round(n * 4)) > 1e-9) bad = 'Hours are recorded in quarter hours (0.25, 0.5, 0.75).';
  else if (n < cell.fixed) bad = `${cell.fixed}h of this cell came from the timer or the task page. Change those under Time entries.`;
  else { const day = v.days.indexOf(cell.day); if (tsModel(v).byDay[day] - cell.value + n > 24) bad = 'A day holds at most 24 hours.'; }
  if (bad) { toast('Check this value', bad); t.value = cell.value ? String(cell.value) : ''; return; }
  const d = tsDirty(); if (n === cell.saved) delete d[key]; else d[key] = n;
  tsRepaint();
}, true);
window.addEventListener('beforeunload', (ev) => { if (tsDirtyCount()) { ev.preventDefault(); ev.returnValue = ''; } });
PL.tsFlush = async () => {
  if (document.activeElement && document.activeElement.dataset && document.activeElement.dataset.tsCell) document.activeElement.blur();
  const s = PL.tsState(); const d = tsDirty();
  const cells = Object.entries(d).map(([key, hours]) => { const [projectId, taskId, date] = key.split('|'); return { projectId, taskId: taskId || null, date, hours }; });
  if (cells.length) await PL.post(`${TS}/${s.week}/cells`, { cells });
  else if (!PL.tsData().sheet) await PL.post(`${TS}/${s.week}/draft`, {});
  s.dirty[s.week] = {};
  return cells.length;
};
PL.actions['ts-save'] = (el) => tsBusy(el, async () => {
  const n = await PL.tsFlush(); await PL.tsRefresh();
  toast('Timesheet draft saved', n ? `${n} change${n === 1 ? '' : 's'} saved.` : 'Everything is saved.');
});
PL.actions['ts-discard'] = () => { const s = PL.tsState(); s.dirty[s.week] = {}; PL.redraw(); };
PL.actions['ts-copy'] = () => {
  const v = PL.tsData(); const s = PL.tsState();
  const typed = v.lines.filter((l) => l.kind === 'sheet' && l.source === 'Manual').length + Object.keys(tsDirty()).length;
  PL.confirm({ title: 'Copy previous week', sub: `Into ${tsRange(v)}`, confirmLabel: typed ? 'Replace and copy' : 'Copy week', doneTitle: 'Previous week copied',
    body: `${typed ? `This week already has ${typed} hand-entered line${typed === 1 ? '' : 's'}; they will be replaced. ` : ''}Project and task hours from the previous week are copied as a draft. Future days are not filled. Timer entries stay as they are.`,
    onConfirm: async () => { const r = await PL.post(`${TS}/${s.week}/copy-previous`, { overwrite: !!typed }); s.dirty[s.week] = {}; return `${r.copied} line${r.copied === 1 ? '' : 's'} copied${r.skippedFuture ? `; ${r.skippedFuture} on future days skipped` : ''}.`; }, after: () => PL.tsRefresh() });
};

// ------------------------------------------------------------------------------------------------ week navigation (warns about unsaved cells)
const tsLeave = (go) => {
  if (!Object.keys(tsDirty()).length) { go(); return; }
  PL.tsPendingGo = go;
  modal('Unsaved changes', 'This week has hours that are not saved.', '<p>Save them as a draft, or discard them.</p>', '<button class="btn" type="button" data-action="close-overlays">Stay</button><button class="btn" type="button" data-pl="ts-leave" data-how="discard">Discard</button><button class="btn primary" type="button" data-pl="ts-leave" data-how="save">Save and continue</button>', '');
};
PL.actions['ts-leave'] = (el) => tsBusy(el, async () => {
  if (el.dataset.how === 'save') await PL.tsFlush(); else PL.tsState().dirty[PL.tsState().week] = {};
  closeOverlays(); const go = PL.tsPendingGo; PL.tsPendingGo = null; if (go) go();
});
const tsGoWeek = (week, user) => tsLeave(() => {
  const s = PL.tsState();
  s.week = week > tsWeekOf(tsToday()) ? tsWeekOf(tsToday()) : week; if (user !== undefined) s.user = user; s.page = 1;
  Object.keys(PL.cache).filter((k) => k.startsWith('ts-view:')).forEach((k) => delete PL.cache[k]);
  if (/\/timesheets/.test(location.pathname)) { const q = new URLSearchParams(); if (s.week !== tsWeekOf(tsToday())) q.set('week', s.week); if (s.user) q.set('user', s.user); const qs = q.toString(); history.replaceState(history.state, '', `${location.pathname}${qs ? `?${qs}` : ''}`); s.url = location.search; }
  PL.redraw();
});
PL.actions['ts-prev'] = () => tsGoWeek(tsAdd(PL.tsState().week, -7));
PL.actions['ts-next'] = () => tsGoWeek(tsAdd(PL.tsState().week, 7));
PL.actions['ts-today'] = () => tsGoWeek(tsWeekOf(tsToday()));
PL.actions['ts-open-week'] = (el) => { PL.tabState.timesheets = el.dataset.tab || 'grid'; tsGoWeek(el.dataset.week, el.dataset.user || ''); };
PL.actions['ts-mine-back'] = () => { PL.tabState.timesheets = 'audit'; tsGoWeek(PL.tsState().week, ''); };

// ------------------------------------------------------------------------------------------------ submit, decide, message
PL.actions['ts-submit'] = (el) => tsBusy(el, async () => {
  const s = PL.tsState();
  if (Object.keys(tsDirty()).length) { await PL.tsFlush(); await PL.tsRefresh(); }
  const v = PL.tsData();
  const blocked = v.checks.filter((c) => c.blocking);
  if (blocked.length) { toast('Submission check failed', blocked.map((c) => c.detail).join(' ')); return; }
  if (!v.approver) { toast('No approver', 'No line manager or timesheet administrator is set. Ask HR.'); return; }
  const short = v.totals.logged < v.totals.expected;
  PL.form({ title: 'Submit for approval', sub: `${tsRange(v)} · ${tsH(v.totals.logged)} · to ${v.approver.name}`, submitLabel: 'Submit', doneTitle: 'Timesheet submitted',
    fields: short ? [{ k: 'reason', label: `Why is the week under ${v.totals.expected}h?`, type: 'textarea', required: true, span2: true, maxlength: 500 }] : [],
    extra: `<div class="notice full" style="grid-column:1/-1"><div><strong>The week will be locked</strong><p>You cannot change it while it waits for a decision.</p></div></div>`,
    onSubmit: async (x) => {
      let id = PL.tsData().sheet && PL.tsData().sheet.id;
      if (!id) { await PL.post(`${TS}/${s.week}/draft`, {}); await PL.tsRefresh(); id = PL.tsData().sheet.id; }
      await PL.post(`${TS}/${id}/submit`, { reason: x.reason || '' }); return `Sent to ${v.approver.name}.`;
    }, after: () => PL.tsRefresh() });
});
const tsDecide = (el, o) => {
  PL.form({ title: o.title, sub: o.sub, submitLabel: o.label, doneTitle: o.done, danger: !!o.danger,
    fields: [{ k: 'comment', label: o.field, type: 'textarea', required: !!o.required, span2: true, maxlength: 500 }],
    onSubmit: async (x) => { await PL.post(`${TS}/${el.dataset.id}/${o.path}`, { reason: x.comment, comment: x.comment }); return o.message; }, after: () => PL.tsRefresh() });
};
PL.actions['ts-approve'] = (el) => tsDecide(el, { title: 'Approve timesheet', sub: 'The hours are posted to the utilisation ledger and the week stays locked.', label: 'Approve', done: 'Timesheet approved', field: 'Comment (optional)', path: 'approve', message: 'The employee has been notified.' });
PL.actions['ts-return'] = (el) => tsDecide(el, { title: 'Reject timesheet', sub: 'The week unlocks so it can be corrected.', label: 'Reject', done: 'Timesheet rejected', field: 'What needs to be corrected', required: true, danger: true, path: 'return', message: 'The employee has been notified.' });
PL.actions['ts-clarify'] = (el) => tsDecide(el, { title: 'Request clarification', sub: 'The week unlocks so the employee can answer and resubmit.', label: 'Send request', done: 'Clarification requested', field: 'What needs clarification', required: true, path: 'clarify', message: 'The employee has been notified.' });
PL.actions['ts-reopen'] = (el) => tsDecide(el, { title: 'Reopen timesheet', sub: 'The week becomes an editable draft again. The reason is audited.', label: 'Reopen', done: 'Timesheet reopened', field: 'Reason for reopening', required: true, path: 'reopen', message: 'The employee has been notified.' });
PL.actions['ts-message'] = () => {
  const v = PL.tsData(); const s = PL.tsState();
  if (!v.permissions.message) return;
  const to = v.own ? `${v.approver.name} · ${v.approver.title}` : v.ownerName;
  PL.form({ title: v.own ? 'Message Approver' : 'Message Employee', sub: 'Send a message linked to this timesheet approval workflow.', submitLabel: 'Send message', doneTitle: 'Message sent',
    extra: `<div class="field full"><label>To</label><input value="${h(to)}" disabled></div>`,
    fields: [{ k: 'message', label: 'Message', type: 'textarea', required: true, span2: true, maxlength: 2000 }],
    initial: { message: v.own ? 'My timesheet is ready for review. Please let me know if any entries need clarification.' : '' },
    onSubmit: async (x) => {
      let id = v.sheet && v.sheet.id;
      if (!id) { await PL.post(`${TS}/${s.week}/draft`, {}); await PL.tsRefresh(); id = PL.tsData().sheet.id; }
      await PL.post(`${TS}/${id}/message`, { message: x.message }); return `${to.split(' · ')[0]} received it.`;
    }, after: () => PL.tsRefresh() });
};

// ------------------------------------------------------------------------------------------------ ledger, allocation, approval & audit
const tsChip = (v) => `<span class="v13-chip ${v.status === 'APPROVED' ? 'green' : v.status === 'RETURNED' ? 'red' : v.status === 'CLARIFICATION' ? 'amber' : 'blue'}">${h(v.statusLabel)}</span>`;
const tsPager = (key, page, pages, total) => (pages > 1 ? `<div class="table-tools pl-pager" style="justify-content:space-between"><span class="muted">${total} records · Page ${page} of ${pages}</span><div class="actions"><button type="button" class="btn small" data-pl="ts-page" data-key="${key}" data-to="${page - 1}"${page <= 1 ? ' disabled' : ''}>Previous</button><button type="button" class="btn small" data-pl="ts-page" data-key="${key}" data-to="${page + 1}"${page >= pages ? ' disabled' : ''}>Next</button></div></div>` : '');
PL.actions['ts-page'] = (el) => { PL.tsState()[el.dataset.key] = Number(el.dataset.to); PL.redraw(); };
const tsSlice = (list, key, size) => { const s = PL.tsState(); const pages = Math.max(1, Math.ceil(list.length / size)); s[key] = Math.min(Math.max(1, s[key] || 1), pages); return { rows: list.slice((s[key] - 1) * size, s[key] * size), pager: tsPager(key, s[key], pages, list.length) }; };
PL.tsEntries = (v) => {
  const all = v.lines.slice().reverse(); const pg = tsSlice(all, 'page', 25);
  const rows = pg.rows.map((l) => `<tr class="ts-click" data-pl="ts-entry" data-id="${h(l.id)}" tabindex="0"><td>${h(l.startedAt ? tsWhen(l.startedAt) : `${tsDate(l.date, { day: '2-digit', month: 'short' })} · ${l.source.toLowerCase()}`)}</td><td>${h(l.projectName)}</td><td><strong>${h(l.taskTitle)}</strong></td><td>${h(l.source)}</td><td>${Number(l.hours).toFixed(2)}h</td><td>${tsChip(v)}</td></tr>`).join('') || '<tr><td colspan="6">No entries recorded.</td></tr>';
  return `<div class="v14-time-layer"><section class="v14-time-card"><div class="v13-toolbar"><div><h3>Time-entry ledger</h3><p>Audited timer and manual entries for the selected week.</p></div><span class="spacer"></span><button type="button" class="btn" data-pl="ts-export" data-what="ledger">${PL.icon('download')}Export ledger</button><button type="button" class="btn primary" data-pl="ts-add"${v.permissions.edit ? '' : ' disabled'}>${PL.icon('plus')}Add time</button></div><div style="overflow:auto"><table class="v14-time-ledger"><thead><tr><th>When</th><th>Project</th><th>Task</th><th>Source</th><th>Duration</th><th>Approval state</th></tr></thead><tbody>${rows}</tbody></table></div>${pg.pager}</section></div>`;
};
const tsLoadWord = (hrs) => (hrs > 8 ? 'Over' : hrs >= 7 ? 'Healthy' : 'Available');
PL.tsAlloc = (v, m) => {
  const proj = Object.entries(m.projects).sort((a, b) => b[1] - a[1]);
  const days = v.days.map((d, i) => ({ d, hrs: m.byDay[i] })).filter((x, i) => i < 5 || x.hrs);
  return `<div class="v14-time-grid"><section class="v14-time-card"><h3>Project allocation</h3><p>How the week is distributed across projects and accountable work.</p>${proj.map(([p, hrs]) => `<div class="v14-capacity-row"><strong>${h(p)}</strong><div class="v14-capacity-track"><i style="width:${m.total ? (hrs / m.total) * 100 : 0}%"></i></div><span>${Number(hrs).toFixed(2)}h</span></div>`).join('') || PL.empty('No hours are logged this week.')}</section><aside class="v14-time-card"><h3>Daily capacity</h3><p>Target capacity is 8.0h per working day.</p><div class="v14-util-grid">${days.map((x) => `<div class="v14-util-cell"><span>${h(tsDate(x.d, { weekday: 'short' }))}</span><strong>${tsH(x.hrs)}</strong><span>${tsLoadWord(x.hrs)}</span></div>`).join('')}</div><div class="divider"></div><div class="v13-side-row"><span>Weekly utilisation</span><strong>${Math.round((m.total / m.expected) * 100)}%</strong></div><div class="v13-side-row"><span>Billable / goal-linked</span><strong>${tsH(m.goal)}</strong></div></aside></div>`;
};
const tsSla = (v) => { if (v.status !== 'SUBMITTED' || !v.sheet.submittedAt) return '24h'; const due = Date.parse(v.sheet.submittedAt) + 86400000; return Date.now() > due ? `24h · overdue since ${tsWhen(due)}` : `24h · due ${tsWhen(due)}`; };
const tsPolicy = (v, m) => {
  const ck = (id) => v.checks.find((c) => c.id === id);
  const noTask = v.lines.filter((l) => !l.taskId).length;
  return [['No overlapping timers', ck('overlap').ok ? 'Passed' : 'Requires attention'], ['Daily total validation', ck('days').ok ? 'Passed' : 'Requires attention'], ['Project / task linkage', !v.lines.length ? '—' : noTask ? `${noTask} without a task` : 'Passed'], ['Goal-linked work', m.total ? `${Math.round((m.goal / m.total) * 100)}%` : '—'], ['Expected hours', m.total >= m.expected ? 'Passed' : `${tsH(m.expected - m.total)} remaining`], ['Approval SLA', tsSla(v)]];
};
PL.tsAudit = (v, m) => {
  const st = v.status; const draft = ['NOT_STARTED', 'DRAFT', 'RETURNED', 'CLARIFICATION'].includes(st);
  const steps = [
    ['1', 'Employee validation', draft ? 'In progress' : 'Complete', 'Check hours, notes and task linkage'],
    ['2', 'Submit for manager approval', draft ? 'Pending' : 'Complete', 'Locks week from ordinary edits'],
    ['3', 'Manager review', st === 'APPROVED' ? 'Complete' : st === 'SUBMITTED' ? 'In progress' : st === 'RETURNED' ? 'Rejected' : st === 'CLARIFICATION' ? 'Clarification' : 'Pending', 'Approve, reject or request clarification'],
    ['4', 'Post to utilisation ledger', st === 'APPROVED' ? 'Complete' : 'Queued', 'Approved hours become available to reporting']
  ];
  const main = `<div class="v14-time-grid"><section class="v14-time-card"><h3>Approval workflow</h3><p>Timesheet progresses through employee validation, manager approval and payroll / project-cost availability.</p>${steps.map((x) => `<div class="v14-time-step"><i>${x[0]}</i><div><strong>${x[1]}</strong><span>${x[3]}</span></div><span class="v13-chip ${x[2] === 'Complete' ? 'green' : x[2] === 'In progress' ? 'blue' : x[2] === 'Rejected' ? 'red' : x[2] === 'Clarification' ? 'amber' : ''}">${x[2]}</span></div>`).join('')}<div class="v13-toolbar" style="margin-top:11px"><button type="button" class="btn" data-pl="ts-message"${v.permissions.message ? '' : ' disabled'}>${v.own ? 'Message approver' : 'Message employee'}</button>${v.own ? `<button type="button" class="btn primary" data-pl="ts-submit"${v.permissions.submit ? '' : ' disabled'}>Submit for approval</button>` : ''}</div></section><aside class="v14-time-card"><h3>Audit &amp; policy</h3><p>Governance controls applied to the weekly submission.</p>${tsPolicy(v, m).map((x) => `<div class="v13-side-row"><span>${h(x[0])}</span><strong>${h(x[1])}</strong></div>`).join('')}<button type="button" class="btn" style="width:100%;margin-top:10px" data-pl="ts-export" data-what="audit">Export audit trail</button></aside></div>`;
  const history = v.audit.slice().reverse(); const hp = tsSlice(history, 'hpage', 10);
  const trail = `<section class="v14-time-card"><h3>Audit history</h3><p>Every change, decision and message on this week.</p>${hp.rows.map((a) => `<div class="v13-side-row"><span>${h(tsWhen(a.createdAt))} · ${h(a.actorName)}</span><strong>${h(a.action === 'MESSAGE_SENT' && a.details && a.details.message ? `${a.description}: “${a.details.message}”` : `${a.description}${a.action === 'SUBMITTED' && a.details && a.details.reason ? ` · reason: ${a.details.reason}` : ''}`)}</strong></div>`).join('') || PL.empty('Nothing has happened on this week yet.')}${hp.pager}</section>`;
  if (!v.own) return `<div class="v14-time-layer">${main}${trail}</div>`;
  const q = PL.res('ts-queue', () => PL.get(`${TS}/queue`));
  const mine = PL.res('ts-mine', () => PL.get(`${TS}/mine`));
  const team = q.data || [];
  const waiting = team.filter((t) => t.canDecide);
  const wp = tsSlice(waiting, 'wpage', 10);
  const teamRow = (t, buttons) => `<tr class="ts-click" data-pl="ts-open-week" data-week="${h(t.weekEnding)}" data-user="${h(t.userId)}" data-tab="grid" tabindex="0"><td><strong>${h(t.name)}</strong></td><td>${h(tsDate(t.weekEnding))}</td><td>${tsH(t.hours)}</td><td>${tsChip(t)}</td><td>${buttons}</td></tr>`;
  const teamHead = '<thead><tr><th>Employee</th><th>Week ending</th><th>Hours</th><th>Status</th><th></th></tr></thead>';
  const queue = team.length ? `<section class="v14-time-card"><h3>Waiting for my decision</h3><p>Open a row to review the week.</p>${waiting.length ? `<div style="overflow:auto"><table class="v14-time-ledger">${teamHead}<tbody>${wp.rows.map((t) => teamRow(t, `<div class="actions"><button type="button" class="btn small primary" data-pl="ts-approve" data-id="${h(t.id)}">Approve</button><button type="button" class="btn small" data-pl="ts-clarify" data-id="${h(t.id)}">Clarify</button><button type="button" class="btn small" data-pl="ts-return" data-id="${h(t.id)}">Reject</button></div>`)).join('')}</tbody></table></div>${wp.pager}` : PL.empty('No timesheet is waiting for your decision.')}</section>` : (q.state === 'error' ? PL.gate(q, { key: 'ts-queue' }) : '');
  const others = team.filter((t) => !t.canDecide); const op = tsSlice(others, 'qpage', 10);
  const teamAll = others.length ? `<section class="v14-time-card"><h3>Team weeks</h3><p>Other weeks of the people you review.</p><div style="overflow:auto"><table class="v14-time-ledger">${teamHead}<tbody>${op.rows.map((t) => teamRow(t, t.canReopen ? `<button type="button" class="btn small" data-pl="ts-reopen" data-id="${h(t.id)}">Reopen</button>` : '')).join('')}</tbody></table></div>${op.pager}</section>` : '';
  const mp = tsSlice(mine.data || [], 'mpage', 10);
  const my = `<section class="v14-time-card"><h3>My weeks</h3><p>Open a week to review it.</p>${mine.data && mine.data.length ? `<div style="overflow:auto"><table class="v14-time-ledger"><thead><tr><th>Week ending</th><th>Status</th><th>Decided by</th></tr></thead><tbody>${mp.rows.map((t) => `<tr class="ts-click" data-pl="ts-open-week" data-week="${h(String(t.weekEnding).slice(0, 10))}" tabindex="0"><td>${h(tsDate(String(t.weekEnding).slice(0, 10)))}</td><td>${h({ DRAFT: 'Draft', SUBMITTED: 'Submitted', APPROVED: 'Approved', RETURNED: 'Rejected', CLARIFICATION: 'Needs clarification' }[t.status] || t.status)}</td><td>${h(t.approvedBy ? PL.person(t.approvedBy) : '—')}</td></tr>`).join('')}</tbody></table></div>${mp.pager}` : PL.empty(mine.state === 'loading' ? 'Loading…' : 'You have no timesheets yet.')}</section>`;
  return `<div class="v14-time-layer">${main}${queue}${trail}${teamAll}${my}</div>`;
};

// ------------------------------------------------------------------------------------------------ export (PDF / Excel / CSV of what is on screen)
PL.actions['ts-export'] = (el) => {
  const what = el.dataset.what === 'week' ? PL.tab('timesheets', 'grid') : el.dataset.what;
  modal('Export', { grid: 'Week grid', ledger: 'Time-entry ledger', entries: 'Time-entry ledger', alloc: 'Allocation & utilisation', audit: 'Audit trail' }[what], `<div class="v20-toolbar">${[['pdf', 'PDF'], ['excel', 'Excel'], ['csv', 'CSV']].map((k) => `<button class="btn" type="button" data-pl="ts-export-run" data-what="${what}" data-kind="${k[0]}">${k[1]}</button>`).join('')}</div>`, '<button class="btn" data-action="close-overlays" type="button">Close</button>', '');
};
PL.actions['ts-export-run'] = (el) => {
  const v = PL.tsData(); const m = tsModel(v); const what = el.dataset.what; closeOverlays();
  let title = 'Weekly timesheet'; let columns; let rows;
  if (what === 'grid') { columns = ['Project', 'Task', ...v.days.map((d) => tsDate(d, { weekday: 'short', day: 'numeric' })), 'Total']; rows = [...m.rows.filter((r) => r.total).map((r) => [r.projectName, r.taskTitle, ...r.cells.map((c) => String(c.value)), String(r.total)]), ['Daily total', '', ...m.byDay.map(String), String(m.total)]]; }
  else if (what === 'ledger' || what === 'entries') { title = 'Time-entry ledger'; columns = ['Date', 'Started', 'Project', 'Task', 'Source', 'Hours', 'Approval state', 'Notes']; rows = v.lines.map((l) => [tsDate(l.date), l.startedAt ? tsWhen(l.startedAt) : '—', l.projectName, l.taskTitle, l.source, Number(l.hours).toFixed(2), v.statusLabel, l.notes || '']); }
  else if (what === 'alloc') { title = 'Allocation and utilisation'; columns = ['Item', 'Hours', 'Share or state']; rows = [...Object.entries(m.projects).map(([p, x]) => [p, x.toFixed(2), `${Math.round((x / (m.total || 1)) * 100)}%`]), ...v.days.map((d, i) => [tsDate(d, { weekday: 'long' }), m.byDay[i].toFixed(2), i < 5 || m.byDay[i] ? tsLoadWord(m.byDay[i]) : 'Weekend']), ['Weekly utilisation', m.total.toFixed(2), `${Math.round((m.total / m.expected) * 100)}%`]]; }
  else { title = 'Timesheet audit trail'; columns = ['When', 'Who', 'Event', 'Detail']; rows = v.audit.map((a) => [tsWhen(a.createdAt), a.actorName, PL.label(a.action), `${a.description}${a.details && a.details.message ? `: ${a.details.message}` : ''}${a.action === 'SUBMITTED' && a.details && a.details.reason ? ` (reason: ${a.details.reason})` : ''}`]); }
  PL.gkEmit(el.dataset.kind, { title, subtitle: `${v.ownerName} · ${tsRange(v)}`, filename: `timesheet-${what}-${v.weekEnding}`,
    meta: [['Records', String(rows.length)], ['Status', v.statusLabel], ['Logged', tsH(m.total)], ['Organisation', PL.brand().org], ['Exported by', PL.me().name || '—'], ['Exported on', PL.fmtDateTime(new Date())]], columns, rows });
};
