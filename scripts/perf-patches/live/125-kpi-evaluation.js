/* KPI evaluation (/performance/kpi-evaluation): UAT PM-04-013..018 and PM-05-002..020.
 * Server: /api/performance/kpi-evaluation. A sheet holds one person's KPI results for a period (optionally tied to a
 * review): target, actual, direction, unit, allowed range, weight and tolerance per KPI; achievement at full precision
 * (2-decimal display) capped by the policy version for the period; the suggested four-point rating with its exact
 * description; saved ratings with the policy versions they were judged under; submit, lock (sign) and CSV export. */
PL.KE = '/performance/kpi-evaluation';
PL.keState = () => {
  if (!PL.ui.ke) { let sel = null; try { sel = sessionStorage.getItem('perf.ke.sel'); } catch (_) { /* private mode */ } PL.ui.ke = { sel }; }
  return PL.ui.ke;
};
PL.keSelect = (id) => { PL.keState().sel = id; try { sessionStorage.setItem('perf.ke.sel', id); } catch (_) { /* optional */ } };
PL.KE_STATUS = { SUGGESTED: 'Suggested', NOT_RATED: 'Not rated', PENDING_POLICY: 'Pending policy', PROPOSED: 'Proposed', VALIDATED: 'Validated', RATED: 'Rated' };
PL.KE_UNITS = [['currency', 'Currency (USD)'], ['percent', 'Percent'], ['number', 'Count'], ['days', 'Days'], ['hours', 'Hours'], ['score', 'Score']];
/* Sidebar switch: set to true to show "KPI evaluation" in the Performance group again. The page, its address and its records stay either way. */
PL.SHOW_KPI_EVALUATION = false;
try {
  const perf = PL.SHOW_KPI_EVALUATION && (navGroups.find((g) => g.group === 'Performance') || navGroups[0]);
  if (perf && !navGroups.some((g) => g.items.some((i) => i[0] === 'kpiEvaluation'))) perf.items.push(['kpiEvaluation', 'KPI evaluation', 'target']);
} catch (_) { /* the page still opens from its address */ }

PL.keList = () => PL.res('ke:list', () => PL.get(`${PL.KE}/sheets`));
PL.keSheet = (id) => PL.res('ke:' + id, () => PL.get(`${PL.KE}/sheets/${id}`));
PL.keFlag = (f) => PL.badge(f.resolvedBy ? `${PL.label(f.code)} (${f.resolvedBy})` : PL.label(f.code), f.blocking ? 'red' : f.resolvedBy ? 'green' : 'amber');
PL.keBusy = async (el, fn) => { if (el && (el.classList.contains('pl-busy') || el.disabled)) return; if (el) { el.classList.add('pl-busy'); el.disabled = true; } try { await fn(); } finally { if (el && el.isConnected) { el.classList.remove('pl-busy'); el.disabled = false; } } };
PL.keAfter = () => () => { const id = PL.keState().sel; PL.invalidate('ke:list'); if (id) PL.invalidate('ke:' + id); PL.redraw(); };

PL.pages.kpiEvaluation = () => {
  const s = PL.keState();
  const head = PL.head('Performance', 'KPI evaluation', 'Achievement, caps and ratings per KPI, judged under the policy versions in force for the period.',
    `${PL.btn('New evaluation', 'ke-new', 'primary', 'plus')}`);
  const e = PL.keList();
  const gate = PL.gate(e, { key: 'ke:list', errorTitle: 'KPI evaluations could not be loaded' });
  if (gate) return `<div class="page">${head}${gate}</div>`;
  const rows = e.data || [];
  if (rows.length && !rows.some((r) => r.id === s.sel)) s.sel = rows[0].id;
  const picker = rows.length ? `<div class="list">${rows.map((r) => `<div class="list-row" data-pl="ke-pick" data-id="${h(r.id)}" style="cursor:pointer${r.id === s.sel ? ';background:var(--soft,#f3f6ff)' : ''}"><div class="list-main"><strong>${h(r.title)}</strong><span>${h(r.periodLabel || '')} ${h(PL.fmtDate(r.periodStart))} – ${h(PL.fmtDate(r.periodEnd))}${r.policyScope !== 'organisation' ? ' · ' + h(r.policyScope) : ''}</span></div>${PL.badge(PL.label(r.status), r.status === 'LOCKED' ? 'green' : r.status === 'SUBMITTED' ? 'amber' : 'blue')}</div>`).join('')}</div>` : PL.empty('No KPI evaluations yet.');
  return `<div class="page">${head}<div style="display:grid;grid-template-columns:minmax(220px,300px) 1fr;gap:16px;align-items:start">${PL.section('Evaluations', `${rows.length} visible to you`, picker)}<div>${s.sel ? PL.keDetail(s.sel) : ''}</div></div></div>`;
};

