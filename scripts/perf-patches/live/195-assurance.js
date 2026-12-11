/* My performance (/performance/my-performance) and Reports & assurance (/performance/assurance): UAT workstreams 11-13.
 * Server: /api/performance/assurance. My performance: published scorecards (notification deep link ?scorecard=<id>),
 * task checklist with task-completion progress kept apart from the weighted KPI score, and notification preferences.
 * Reports & assurance: executive trends (Excel), department scorecard with commentary (PDF/Excel, signed periods
 * read-only), KPI source-data freshness, retention and archive, and notification jobs. Also: the review window shows
 * its KPI source status with the HR data-source exception, and review PDF downloads show a busy state. */
PL.AS = '/performance/assurance';
PL.asState = () => (PL.ui.as = PL.ui.as || { year: String(new Date().getFullYear() + 1), depts: '', quarters: 'Q1,Q2,Q3,Q4', dept: '', period: '', goalId: '', employeeId: '', reviewId: '' });
PL.asQs = (o) => Object.entries(o).filter(([, v]) => v != null && v !== '').map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&');
PL.asLight = (s) => PL.badge(s === 'NO DATA' ? 'No data' : PL.label(s), s === 'GREEN' ? 'green' : s === 'AMBER' ? 'amber' : s === 'RED' ? 'red' : '');
PL.asFresh = (k) => PL.badge(k.label, k.state === 'FRESH' ? 'green' : k.state === 'SYNC_FAILED' ? 'red' : 'amber');

try {
  const perf = navGroups.find((g) => g.group === 'Performance') || navGroups[0];
  if (perf && !navGroups.some((g) => g.items.some((i) => i[0] === 'myPerformance'))) perf.items.push(['myPerformance', 'My performance', 'target']);
  const gov = navGroups.find((g) => g.group === 'Governance') || navGroups[navGroups.length - 1];
  if (gov && !navGroups.some((g) => g.items.some((i) => i[0] === 'assurance'))) gov.items.push(['assurance', 'Reports & assurance', 'reports']);
} catch (_) { /* the pages still open from their address */ }