PL.keDetail = (id) => {
  PL.scaleLoad();
  const e = PL.keSheet(id);
  const gate = PL.gate(e, { key: 'ke:' + id, errorTitle: 'The evaluation could not be loaded' });
  if (gate) return gate;
  const d = e.data; const locked = d.status === 'LOCKED'; const can = d.canEdit || {};
  const p = d.policies;
  const tiles = PL.tiles([
    ['Period', h(d.periodLabel || PL.fmtDate(d.periodEnd)), `${PL.fmtDate(d.periodStart)} – ${PL.fmtDate(d.periodEnd)}`],
    ['Weights', `${d.summary.weightTotalDisplay}%`, d.summary.weightTotalDisplay === '100.00' ? 'Total 100%' : 'Must be 100% to lock'],
    ['Weighted achievement', d.summary.weightedAchievementDisplay != null ? `${d.summary.weightedAchievementDisplay}%` : '—', `${d.summary.countedLines} of ${d.summary.lines} KPIs counted`],
    ['Weighted rating', d.summary.weightedRating != null ? String(d.summary.weightedRating) : '—', d.summary.weightedRatingLabel || PL.KE_STATUS[d.summary.weightedRatingStatus] || ''],
    ['Status', PL.label(d.status), locked ? `Locked ${PL.fmtDate(d.lockedAt)}` : d.hrValidationRequired ? 'HR validation required' : ''],
  ], 5);
  const pol = `<div class="muted" style="margin:8px 0 12px">Achievement cap <strong>${h(p.cap.value)}%</strong>${p.cap.frozen ? ' (frozen at signing)' : p.cap.effectiveFrom ? ` (version from ${h(PL.fmtDate(p.cap.effectiveFrom))})` : ' (default)'} · Tolerance ${p.tolerance.value != null ? `<strong>±${h(p.tolerance.value)} achievement points</strong> (${h(p.tolerance.scope)}${p.tolerance.effectiveFrom ? ', version from ' + h(PL.fmtDate(p.tolerance.effectiveFrom)) : ''}${p.tolerance.versionId ? ', policy ' + h(String(p.tolerance.versionId).slice(0, 8)) : ''})` : '<strong>not configured</strong>'} · Rating 1 rule: ${h(PL.label(p.ratingOneRule.value))} · Zero actual on MIN: ${h(PL.label(p.zeroActualMin.value))}</div>`;
  // P1: a missing rating tolerance is shown prominently, never hidden behind a fallback.
  const capMissing = p.cap.notConfigured ? `<div class="notice pl-error" role="alert"><div><strong>Achievement cap not configured: set in Settings</strong><p>No approved organisation cap is in force; achievements are held at the system ceiling of ${h(p.cap.value)}% until one is set.</p></div></div>` : '';
  const polMissing = p.tolerance.value == null && !locked ? `<div class="notice pl-error" role="alert"><div><strong>Rating tolerance not configured: set in Settings</strong><p>No variance tolerance is approved for this scope, so suggested ratings stay "Pending policy" until it is set.</p></div></div>` : '';
  const blockers = d.blockers.length && !locked ? `<div class="notice pl-error" role="status"><div><strong>Not ready to lock</strong><p>${d.blockers.map((b) => `${h(b.title)}: ${h(b.message)}`).join('<br>')}</p></div></div>` : '';
  const rowsHtml = d.lines.map((l) => {
    const v = l.evaluation;
    const c4 = v.achievement == null ? null : Number(v.achievement).toFixed(4);
    const ach = v.achievementDisplay == null ? '—' : (v.capApplied ? `${h(v.achievementDisplay)}% <span class="muted">(raw ${h(v.achievementRawDisplay)}%, capped at ${h(v.capPct)}%)</span>` : `${h(v.achievementDisplay)}%`) + (c4 && c4.replace(/0+$/, '').replace(/\.$/, '') !== v.achievementDisplay.replace(/0+$/, '').replace(/\.$/, '') ? `<div class="muted pl-sub">component ${h(c4)}%</div>` : '');
    const sug = v.suggestedRating != null ? `<strong>${v.suggestedRating}</strong> ${h(v.suggestedLabel || '')}` : '';
    const acts = locked ? '' : [
      l.kind === 'QUANTITATIVE' ? PL.btn('Actual', 'ke-actual', '', '', `data-id="${h(l.id)}"`) : PL.btn('Propose', 'ke-propose', '', '', `data-id="${h(l.id)}"`),
      PL.btn('Evidence', 'ke-evidence', '', '', `data-id="${h(l.id)}"`),
      can.manager && (l.kind === 'QUALITATIVE' ? l.proposedRating != null && !l.validatedAt : l.actualStatus === 'OUT_OF_RANGE' && !l.validatedAt) ? PL.btn('Validate', 'ke-validate', '', '', `data-id="${h(l.id)}"`) : '',
      l.kind === 'QUANTITATIVE' ? PL.btn('Suggest rating', 'ke-suggest', '', '', `data-id="${h(l.id)}"`) : '',
      can.manager ? PL.btn('Rate', 'ke-rate', '', '', `data-id="${h(l.id)}"`) : '',
    ].join(' ');
    return `<tr><td><strong>${h(l.title)}</strong><div class="muted pl-sub">${l.kind === 'QUALITATIVE' ? 'Qualitative' : `Target type ${h(l.direction)} (${l.direction === 'MIN' ? 'lower is better' : 'higher is better'}) · ${h(v.basis)}`}${l.unitLabel ? ' · Unit ' + h(l.unitLabel) : ''}${l.valueMin != null || l.valueMax != null ? ` · allowed ${h(l.valueMin ?? '−∞')} to ${h(l.valueMax ?? '∞')}` : ''}</div></td>
      <td style="text-align:right">${l.weight != null ? h(Number(l.weight).toFixed(2)) + '%' : '—'}</td><td style="text-align:right">${l.target != null ? h(l.target) : '—'}</td>
      <td style="text-align:right">${l.actual == null ? `<span class="muted">${h(v.actualDisplay)}</span>` : h(l.actual)}${l.actualStatus === 'CONFIRMED_ZERO' ? ' <span class="muted">(confirmed zero)</span>' : ''}${l.actualAt ? `<div class="muted pl-sub">${h(l.actualPeriod || '')} · saved by ${h(l.actualBy || '—')}, ${h(PL.fmtDateTime(l.actualAt))}</div>` : ''}</td>
      <td style="text-align:right">${ach}</td><td style="text-align:right">${v.contributionDisplay != null ? h(v.contributionDisplay) : '—'}</td>
      <td>${sug}<div>${PL.badge(PL.KE_STATUS[v.ratingStatus] || PL.label(v.ratingStatus), v.ratingStatus === 'SUGGESTED' || v.ratingStatus === 'VALIDATED' ? 'green' : v.ratingStatus === 'PENDING_POLICY' ? 'red' : 'amber')}</div></td>
      <td>${l.rawRating != null ? `<strong>${l.rawRating}</strong> ${h(v.ratingLabel || '')}${l.manualAllocation ? ' ' + PL.badge('Manual allocation', 'amber') : ''}${!l.manualAllocation && v.suggestedRating != null && l.rawRating !== v.suggestedRating ? ' ' + PL.badge(`Override of suggested ${v.suggestedRating}`, 'amber') : ''}${l.ratingRationale ? `<div class="muted pl-sub" style="max-width:300px;white-space:normal">${h(String(l.ratingRationale).slice(0, 120))}${String(l.ratingRationale).length > 120 ? '…' : ''}</div>` : ''}${l.ratedBy ? `<div class="muted pl-sub">Rated by ${h(l.ratedBy)}, ${h(PL.fmtDateTime(l.ratedAt))}</div>` : ''}${l.ratingSnapshot ? `<div class="muted pl-sub">Cap ${h(l.ratingSnapshot.cap.value)}%, tolerance ${l.ratingSnapshot.tolerance.value != null ? '±' + h(l.ratingSnapshot.tolerance.value) : 'none'}${l.ratingSnapshot.tolerance.versionId ? ' (policy ' + h(String(l.ratingSnapshot.tolerance.versionId).slice(0, 8)) + ')' : ''}</div>` : ''}` : '—'}</td>
      <td>${v.flags.map(PL.keFlag).join(' ')}${l.evidence.length ? `<div class="muted pl-sub">${l.evidence.map((x) => x.url ? `<a href="${h(x.url)}" target="_blank" rel="noopener">${h(x.label)}</a>` : h(x.label)).join(', ')}</div>` : ''}</td>
      <td style="white-space:nowrap">${acts} ${PL.btn('History', 'ke-history', '', '', `data-id="${h(l.id)}"`)}</td></tr>`;
  }).join('');
  const table = d.lines.length ? `<div class="table-wrap"><table><thead><tr><th>KPI</th><th>Weight</th><th>Target</th><th>Actual</th><th>Achievement</th><th>Contribution</th><th>Suggested</th><th>Rating</th><th>Flags / evidence</th><th></th></tr></thead><tbody>${rowsHtml}</tbody></table></div>` : PL.empty('No KPIs on this evaluation yet.');
  const acts = `${locked ? '' : PL.btn('Add KPI', 'ke-line', '', 'plus')}${!locked && can.subject ? PL.btn('Submit', 'ke-submit') : ''}${!locked && can.manager ? PL.btn('Lock and sign', 'ke-lock', 'primary') : ''}${d.lines.length ? PL.btn('Dashboard and trend', 'ke-views', '', 'refresh') : ''}${PL.btn('Export workbook', 'ke-xlsx', '', 'download')}${PL.btn('Export CSV', 'ke-csv', '', 'download')}`;
  return PL.section(d.title, d.reviewId ? 'Attached to a performance review' : 'KPI evaluation', `${tiles}${pol}${capMissing}${polMissing}${blockers}${table}${PL.keViews(d)}`, `<div class="actions">${acts}</div>`);
};