// ------------------------------------------------------------------------------------------------ My performance
PL.mpDeep = () => { let id = null; try { id = new URLSearchParams(location.search).get('scorecard'); } catch (_) { /* n/a */ } return id; };
PL.mpScorecardHtml = (s, focus) => {
  const rows = (s.rows || []).map((r) => `<tr><td>${h(r.kpiCode || '—')}</td><td>${h(r.title || r.goalName || r.indicatorName || '—')}</td><td style="text-align:right">${h(PL.num(r.weight, 0))}%</td><td style="text-align:right">${r.targetValue == null ? '—' : h(PL.num(r.targetValue, 2))}</td><td style="text-align:right">${r.scoreStatus && r.scoreStatus !== 'SCORED' ? '—' : (r.actualValue == null ? '—' : h(PL.num(r.actualValue, 2)))}</td><td>${PL.scRatingCell(r, null)}</td></tr>`).join('');
  const fin = s.finalScore == null ? '' : (() => { const lv = PL.scaleLevel(Math.floor(Number(s.finalScore) + 0.5), null); return `<span class="badge">Final score ${h(PL.num(s.finalScore, 2))}${lv ? ` · ${h(lv.description)}` : ''}</span>`; })();
  return `<div class="card" style="margin-bottom:12px${focus ? ';outline:2px solid var(--accent, #2563eb)' : ''}" id="mp-sc-${h(s.id)}"><div class="card-head"><div><h3>${h(s.period || '')} scorecard</h3><p>${h(PL.fmtDate(s.periodStart))} to ${h(PL.fmtDate(s.periodEnd))}${s.publishedAt ? ` · published ${h(PL.fmtDateTime(s.publishedAt))}` : ''}</p></div><div class="actions">${fin}${PL.badge(PL.label(s.status), PL.tone(s.status))}</div></div><table class="table"><thead><tr><th>Code</th><th>KPI</th><th style="text-align:right">Weight</th><th style="text-align:right">Target</th><th style="text-align:right">Actual</th><th>Rating</th></tr></thead><tbody>${rows}</tbody></table></div>`;
};
PL.pages.myPerformance = () => {
  const s = PL.asState();
  const deep = PL.mpDeep();
  const head = PL.head('Performance', 'My performance', 'Your published scorecards, your task checklist and how you are notified.',
    `${PL.btn('Refresh', 'mp-refresh', '', 'refresh')}${PL.btn('Download progress report', 'mp-csv', '', 'download')}`);
  const sc = PL.res('mp:scorecards', () => PL.get(`${PL.AS}/my-scorecards`));
  const one = deep ? PL.res(`mp:sc:${deep}`, () => PL.get(`${PL.AS}/scorecards/${encodeURIComponent(deep)}`)) : null;
  const pr = PL.res(`mp:progress:${s.goalId}`, () => PL.get(`${PL.AS}/my-progress?${PL.asQs({ goalId: s.goalId })}`));
  const pf = PL.res('mp:prefs', () => PL.get(`${PL.AS}/notification-preferences`));
  let cards = PL.gate(sc, { key: 'mp:scorecards', errorTitle: 'Scorecards could not be loaded' });
  if (!cards) {
    const list = sc.data || [];
    let focus = '';
    if (one) focus = PL.gate(one, { key: `mp:sc:${deep}`, errorTitle: 'That scorecard could not be opened' }) || PL.mpScorecardHtml(one.data, true);
    cards = focus + (list.filter((x) => x.id !== deep).map((x) => PL.mpScorecardHtml(x, false)).join('') || (focus ? '' : PL.empty('No scorecard has been published to you yet.')));
  }
  let prog = PL.gate(pr, { key: `mp:progress:${s.goalId}`, errorTitle: 'Your checklist could not be loaded' });
  if (!prog) {
    const p = pr.data;
    const goals = `<select data-pl-change="mp-goal" aria-label="Goal"><option value="">All goals</option>${(p.byGoal || []).filter((g) => g.goalId).map((g) => `<option value="${h(g.goalId)}"${g.goalId === s.goalId ? ' selected' : ''}>${h(g.goal)}</option>`).join('')}${s.goalId && !(p.byGoal || []).some((g) => g.goalId === s.goalId) ? `<option value="${h(s.goalId)}" selected>Selected goal</option>` : ''}</select>`;
    const tiles = PL.tiles([
      ['Tasks complete', `${p.complete}/${p.total}`, 'Eligible tasks, equal weight'],
      ['Task completion', PL.pct(p.taskCompletionPct, 0), 'Checklist progress'],
      ['Weighted KPI score', p.kpiScore == null ? '—' : PL.pct(p.kpiScore, 1), `${p.kpiCount} KPI${p.kpiCount === 1 ? '' : 's'} scored on actual vs target`],
    ], 3);
    const rows = (p.tasks || []).map((t) => `<tr><td><span aria-hidden="true">${t.complete ? '&#9745;' : '&#9744;'}</span> ${h(t.title)}</td><td>${h(t.goal)}</td><td>${PL.badge(PL.label(t.stage), PL.tone(t.stage))}</td><td>${h(PL.fmtDay(t.dueDate))}</td><td class="muted" style="font-size:12px">${h(t.id)}</td></tr>`).join('');
    prog = `<div class="filterbar" style="margin-bottom:10px">${goals}</div>${tiles}<div style="margin:10px 0"><div class="muted" style="font-size:12px;margin-bottom:4px">Task completion ${h(PL.pct(p.taskCompletionPct, 0))}</div>${PL.bar(p.taskCompletionPct, 'green')}</div>${rows ? `<table class="table"><thead><tr><th>Task</th><th>Goal</th><th>Stage</th><th>Due</th><th>Task ID</th></tr></thead><tbody>${rows}</tbody></table>` : PL.empty('No performance tasks are assigned to you.')}`;
  }
  let prefs = PL.gate(pf, { key: 'mp:prefs', errorTitle: 'Preferences could not be loaded' });
  if (!prefs) {
    prefs = `<table class="table"><thead><tr><th>Notification</th><th>About</th><th>Policy</th><th>Receive</th></tr></thead><tbody>${(pf.data || []).map((x) => `<tr><td>${h(x.label)}</td><td>${h(x.description)}</td><td>${x.mandatory ? PL.badge('Mandatory', 'blue') : PL.badge('Optional', '')}</td><td>${x.mandatory ? '<span class="muted">Always on</span>' : `<label class="pl-check" onclick="event.stopPropagation()"><input type="checkbox" data-pl-change="mp-pref" data-key="${h(x.key)}"${x.enabled ? ' checked' : ''}> ${x.enabled ? 'On' : 'Off'}</label>`}${x.updatedAt && !x.mandatory ? `<div class="muted" style="font-size:11px">Saved ${h(PL.fmtDateTime(x.updatedAt))}</div>` : ''}</td></tr>`).join('')}</tbody></table>`;
  }
  if (deep && one && one.state === 'ok') setTimeout(() => { const el = document.getElementById(`mp-sc-${deep}`); if (el && !PL.mpScrolled) { PL.mpScrolled = true; el.scrollIntoView({ block: 'start' }); } }, 0);
  return `<div class="page">${head}${PL.section('My scorecards', '', cards)}${PL.section('Task checklist and progress', '', prog)}${PL.section('Notification preferences', '', prefs)}</div>`;
};
PL.actions['mp-refresh'] = () => { Object.keys(PL.cache).filter((k) => k.startsWith('mp:')).forEach((k) => PL.invalidate(k)); PL.redraw(); };
PL.actions['mp-csv'] = (el) => PL.impBusy(el, async () => { try { await PL.http().download(`${PL.AS}/my-progress.csv?${PL.asQs({ goalId: PL.asState().goalId })}`, 'my-progress.csv'); } catch (e) { toast('Not downloaded', PL.msg(e)); } });