PL.actions['ke-pick'] = (el) => { PL.keSelect(el.dataset.id); PL.redraw(); };
PL.keCur = () => { const id = PL.keState().sel; const e = PL.cache['ke:' + id]; return e && e.data; };
PL.keLine = (id) => (PL.keCur().lines || []).find((l) => l.id === id);

PL.actions['ke-new'] = () => PL.form({ title: 'New KPI evaluation', sub: 'One person and one period. Attach it to a review to block that review\'s finalisation while items are open.', wide: true, submitLabel: 'Create', doneTitle: 'Evaluation created',
  fields: [
    { k: 'title', label: 'Title', required: true, maxlength: 200, span2: true },
    { k: 'subjectUserId', label: 'Employee', type: 'user', required: true },
    { k: 'reviewId', label: 'Review id (optional)', maxlength: 64 },
    { k: 'periodLabel', label: 'Period label', maxlength: 60, placeholder: '2027-Q1' },
    { k: 'periodStart', label: 'Period start', type: 'date', required: true }, { k: 'periodEnd', label: 'Period end', type: 'date', required: true },
    { k: 'policyScope', label: 'Policy scope', maxlength: 120, placeholder: 'organisation' },
  ],
  onSubmit: async (v) => { const r = await PL.post(`${PL.KE}/sheets`, { ...v, reviewId: v.reviewId || undefined, policyScope: v.policyScope || undefined }); PL.keSelect(r.id); return `${r.title} was created.`; },
  after: PL.keAfter() });

PL.actions['ke-line'] = () => PL.form({ title: 'Add KPI', sub: PL.keCur().title, wide: true, submitLabel: 'Add KPI', doneTitle: 'KPI added',
  fields: [
    { k: 'title', label: 'KPI', required: true, maxlength: 200, span2: true },
    { k: 'kind', label: 'Kind', type: 'select', blank: false, options: [{ value: 'QUANTITATIVE', label: 'Quantitative (target and actual)' }, { value: 'QUALITATIVE', label: 'Qualitative (rubric and evidence)' }] },
    { k: 'direction', label: 'Direction', type: 'select', options: [{ value: 'MAX', label: 'MAX: higher is better (Actual / Target)' }, { value: 'MIN', label: 'MIN: lower is better (Target / Actual)' }] },
    { k: 'unit', label: 'Unit', type: 'select', options: PL.KE_UNITS.map(([value, label]) => ({ value, label })) },
    { k: 'target', label: 'Target', maxlength: 30 }, { k: 'weight', label: 'Weight (%)', maxlength: 12 },
    { k: 'tolerancePts', label: 'Tolerance (achievement points, blank = policy)', maxlength: 12 },
    { k: 'valueMin', label: 'Lowest allowed actual', maxlength: 30 }, { k: 'valueMax', label: 'Highest allowed actual', maxlength: 30 },
    { k: 'rubric', label: 'Narrative rubric (qualitative)', type: 'textarea', span2: true, maxlength: 4000 },
  ],
  onSubmit: async (v) => { const body = {}; Object.entries(v).forEach(([k, x]) => { if (x !== '' && x != null) body[k] = x; }); if (body.kind === 'QUALITATIVE') delete body.direction; await PL.post(`${PL.KE}/sheets/${PL.keState().sel}/lines`, body); return `${v.title} was added.`; },
  after: PL.keAfter() });