// change handlers (selects and checkboxes) for this file's controls
document.addEventListener('change', async (ev) => {
  const el = ev.target && ev.target.closest && ev.target.closest('[data-pl-change]');
  if (!el) return;
  const kind = el.getAttribute('data-pl-change');
  const s = PL.asState();
  if (kind === 'mp-goal') { s.goalId = el.value; PL.redraw(); return; }
  if (kind === 'as-field') { s[el.dataset.k] = el.value; return; }
  if (kind === 'mp-pref') {
    const want = el.checked; el.disabled = true; el.classList.add('pl-busy');
    try { await PL.put(`${PL.AS}/notification-preferences/${encodeURIComponent(el.dataset.key)}`, { enabled: want }); toast('Preference saved', `${want ? 'On' : 'Off'}.`); }
    catch (e) { el.checked = !want; toast('Not saved', PL.msg(e)); }
    finally { el.disabled = false; el.classList.remove('pl-busy'); PL.invalidate('mp:prefs'); PL.redraw(); }
  }
}, true);

// ------------------------------------------------------------------------------------------------ Reports & assurance
PL.AS_TABS = [['trends', 'Executive trends'], ['dept', 'Department scorecard'], ['fresh', 'Data freshness'], ['retention', 'Retention'], ['jobs', 'Notification jobs']];
PL.asInput = (k, label, val, ph, type = 'text') => `<label class="muted" style="font-size:12px;display:flex;flex-direction:column;gap:2px">${h(label)}<input type="${type}" value="${h(val || '')}" placeholder="${h(ph || '')}" data-pl-change="as-field" data-k="${h(k)}" style="min-width:140px"></label>`;
PL.asDeptSelect = (val) => { const d = PL.res('as:depts', () => PL.get('/performance/org/departments').catch(() => [])); const list = (d.state === 'ok' ? (Array.isArray(d.data) ? d.data : d.data && (d.data.departments || d.data.items) || []) : []).map((x) => x.name || x).filter(Boolean); return `<label class="muted" style="font-size:12px;display:flex;flex-direction:column;gap:2px">Department<select data-pl-change="as-field" data-k="dept"><option value="">Choose…</option>${[...new Set(list.concat(PL.me().department ? [PL.me().department] : []))].map((n) => `<option${n === val ? ' selected' : ''}>${h(n)}</option>`).join('')}</select></label>`; };

PL.asTrends = (s) => {
  const qs = PL.asQs({ year: s.year, departments: s.depts, quarters: s.quarters });
  const e = PL.res(`as:trends:${qs}`, () => PL.get(`${PL.AS}/trends?${qs}`));
  const bar = `<div class="filterbar" style="display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap;margin-bottom:10px">${PL.asInput('year', 'Financial year', s.year, '2027', 'number')}${PL.asInput('depts', 'Departments (comma separated, blank = all you may see)', s.depts, 'Finance,Operations')}${PL.asInput('quarters', 'Quarters', s.quarters, 'Q1,Q2,Q3,Q4')}${PL.btn('Apply', 'as-apply', '', 'filter')}${PL.btn('Export Excel', 'as-trends-xlsx', 'primary', 'download')}</div>`;
  const g = PL.gate(e, { key: `as:trends:${qs}`, errorTitle: 'The trend report could not be loaded' });
  if (g) return bar + g;
  const t = e.data;
  const max = Math.max(100, ...t.series.map((x) => x.achievement || 0));
  const chart = t.departments.map((d) => `<div style="margin:8px 0"><strong style="font-size:13px">${h(d)}</strong><div style="display:grid;grid-template-columns:repeat(${t.quarters.length},1fr);gap:8px;align-items:end;height:110px;margin-top:6px">${t.series.filter((x) => x.department === d).map((x) => `<div style="display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%"><span style="font-size:11px">${x.achievement == null ? '—' : h(PL.pct(x.achievement, 0))}</span><div style="width:60%;background:var(--accent, #2563eb);opacity:.8;border-radius:4px 4px 0 0;height:${x.achievement == null ? 0 : Math.round((x.achievement / max) * 80)}px"></div><span class="muted" style="font-size:11px">${h(x.quarter)}</span></div>`).join('')}</div></div>`).join('');
  const rows = t.rows.map((r) => `<tr><td>${h(r.department)}</td><td>${h(r.period)}</td><td>${h(r.kpi)}</td><td style="text-align:right">${h(PL.num(r.actual, 2))}</td><td style="text-align:right">${h(PL.num(r.target, 2))}</td><td style="text-align:right">${h(PL.pct(r.achievement, 1))}</td><td>${h(r.source)}</td></tr>`).join('');
  const tot = `<tr style="font-weight:600"><td colspan="3">Total (${t.totals.rows} rows)</td><td style="text-align:right">${h(PL.num(t.totals.actual, 2))}</td><td style="text-align:right">${h(PL.num(t.totals.target, 2))}</td><td style="text-align:right">${h(PL.pct(t.totals.averageAchievement, 1))} avg</td><td></td></tr>`;
  return `${bar}${PL.section('Quarterly achievement', `FY${t.year} · ${t.departments.join(', ') || 'no departments'}`, chart || PL.empty('No departments.'))}${PL.section('Trend detail', '', rows ? `<table class="table"><thead><tr><th>Department</th><th>Period</th><th>KPI</th><th style="text-align:right">Actual</th><th style="text-align:right">Target</th><th style="text-align:right">Achievement</th><th>Source</th></tr></thead><tbody>${rows}${tot}</tbody></table>` : PL.empty('No department KPIs in this year.'))}`;
};