PL.actions['ke-actual'] = (el) => { const l = PL.keLine(el.dataset.id); PL.form({ title: 'Record actual', sub: `${l.title} · ${l.direction} · ${l.unitLabel || 'no unit'}${l.valueMax != null ? ' · highest allowed ' + l.valueMax : ''}`, submitLabel: 'Save actual', doneTitle: 'Actual saved',
  fields: [
    { k: 'target', label: `Target${l.unitLabel ? ' (' + l.unitLabel + ')' : ''}`, maxlength: 30, initial: l.target },
    { k: 'actual', label: `Actual${l.unitLabel ? ' (' + l.unitLabel + ')' : ''}`, maxlength: 30, initial: l.actual },
    { k: 'unit', label: 'Entered in', type: 'select', blank: false, options: PL.KE_UNITS.map(([value, label]) => ({ value, label })) },
    { k: 'confirmZero', label: 'This zero is deliberate (nothing was achieved)', type: 'checkbox' },
    { k: 'explanation', label: 'Explanation (needed above the allowed range)', type: 'textarea', span2: true, maxlength: 2000 },
    { k: 'exception', label: 'No actual yet: exception reason', type: 'textarea', span2: true, maxlength: 2000 },
    { k: 'note', label: 'Note', type: 'textarea', span2: true, maxlength: 1000 },
  ], initial: { target: l.target ?? '', actual: l.actual || '', unit: l.unit || 'number' },
  onSubmit: async (v) => { const body = { unit: v.unit, target: v.target !== '' && v.target != null ? v.target : undefined, note: v.note || undefined, explanation: v.explanation || undefined, confirmZero: !!v.confirmZero }; if (v.actual === '' && v.exception) body.exception = v.exception; else body.actual = v.actual; await PL.put(`${PL.KE}/lines/${l.id}/actual`, body); return 'The actual and its recalculated achievement were saved.'; },
  after: PL.keAfter() }); };

PL.actions['ke-evidence'] = (el) => { const l = PL.keLine(el.dataset.id); PL.form({ title: 'Add evidence', sub: l.title, submitLabel: 'Add evidence', doneTitle: 'Evidence added',
  fields: [{ k: 'label', label: 'Title', required: true, maxlength: 200, span2: true }, { k: 'url', label: 'Link or uploaded file path', maxlength: 1000, span2: true }, { k: 'note', label: 'Note', type: 'textarea', span2: true, maxlength: 2000 }],
  onSubmit: async (v) => { await PL.post(`${PL.KE}/lines/${l.id}/evidence`, v); return 'Evidence attached.'; }, after: PL.keAfter() }); };

/* PL.KE_RATINGS (the rating choices) is defined in 00-core.js from the rating scale in force. */
PL.actions['ke-propose'] = (el) => { const l = PL.keLine(el.dataset.id); PL.form({ title: 'Propose rating', sub: `${l.title}${l.rubric ? ' · ' + l.rubric : ''}`, submitLabel: 'Propose', doneTitle: 'Rating proposed',
  fields: [{ k: 'rating', label: 'Rating', type: 'select', required: true, options: PL.KE_RATINGS.map(([value, label]) => ({ value: String(value), label: `${value} – ${label}` })) }, { k: 'note', label: 'Review notes', type: 'textarea', required: true, span2: true, maxlength: 2000 }],
  onSubmit: async (v) => { await PL.put(`${PL.KE}/lines/${l.id}/proposal`, { rating: Number(v.rating), note: v.note }); return 'Proposed for manager validation.'; }, after: PL.keAfter() }); };

PL.actions['ke-validate'] = (el) => { const l = PL.keLine(el.dataset.id); const ev = l.evidence.map((x) => `${x.label}${x.note ? ' – ' + x.note : ''}`).join('; ');
  PL.confirm({ title: 'Validate', sub: `${l.title} · ${l.kind === 'QUALITATIVE' ? `proposed ${l.proposedRating} – ${l.evaluation.suggestedLabel || ''}` : `actual ${l.actual}: ${l.exceptionReason || ''}`}${ev ? ' · evidence: ' + ev : ''}`, reason: 'Note', reasonRequired: false, confirmLabel: 'Validate', doneTitle: 'Validated',
    onConfirm: async (v) => { await PL.post(`${PL.KE}/lines/${l.id}/validate`, { note: v.reason }); return 'Validated.'; }, after: PL.keAfter() }); };

PL.actions['ke-suggest'] = (el) => PL.keBusy(el, async () => {
  try {
    const d = await PL.get(`${PL.KE}/sheets/${PL.keState().sel}`); const l = d.lines.find((x) => x.id === el.dataset.id); const v = l.evaluation; const pol = d.policies;
    const c4 = v.achievement == null ? null : Number(v.achievement).toFixed(4).replace(/0+$/, '').replace(/\.$/, '');
    const body = `<div class="metric-pair"><div class="metric-box"><span>Target</span><strong>${h(l.target ?? '—')}</strong><div class="muted pl-sub">${h(l.direction)} · ${h(v.basis)}</div></div><div class="metric-box"><span>Actual</span><strong>${h(v.actualDisplay)}</strong></div></div>
      <div class="metric-pair" style="margin-top:8px"><div class="metric-box"><span>Calculated achievement</span><strong id="keSuggestAch">${v.achievementDisplay != null ? h(v.achievementDisplay) + '%' : '—'}</strong>${c4 ? `<div class="muted pl-sub">full precision ${h(c4)}%</div>` : ''}</div>
      <div class="metric-box"><span>Variance tolerance</span><strong>${pol.tolerance.value != null ? '±' + h(pol.tolerance.value) + ' achievement points' : 'not configured'}</strong><div class="muted pl-sub">${pol.tolerance.value != null ? h(pol.tolerance.scope) + (pol.tolerance.effectiveFrom ? ', version from ' + h(PL.fmtDate(pol.tolerance.effectiveFrom)) : '') : 'Set it in Settings'}</div></div></div>
      <div class="notice ${v.ratingStatus === 'SUGGESTED' ? '' : 'pl-error'}" style="margin-top:12px" id="keSuggestOut"><div><strong>${v.suggestedRating != null ? `Raw suggested rating is ${h(v.suggestedRating)}` : v.ratingStatus === 'PENDING_POLICY' ? 'Rating pending policy' : 'No rating suggested'}</strong><p>${v.suggestedRating != null ? h(v.suggestedLabel || '') : v.ratingStatus === 'PENDING_POLICY' ? 'The variance tolerance is not configured, so this system does not decide between 5 and 6 (or 2 and 3). A manager can record a manual allocation with a justification.' : h(v.flags.map((f) => f.message).join(' ') || 'Record the actual first.')}</p></div></div>`;
    modal('Suggested rating', l.title, body, '<button class="btn" data-action="close-overlays" type="button">Close</button>');
  } catch (e) { toast('Suggestion not loaded', PL.msg(e)); }
});