PL.asDept = (s) => {
  const bar = `<div class="filterbar" style="display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap;margin-bottom:10px">${PL.asDeptSelect(s.dept)}${PL.asInput('period', 'Period', s.period, '2027-Q1')}${PL.btn('Open', 'as-apply', '', 'filter')}</div>`;
  if (!s.dept || !s.period) return bar + PL.empty('Choose a department and a period such as 2027-Q1.');
  const qs = PL.asQs({ department: s.dept, period: s.period });
  const e = PL.res(`as:dept:${qs}`, () => PL.get(`${PL.AS}/department-scorecard?${qs}`));
  const g = PL.gate(e, { key: `as:dept:${qs}`, errorTitle: 'The department scorecard could not be loaded' });
  if (g) return bar + g;
  const d = e.data;
  const acts = `${PL.btn('Export PDF', 'as-dept-export', '', 'download', 'data-fmt="pdf"')}${PL.btn('Export Excel', 'as-dept-export', '', 'download', 'data-fmt="xlsx"')}${d.readOnly ? '' : `${PL.btn('Add commentary', 'as-dept-note', '', 'plus')}${PL.btn('Sign scorecard', 'as-dept-sign', 'primary', 'check')}`}`;
  const tiles = PL.tiles([['Combined achievement', PL.pct(d.combinedAchievement, 1), d.combinedStatus], ['KPIs', String(d.kpis.length), ''], ['Status', d.readOnly ? 'Signed' : 'Open', d.readOnly ? `${d.signedBy} · ${PL.fmtDateTime(d.signedAt)}` : 'Commentary can be added']], 3);
  const ks = d.kpis.map((k) => `<tr><td>${h(k.kpi)}</td><td style="text-align:right">${h(PL.num(k.target, 2))} ${h(k.unit || '')}</td><td style="text-align:right">${h(PL.num(k.actual, 2))}</td><td style="text-align:right">${h(k.weight == null ? '—' : PL.num(k.weight, 0))}</td><td style="text-align:right">${h(PL.pct(k.achievement, 1))}</td><td>${PL.asLight(k.status)}</td></tr>`).join('');
  const ns = d.notes.map((n) => `<div class="notice" style="margin-bottom:8px"><div><strong>${h(n.author)} · ${h(n.period)} · ${h(PL.fmtDateTime(n.createdAt))}</strong><p style="white-space:pre-wrap">${h(n.note)}</p>${n.attachment ? `<p>${PL.btn(`Supporting note: ${n.attachment.name}`, 'as-dept-att', '', 'download', `data-id="${h(n.id)}" data-name="${h(n.attachment.name)}"`)}</p>` : ''}</div></div>`).join('');
  return `${bar}<div class="actions" style="display:flex;gap:8px;margin-bottom:10px">${acts}</div>${tiles}${PL.section(`${d.department} · ${d.period}`, '', ks ? `<table class="table"><thead><tr><th>KPI</th><th style="text-align:right">Target</th><th style="text-align:right">Actual</th><th style="text-align:right">Weight</th><th style="text-align:right">Achievement</th><th>Status</th></tr></thead><tbody>${ks}</tbody></table>` : PL.empty('No department KPIs end in this period.'))}${PL.section('Contextual commentary', d.readOnly ? 'Read-only: the period is signed' : '', ns || PL.empty('No commentary yet.'))}`;
};

PL.asFreshTab = () => {
  const e = PL.res('as:fresh', () => PL.get(`${PL.AS}/kpi-freshness`));
  const g = PL.gate(e, { key: 'as:fresh', errorTitle: 'Source data status could not be loaded' });
  if (g) return g;
  const f = e.data;
  const tiles = PL.tiles([['Stale after', f.staleAfterDays == null ? 'Not set' : `${f.staleAfterDays} days`, 'Integration setting'], ['Stale', String(f.stale), '', f.stale ? 'amber' : ''], ['Sync failed', String(f.failed), '', f.failed ? 'red' : ''], ['Connected KPIs', String(f.kpis.length), '']], 4);
  const rows = f.kpis.map((k) => `<tr><td>${h(k.kpi)}</td><td>${h(k.department || '—')}</td><td>${h(`${k.source} / ${k.metric}`)}</td><td>${h(PL.fmtDateTime(k.lastSyncedAt))}</td><td style="text-align:right">${k.ageDays == null ? '—' : h(PL.num(k.ageDays, 1))}</td><td>${PL.asFresh(k)}${k.lastError && k.state === 'SYNC_FAILED' ? `<div class="muted" style="font-size:11px">${h(k.lastError)}</div>` : ''}</td><td style="text-align:right">${h(PL.num(k.lastVerifiedActual, 2))}</td><td>${PL.btn('Refresh source', 'as-sync', '', 'refresh', `data-id="${h(k.goalId)}"`)}</td></tr>`).join('');
  const act = `<div class="actions" style="display:flex;gap:8px;margin-bottom:10px">${PL.btn('Set stale-data threshold', 'as-stale', '', 'settings')}</div>`;
  return `${act}${tiles}${PL.section('KPI source data', '', rows ? `<table class="table"><thead><tr><th>KPI</th><th>Department</th><th>Source</th><th>Last synced</th><th style="text-align:right">Age (days)</th><th>Data status</th><th style="text-align:right">Last verified actual</th><th></th></tr></thead><tbody>${rows}</tbody></table>` : PL.empty('No KPI is fed by a source connector.'))}`;
};