PL.actions['ke-rate'] = (el) => { const l = PL.keLine(el.dataset.id); const v = l.evaluation; const rules = (PL.keCur().policies.justification || {}).rules || {}; const sc = PL.keCur().policies.ratingScale; const range = PL.scaleRange(sc) || '1–6'; const KR = PL.scaleLevelsOf(sc).map((x) => [Number(x.value), x.description]);
  const lo = Math.min(...KR.map((r) => r[0])); const hi = Math.max(...KR.map((r) => r[0]));
  const need = (n) => { const r = rules[String(n)] || {}; const lvl = KR.find((x) => x[0] === n); return { min: r.minChars || 0, ev: !!r.evidence, lvl }; };
  const hint = (val) => {
    if (val === '') return `Allowed range ${range}, whole numbers only.`;
    const n = Number(val);
    if (!Number.isFinite(n)) return `Not a number. Allowed range ${range}.`;
    if (n < lo || n > hi) return `${val} is outside the allowed range ${range}.`;
    if (!Number.isInteger(n)) return `${val} is not a whole number. Ratings are whole numbers ${range}; half points are not enabled.`;
    const q = need(n); const parts = [`${n} = ${q.lvl ? q.lvl[1] : ''}.`];
    if (v.suggestedRating != null && n !== v.suggestedRating) parts.push(`Differs from the suggested ${v.suggestedRating}: this is recorded as an override and needs a reason (20+ characters).`);
    if (q.min) parts.push(`Needs a written justification of ${q.min}+ characters.`);
    if (q.ev) parts.push(l.evidence.length ? 'Evidence already attached.' : 'Needs at least one evidence item.');
    return parts.join(' ');
  };
  PL.form({ title: 'Save rating', sub: `${l.title} · ${v.suggestedRating != null ? `suggested ${v.suggestedRating} – ${v.suggestedLabel}` : 'no suggestion: manual allocation with justification'}`, submitLabel: 'Save rating', doneTitle: 'Rating saved', wide: true,
    fields: [
      { k: 'rating', label: `Raw rating (${range})`, type: 'number', step: 'any', required: true, placeholder: `${lo} to ${hi}` },
      { k: 'rationale', label: 'Justification', type: 'textarea', span2: true, rows: 5, maxlength: 4000 },
      { k: 'evLabel', label: 'Evidence title (attach with this rating)' }, { k: 'evUrl', label: 'Evidence link or file path' },
    ],
    extra: `<div class="notice full" id="keRateHint" style="grid-column:1/-1"><div><strong>Rating rules</strong><p></p></div></div>`,
    initial: { rating: String(l.rawRating || v.suggestedRating || ''), rationale: l.ratingRationale || '' },
    validate: (x) => { const n = Number(x.rating); if (!Number.isFinite(n) || n < lo || n > hi || !Number.isInteger(n)) return hint(x.rating); return ''; },
    onSubmit: async (x) => { const body = { rating: Number(x.rating), rationale: x.rationale }; if (x.evLabel || x.evUrl) body.evidence = { label: x.evLabel || x.evUrl, url: x.evUrl || undefined }; await PL.put(`${PL.KE}/lines/${l.id}/rating`, body); return 'The rating and the policy versions it was judged under were saved.'; }, after: PL.keAfter() });
  const inp = document.getElementById('plf-rating'); const out = document.querySelector('#keRateHint p'); const area = document.getElementById('plf-rationale');
  const paint = () => { if (!out) return; const t = hint(inp.value.trim()); const n = Number(inp.value); const q = Number.isInteger(n) ? need(n) : { min: 0 }; out.textContent = `${t}${q.min ? ` (${(area.value || '').trim().length} of ${q.min} characters written)` : ''}`; };
  if (inp) { inp.addEventListener('input', paint); if (area) area.addEventListener('input', paint); paint(); }
};

PL.actions['ke-history'] = async (el) => PL.keBusy(el, async () => {
  const l = PL.keLine(el.dataset.id);
  try {
    const rows = await PL.get(`${PL.KE}/lines/${l.id}/history`);
    const body = rows.length ? `<div class="list">${rows.map((r) => `<div class="list-row"><div class="list-main"><strong>${h(PL.label(r.action))} · ${h(r.actor || '—')}</strong><span>${h(PL.fmtDateTime(r.at))}${r.after && r.after.actual !== undefined ? ` · actual ${h(r.after.actual ?? 'none')}${r.after.unit ? ' ' + h(r.after.unit) : ''}${r.after.status ? ' (' + h(PL.label(r.after.status)) + ')' : ''}` : ''}${r.after && r.after.rating != null ? ` · rating ${h(r.after.rating)}` : ''}${r.after && r.after.suggested != null && r.after.rating != null ? ` · suggested ${h(r.after.suggested)}${r.after.override ? ' (override)' : ''}` : ''}${r.after && r.after.rationale ? ' · rationale: ' + h(r.after.rationale) : ''}${r.after && Array.isArray(r.after.evidence) && r.after.evidence.length ? ' · evidence: ' + r.after.evidence.map((e) => h(e.label)).join(', ') : ''}</span></div></div>`).join('')}</div>` : PL.empty('No changes recorded.');
    modal('History', l.title, body, '<button class="btn" data-action="close-overlays" type="button">Close</button>');
  } catch (e) { toast('History not loaded', PL.msg(e)); }
});