PL.asRetention = (s) => {
  const e = PL.res('as:ret', () => PL.get(`${PL.AS}/retention/policies`));
  const g = PL.gate(e, { key: 'as:ret', errorTitle: 'Retention policies could not be loaded' });
  if (g) return g;
  const { policies = [], mayArchive, mayApprove } = e.data;
  const pol = policies.map((p) => `<tr><td>${h(p.label)}</td><td>${h(p.retentionYears)} years</td><td>${h((p.archiveRoles || []).join(', '))}</td><td>${h(p.deleteRule)}</td><td>${p.approvedBy ? `${h(p.approvedBy)}<div class="muted" style="font-size:11px">${h(PL.fmtDateTime(p.approvedAt))}</div>` : PL.badge('Not approved', 'amber')}</td><td>${mayApprove ? PL.btn('Approve policy', 'as-ret-approve', '', 'check', `data-type="${h(p.recordType)}" data-years="${h(p.retentionYears)}" data-roles="${h((p.archiveRoles || []).join(', '))}"`) : ''}</td></tr>`).join('');
  const bar = `<div class="filterbar" style="display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap;margin:10px 0">${PL.userField ? `<label class="muted" style="font-size:12px;display:flex;flex-direction:column;gap:2px">Employee${PL.userField('asEmployee', s.employeeId, false)}</label>` : PL.asInput('employeeId', 'Employee ID', s.employeeId, '')}${PL.btn('Search review history', 'as-ret-search', '', 'search')}</div>`;
  let hist = '';
  if (s.employeeId) {
    const he = PL.res(`as:hist:${s.employeeId}`, () => PL.get(`${PL.AS}/retention/history/${encodeURIComponent(s.employeeId)}`));
    hist = PL.gate(he, { key: `as:hist:${s.employeeId}`, errorTitle: 'Review history could not be loaded' }) || (() => {
      const rows = he.data.reviews.map((r) => `<tr><td>${h(r.title)}</td><td>${h(r.reviewPeriod)}</td><td>${PL.badge(PL.label(r.status), PL.tone(r.status))}</td><td>${h(r.ratingValue == null ? '—' : r.ratingValue)}</td><td>${r.archived ? `${PL.badge('Archived', 'blue')}<div class="muted" style="font-size:11px">${h(r.archivedBy || '')} · ${h(PL.fmtDate(r.archivedAt))} · kept until ${h(PL.fmtDate(r.retainUntil))}</div>` : '—'}</td><td style="white-space:nowrap">${PL.btn('PDF', 'rv-pdf', '', 'download', `data-id="${h(r.id)}"`)}${mayArchive && r.isLocked && !r.archived ? PL.btn('Archive', 'as-ret-archive', '', 'archive', `data-id="${h(r.id)}"`) : ''}</td></tr>`).join('');
      return PL.section(`Review history · ${he.data.employee}`, '', rows ? `<table class="table"><thead><tr><th>Review</th><th>Period</th><th>Status</th><th>Rating</th><th>Archive</th><th></th></tr></thead><tbody>${rows}</tbody></table>` : PL.empty('No reviews.'));
    })();
  }
  setTimeout(() => { try { PL.wireUserFields(); } catch (_) { /* plain input */ } }, 0);
  return `${PL.section('Retention policies', '', `<table class="table"><thead><tr><th>Records</th><th>Retention</th><th>May archive</th><th>Deletion</th><th>Approved</th><th></th></tr></thead><tbody>${pol}</tbody></table>`)}${bar}${hist}`;
};

PL.asJobs = () => {
  const e = PL.res('as:jobs', () => PL.get(`${PL.AS}/notifications/jobs`));
  const l = PL.res('as:nlog', () => PL.get(`${PL.AS}/notifications/log?limit=200`));
  const re = PL.res('as:escrule', () => PL.get(`${PL.AS}/notifications/escalation-rule`));
  const ruleHtml = re.state === 'ok' && re.data ? `<div class="notice" data-escalation-rule><div><strong>Escalation rule (active): ${h(re.data.days)} ${re.data.dayBasis === 'BUSINESS' ? 'business' : 'calendar'} days${re.data.daysConfigured ? '' : ' (default)'}</strong><p>${h(re.data.text)}</p></div></div>` : '';
  const act = `${ruleHtml}<div class="actions" style="display:flex;gap:8px;margin:10px 0">${PL.btn('Set escalation threshold', 'as-esc-days', '', 'settings')}${PL.btn('Run overdue escalations', 'as-run-esc', 'primary', 'play')}</div>`;
  const g = PL.gate(e, { key: 'as:jobs', errorTitle: 'Job runs could not be loaded' });
  const jobs = g || `<table class="table"><thead><tr><th>Job</th><th>Started</th><th>By</th><th>Eligible</th><th>Sent</th><th>Duplicates</th></tr></thead><tbody>${e.data.map((j) => `<tr><td>${h(PL.label(j.job))}</td><td>${h(PL.fmtDateTime(j.startedAt))}</td><td>${h(j.by)}</td><td>${h(j.stats ? (j.stats.eligible ?? j.stats.users ?? '') : '')}</td><td>${h(j.stats ? j.stats.sent : '')}</td><td>${h(j.stats ? j.stats.duplicates : '')}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">No runs yet.</td></tr>'}</tbody></table>`;
  const lg = PL.gate(l, { key: 'as:nlog', errorTitle: 'The notification log could not be loaded' }) || PL.listHtml({
    key: 'as-nlog', rows: l.data, placeholder: 'Search the notification log', exportName: 'performance-notification-log', empty: 'Nothing logged yet.',
    search: (x) => `${x.title} ${x.user} ${x.category} ${x.status}`,
    filters: [{ k: 'status', label: 'Status', get: (x) => x.status, options: ['SENT', 'QUEUED', 'DUPLICATE', 'SUPPRESSED_PREFERENCE'].map((v) => ({ value: v, label: PL.label(v) })) }, { k: 'channel', label: 'Channel', get: (x) => x.channel, options: [{ value: 'IN_APP', label: 'In-app' }, { value: 'EMAIL', label: 'Email' }] }],
    sorts: [{ k: 'at', label: 'Newest', get: (x) => x.at, dir: 'desc' }],
    cols: [{ label: 'When', get: (x) => x.at, html: (x) => h(PL.fmtDateTime(x.at)) }, { label: 'Run', get: (x) => (x.runId || '').slice(0, 8) }, { label: 'Category', get: (x) => PL.label(x.category) }, { label: 'Recipient', get: (x) => x.user }, { label: 'Channel', get: (x) => x.channel }, { label: 'Status', get: (x) => x.status, html: (x) => PL.badge(PL.label(x.status), x.status === 'SENT' || x.status === 'QUEUED' ? 'green' : x.status === 'DUPLICATE' ? 'amber' : '') }, { label: 'Title', get: (x) => x.title }],
  });
  return `${act}${PL.section('Job runs', '', jobs)}${PL.section('Notification log', '', lg)}`;
};

PL.pages.assurance = () => {
  const s = PL.asState();
  const head = PL.head('Governance', 'Reports & assurance', 'Executive trends, department scorecards, source-data freshness, retention and notification jobs.', PL.btn('Refresh', 'as-refresh', '', 'refresh'));
  const tabs = PL.tabs('assurance', 'trends', PL.AS_TABS);
  const tab = PL.tab('assurance', 'trends');
  const body = tab === 'dept' ? PL.asDept(s) : tab === 'fresh' ? PL.asFreshTab() : tab === 'retention' ? PL.asRetention(s) : tab === 'jobs' ? PL.asJobs() : PL.asTrends(s);
  return `<div class="page">${head}${tabs}${body}</div>`;
};
PL.asRefresh = (prefix) => { Object.keys(PL.cache).filter((k) => k.startsWith(prefix || 'as:')).forEach((k) => PL.invalidate(k)); PL.redraw(); };
PL.actions['as-refresh'] = () => PL.asRefresh();
PL.actions['as-apply'] = () => { const s = PL.asState(); document.querySelectorAll('[data-pl-change="as-field"]').forEach((el) => { s[el.dataset.k] = el.value; }); PL.redraw(); };
PL.actions['as-trends-xlsx'] = (el) => PL.impBusy(el, async () => { const s = PL.asState(); try { await PL.http().download(`${PL.AS}/trends.xlsx?${PL.asQs({ year: s.year, departments: s.depts, quarters: s.quarters })}`, `performance-trends-FY${s.year}.xlsx`); } catch (e) { toast('Not exported', PL.msg(e)); } });
PL.actions['as-dept-export'] = (el) => PL.impBusy(el, async () => { const s = PL.asState(); try { await PL.http().download(`${PL.AS}/department-scorecard.${el.dataset.fmt}?${PL.asQs({ department: s.dept, period: s.period })}`, `department-scorecard.${el.dataset.fmt}`); } catch (e) { toast('Not exported', PL.msg(e)); } });
PL.actions['as-dept-att'] = (el) => PL.impBusy(el, async () => { try { await PL.http().download(`${PL.AS}/department-scorecard/notes/${encodeURIComponent(el.dataset.id)}/attachment`, el.dataset.name); } catch (e) { toast('Not downloaded', PL.msg(e)); } });
PL.actions['as-dept-note'] = () => { const s = PL.asState(); PL.form({ title: 'Add commentary', sub: `${s.dept} · ${s.period}`, fields: [{ k: 'note', label: 'Commentary', type: 'textarea', rows: 4, required: true, span2: true, maxlength: 4000 }, { k: 'attachment', label: 'Supporting note (optional, up to 5 MB)', type: 'file', span2: true }], submitLabel: 'Save commentary', doneTitle: 'Commentary saved', after: () => PL.asRefresh('as:dept'),
  onSubmit: async (v) => { const fd = new FormData(); fd.append('department', s.dept); fd.append('period', s.period); fd.append('note', v.note); if (v.attachment) fd.append('attachment', v.attachment); const n = await PL.post(`${PL.AS}/department-scorecard/notes`, fd); return `Saved by ${n.author} at ${PL.fmtDateTime(n.createdAt)}.`; } }); };