PL.actions['ke-submit'] = (el) => PL.keBusy(el, async () => {
  try { const r = await PL.post(`${PL.KE}/sheets/${PL.keState().sel}/submit`, {}); toast('Submitted', r.hrValidationRequired ? `Flagged for HR validation: ${r.flagged.map((f) => f.title).join(', ')}.` : 'Your KPI results were submitted.'); PL.keAfter()(); }
  catch (e) { toast('Not submitted', PL.msg(e)); }
});
PL.actions['ke-lock'] = (el) => PL.keBusy(el, async () => {
  try { await PL.post(`${PL.KE}/sheets/${PL.keState().sel}/lock`, {}); toast('Locked and signed', 'Results, ratings and the achievement cap version are now fixed.'); PL.keAfter()(); }
  catch (e) { toast('Not locked', PL.msg(e)); }
});
PL.actions['ke-xlsx'] = (el) => PL.keBusy(el, async () => { try { await PL.http().download(`${PL.KE}/sheets/${PL.keState().sel}/export.xlsx`, 'kpi-evaluation.xlsx'); } catch (e) { toast('Not downloaded', PL.msg(e)); } });
PL.actions['ke-csv'] = (el) => PL.keBusy(el, async () => { try { await PL.http().download(`${PL.KE}/sheets/${PL.keState().sel}/export.csv`, 'kpi-evaluation.csv'); } catch (e) { toast('Not downloaded', PL.msg(e)); } });

/* Dashboard and trend (PM-04 step 4): the line as the sheet, the BSC dashboard and the monthly history show it. They all use one formula. */
PL.keViews = (d) => {
  const v = PL.keState().views; if (!v || v.sheetId !== d.id) return '';
  const rows = v.rows.map((r) => `<tr><td><strong>${h(r.title)}</strong><div class="muted pl-sub">${h(r.period)}</div></td>
    <td style="text-align:right">${r.sheet.achievement != null ? h(r.sheet.achievement) + '%' : '—'}</td>
    <td style="text-align:right">${r.dashboard ? (r.dashboard.achievement != null ? h(r.dashboard.achievement) + '%' : `<span class="muted">${h(r.dashboard.status || '—')}</span>`) + `<div class="muted pl-sub">BSC dashboard, ${h(r.dashboard.period)}${r.dashboard.capFrozen ? ' (cap frozen at signing)' : ''}</div>` : '<span class="muted">Not on the dashboard yet</span>'}</td>
    <td>${r.trend.length ? r.trend.map((t) => `${h(t.period)}: <strong>${t.achievement != null ? h(t.achievement) + '%' : h(t.status || '—')}</strong>${t.capped ? ' (capped)' : ''}`).join('<br>') : '<span class="muted">No history yet</span>'}</td>
    <td>${r.same ? PL.badge('Same in every view', 'green') : PL.badge('Views differ', 'red')}</td></tr>`).join('');
  return `<div style="margin-top:16px"><h4 style="margin:0 0 8px">Dashboard and trend</h4><div class="table-wrap"><table><thead><tr><th>KPI</th><th>This evaluation</th><th>Dashboard</th><th>Historic trend (by month)</th><th></th></tr></thead><tbody>${rows}</tbody></table></div><div class="muted pl-sub">Refreshed ${h(PL.fmtDateTime(v.at))}</div></div>`;
};
PL.actions['ke-views'] = (el) => PL.keBusy(el, async () => {
  const d = PL.keCur(); if (!d) return;
  try { const rows = []; for (const l of d.lines.filter((x) => x.kind === 'QUANTITATIVE')) rows.push(await PL.get(`${PL.KE}/lines/${l.id}/views`)); PL.keState().views = { sheetId: d.id, rows, at: new Date().toISOString() }; PL.invalidate('ke:' + d.id); PL.redraw(); }
  catch (e) { toast('Dashboard not loaded', PL.msg(e)); }
});