PL.actions['as-dept-sign'] = () => { const s = PL.asState(); PL.confirm({ title: 'Sign department scorecard', sub: `${s.dept} · ${s.period}`, confirmLabel: 'Sign', body: 'The KPIs and commentary are frozen as they are now; later changes will not alter the signed record.', doneTitle: 'Signed', after: () => PL.asRefresh('as:dept'), onConfirm: async () => { const d = await PL.post(`${PL.AS}/department-scorecard/sign`, { department: s.dept, period: s.period }); return `Signed by ${d.signedBy}.`; } }); };
PL.actions['as-sync'] = (el) => PL.impBusy(el, async () => { try { const r = await PL.post('/performance/integration/connectors/sync', { goalId: el.dataset.id }); toast('Source refreshed', PL.label(r && r.status || 'done')); } catch (e) { toast('Refresh failed', PL.msg(e)); } PL.asRefresh('as:fresh'); });
PL.actions['as-stale'] = () => PL.form({ title: 'Stale-data threshold', sub: 'Integration settings', fields: [{ k: 'days', label: 'A KPI is stale when its source has not synced for more than (days)', type: 'number', min: 1, max: 365, step: 1, required: true }], initial: { days: (PL.cache['as:fresh'] && PL.cache['as:fresh'].data && PL.cache['as:fresh'].data.staleAfterDays) || 2 }, submitLabel: 'Save threshold', doneTitle: 'Threshold saved', after: () => PL.asRefresh('as:fresh'),
  onSubmit: async (v) => { await PL.put(`${PL.AS}/stale-threshold`, { days: Number(v.days) }); return `KPIs are stale after ${v.days} days.`; } });
PL.actions['as-esc-days'] = () => { const r = (PL.cache['as:escrule'] && PL.cache['as:escrule'].data) || { days: 14, dayBasis: 'CALENDAR' }; PL.form({ title: 'Review escalation rule', sub: 'Counted from the end of the review period', fields: [{ k: 'days', label: 'Escalate a manager appraisal that is still not complete this many days after the review period ends', type: 'number', min: 1, max: 365, step: 1, required: true, span2: true }, { k: 'basis', label: 'Count', type: 'select', required: true, options: [{ value: 'CALENDAR', label: 'Calendar days (every day)' }, { value: 'BUSINESS', label: 'Business days (Monday to Friday)' }], span2: true }], initial: { days: r.days, basis: r.dayBasis }, submitLabel: 'Save rule', doneTitle: 'Escalation rule saved', after: () => { PL.invalidate('as:escrule'); PL.asRefresh('as:jobs'); },
  onSubmit: async (v) => { await PL.put('/performance/settings', { settings: { 'notifications.reviewEscalationDays': Number(v.days), 'notifications.reviewEscalationDayBasis': v.basis } }); return `Appraisals escalate ${v.days} ${v.basis === 'BUSINESS' ? 'business' : 'calendar'} days after the period ends.`; } }); };
PL.actions['as-run-esc'] = (el) => PL.impBusy(el, async () => { try { const r = await PL.post(`${PL.AS}/notifications/jobs/overdue-escalations`, {}); toast('Escalation job ran', `${r.eligible} overdue review(s): ${r.sent} sent, ${r.duplicates} already sent this window.`); } catch (e) { toast('Job not run', PL.msg(e)); } PL.invalidate('as:jobs', 'as:nlog', 'as:escrule'); PL.redraw(); });
PL.actions['as-ret-search'] = () => { const s = PL.asState(); const hid = document.querySelector('input[name="asEmployee"]'); const pl = document.querySelector('[data-pl-change="as-field"][data-k="employeeId"]'); s.employeeId = (hid && hid.value) || (pl && pl.value) || ''; PL.invalidate(`as:hist:${s.employeeId}`); PL.redraw(); };
PL.actions['as-ret-approve'] = (el) => PL.form({ title: 'Approve retention policy', sub: el.dataset.type, fields: [{ k: 'retentionYears', label: 'Retention (years)', type: 'number', min: 1, max: 50, step: 1, required: true }, { k: 'archiveRoles', label: 'Roles that may archive (comma separated)', required: true, span2: true }], initial: { retentionYears: el.dataset.years, archiveRoles: el.dataset.roles }, submitLabel: 'Approve', doneTitle: 'Policy approved', after: () => PL.asRefresh('as:ret'),
  onSubmit: async (v) => { const p = await PL.put(`${PL.AS}/retention/policies/${encodeURIComponent(el.dataset.type)}`, { retentionYears: Number(v.retentionYears), archiveRoles: String(v.archiveRoles).split(',').map((x) => x.trim()).filter(Boolean) }); return `${p.retentionYears} years, approved by ${p.approvedBy}.`; } });
PL.actions['as-ret-archive'] = (el) => PL.confirm({ title: 'Archive signed review', reason: 'Reason for archiving', confirmLabel: 'Archive', body: 'The review stays retrievable by authorised users and cannot be deleted during the retention period.', doneTitle: 'Archived', after: () => PL.asRefresh('as:hist'),
  onConfirm: async (v) => { const r = await PL.post(`${PL.AS}/retention/reviews/${encodeURIComponent(el.dataset.id)}/archive`, { reason: v.reason }); return `Archived; retained until ${PL.fmtDate(r.retainUntil)}.`; } });

// ------------------------------------------------------------------------------------------------ reviews: source data status + busy PDF download
PL.actions['rv-pdf'] = (el) => PL.impBusy(el, async () => { try { const link = await PL.post(`/performance-reviews/${el.dataset.id}/document-link`, {}); await window.__PERF_HTTP__.download(link.path, 'performance-review.pdf'); } catch (e) { toast('Not downloaded', PL.msg(e)); } });
PL.rvSourcesHtml = (d, reviewId) => {
  if (!d || !d.kpis || !d.kpis.length) return '';
  const rows = d.kpis.map((k) => `<tr><td>${h(k.kpi)}</td><td>${h(k.source)}</td><td>${h(PL.fmtDateTime(k.lastSyncedAt))}</td><td>${PL.asFresh(k)}</td><td style="text-align:right">${h(PL.num(k.lastVerifiedActual, 2))}</td></tr>`).join('');
  const ex = (d.exceptions || []).map((x) => `<p class="muted" style="font-size:12px">Exception approved by ${h(x.approvedBy)} · ${h(PL.fmtDateTime(x.approvedAt))}: ${h(x.reason)}</p>`).join('');
  const canEx = d.blocking && d.blocking.length && (PL.isOrg ? PL.isOrg() : false);
  return `<div class="divider"></div><h4 style="margin:0 0 6px">KPI source data</h4>${d.blocking && d.blocking.length ? `<div class="notice pl-error" role="alert"><div><strong>Finalising is blocked</strong><p>${d.blocking.length} KPI${d.blocking.length === 1 ? ' is' : 's are'} not verified. Refresh the source, or record an approved data-source exception.</p></div></div>` : ''}<table class="table"><thead><tr><th>KPI</th><th>Source</th><th>Last synced</th><th>Status</th><th style="text-align:right">Last verified</th></tr></thead><tbody>${rows}</tbody></table>${ex}${canEx ? `<p>${PL.btn('Record data-source exception', 'rv-src-exception', '', 'alert', `data-id="${h(reviewId)}"`)}</p>` : ''}`;
};
if (PL.rvDetail && !PL.rvDetail.__src) {
  const base = PL.rvDetail;
  PL.rvDetail = (id) => {
    base(id);
    const key = `rvsrc:${id}`;
    /* PM-12-007: the source status is read again each time the review is opened (a feed may have failed or recovered since), not kept from the first look. */
    { const old = PL.cache[key]; if (old && old.state === 'ok' && Date.now() - (old.at || 0) > 3000) delete PL.cache[key]; }
    const e = PL.cache[key] || PL.res(key, () => PL.get(`${PL.AS}/reviews/${encodeURIComponent(id)}/data-sources`)); if (!e.at) e.at = Date.now();
    const paint = () => { const body = document.querySelector('#modalLayer .modal-body'); if (!body || PL.rvOpenId !== id || body.querySelector('[data-rv-src]')) return; const html = e.state === 'ok' ? PL.rvSourcesHtml(e.data, id) : ''; if (html) body.insertAdjacentHTML('beforeend', `<div data-rv-src>${html}</div>`); };
    if (e.state === 'ok') paint(); else if (e.pending) e.pending.then(paint);
  };
  PL.rvDetail.__src = true;
}
PL.actions['rv-src-exception'] = (el) => PL.form({ title: 'Approve data-source exception', sub: 'The review may then be finalised on the last verified values', fields: [{ k: 'reason', label: 'Reason (at least 20 characters)', type: 'textarea', required: true, span2: true, maxlength: 2000 }], submitLabel: 'Approve exception', doneTitle: 'Exception recorded', after: () => { PL.invalidate(`rvsrc:${el.dataset.id}`, `review:${el.dataset.id}`); PL.rvDetail(el.dataset.id); },
  onSubmit: async (v) => { await PL.post(`${PL.AS}/reviews/${encodeURIComponent(el.dataset.id)}/source-exception`, { reason: v.reason }); return 'The review can now be finalised on the last verified values.'; } });
