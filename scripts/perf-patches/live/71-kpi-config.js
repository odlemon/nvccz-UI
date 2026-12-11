/* Configuration > KPI Management (/performance/kpi-management): the original's registry, detail view (?kpi=<id>) and
 * create / edit dialog over the same KPI registry the Goals & KPIs tab uses.
 * Server: GET /performance/kpi-registry/config, /config/options, /:id/config; POST|PUT /performance/kpi-registry (config: true);
 * POST /:id/duplicate, /:id/deactivate, /:id/activate. Approval steps reuse the kp-submit / kp-approve / ... actions (live/86). */
(() => {
  const K = (PL.kc = { q: '', persp: '', page: 1, SIZE: 25 });
  const API = '/performance/kpi-registry';
  K.FREQ = [['daily', 'Daily'], ['weekly', 'Weekly'], ['monthly', 'Monthly'], ['quarterly', 'Quarterly'], ['semiannual', 'Semi-annual'], ['annually', 'Annual']];
  K.METHOD = { integrated: 'Integration', manual: 'Manual / workflow', workflow: 'Manual / workflow', csv_upload: 'CSV upload', calculated: 'Calculated from child KPIs' };
  K.METHODS = [['integrated', 'Integration'], ['manual', 'Manual / workflow'], ['csv_upload', 'CSV upload'], ['calculated', 'Calculated from child KPIs']];
  K.DIR = [['higher', 'Higher is better'], ['lower', 'Lower is better'], ['band', 'Target band']];
  K.CALC = ['Percentage of total', 'Average', 'Count', 'Period change', 'Ratio', 'Sum', 'Custom formula'];
  K.AGG = [['latest', 'Latest value'], ['average', 'Average'], ['weighted_average', 'Weighted average'], ['sum', 'Sum'], ['max', 'Maximum'], ['min', 'Minimum']];
  K.UNITS = [['percent', 'Percent'], ['currency', 'Currency ($)'], ['number', 'Count'], ['days', 'Days'], ['hours', 'Hours'], ['score', 'Score (pts)']];
  K.EVIDENCE = ['Required', 'Required for overrides', 'Optional', 'Not required'];
  const label = (list, v) => { const hit = list.find((x) => x[0] === v); return hit ? hit[1] : v ? PL.label(v) : '—'; };
  const dash = (v) => (v == null || v === '' ? '—' : v);

  K.value = (k, v) => {
    if (v == null) return '—';
    const n = Number(v).toLocaleString('en-GB', k.decimals == null ? { maximumFractionDigits: 2 } : { minimumFractionDigits: k.decimals, maximumFractionDigits: k.decimals });
    if (k.unit === 'percent') return `${n}%`;
    if (k.unit === 'currency') return `$${n}`;
    if (k.unit === 'days' || k.unit === 'hours') return `${n} ${k.unit}`;
    if (k.unit === 'score') return `${n} pts`;
    return n;
  };
  K.status = (text) => {
    const cls = { Approved: 'approved', 'Pending approval': 'watch', Returned: 'at-risk', Complete: 'active', Missing: 'watch' }[text] || '';
    return `<span class="v20-status ${cls}">${h(text)}</span>`;
  };
  /* The bands follow the direction and the way the system classifies results: at or beyond the warning value is on track. */
  K.bands = (k) => {
    const w = K.value(k, k.warning); const c = K.value(k, k.critical); const none = k.warning == null || k.critical == null;
    if (none) return [['On track', '—'], ['At risk', '—'], ['Critical', '—']];
    if (k.direction === 'lower') return [['On track', `≤ ${w}`], ['At risk', `${w} – ${c}`], ['Critical', `> ${c}`]];
    if (k.direction === 'band') return [['On track', `${K.value(k, k.target)} ± ${w}`], ['At risk', `within ± ${c}`], ['Critical', `beyond ± ${c}`]];
    return [['On track', `${w}+`], ['At risk', `${c} – ${w}`], ['Critical', `< ${c}`]];
  };

  K.list = () => PL.res('kc:list', () => PL.get(`${API}/config`));
  K.opts = () => PL.res('kc:opts', () => PL.get(`${API}/config/options`));
  K.det = (id) => PL.res('kc:d:' + id, () => PL.get(`${API}/${encodeURIComponent(id)}/config`));
  K.id = () => new URLSearchParams(location.search).get('kpi') || '';
  K.drop = () => Object.keys(PL.cache).filter((k) => k.startsWith('kc:')).forEach((k) => PL.invalidate(k));
  /* after a write both views of the registry read it again */
  K.changed = () => { K.drop(); try { PL.invalidate('kpis'); PL.gkDrop('kpm:'); } catch (_) { /* tab never opened */ } PL.redraw(); };

  const metric = (l, v, s) => `<div class="v20-metric"><span>${h(l)}</span><strong>${h(v)}</strong><small>${h(s || '')}</small></div>`;
  const NOEXPORT = '<span data-performance-page-exports="none" hidden></span>';
  const head = (actions) => `<div class="page-head"><div><div class="eyebrow">Configuration</div><h1>KPI Management</h1><p>Configure KPI definitions, formulas, source mappings, targets, thresholds, evidence rules, ownership and approval controls.</p></div><div class="actions">${actions}</div></div>`;

  K.filtered = (rows) => {
    const q = K.q.trim().toLowerCase();
    return rows.filter((r) => (!K.persp || r.perspective === K.persp) && (!q || `${r.code || ''} ${r.name} ${r.owner || ''} ${r.source || ''}`.toLowerCase().includes(q)));
  };
  K.rowsHtml = (data) => {
    const all = K.filtered(data.rows);
    const pages = Math.max(1, Math.ceil(all.length / K.SIZE)); K.page = Math.min(Math.max(1, K.page), pages);
    const slice = all.slice((K.page - 1) * K.SIZE, K.page * K.SIZE);
    const body = slice.length ? slice.map((k) => `<tr data-pl="kc-open" data-id="${h(k.id)}" tabindex="0"><td><strong>${h(dash(k.code))}</strong></td><td><strong>${h(k.name)}</strong><small class="kc-def" title="${h(k.description || '')}">${h(dash(k.description))}</small></td><td>${h(dash(k.perspective))}</td><td>${h(dash(k.companyGoal))}</td><td>${h(dash(k.owner))}</td><td>${h(dash(k.source))}</td><td>${h(label(K.FREQ, k.frequency))}</td><td>${h(K.value(k, k.target))}</td><td>${h(k.updateMethod ? K.METHOD[k.updateMethod] || PL.label(k.updateMethod) : '—')}</td><td>${K.status(k.statusLabel)}</td></tr>`).join('')
      : `<tr><td colspan="10" class="pl-empty-cell">${data.rows.length ? 'No KPIs match this search.' : 'No KPIs are registered yet.'}</td></tr>`;
    const pager = all.length > K.SIZE ? `<div class="table-tools pl-pager" style="justify-content:space-between;padding:10px 15px"><span class="muted">Showing ${(K.page - 1) * K.SIZE + 1}–${Math.min(all.length, K.page * K.SIZE)} of ${all.length}</span><div class="actions"><button class="btn small" data-pl="kc-page" data-to="-1"${K.page <= 1 ? ' disabled' : ''}>Previous</button><span class="muted">Page ${K.page} of ${pages}</span><button class="btn small" data-pl="kc-page" data-to="1"${K.page >= pages ? ' disabled' : ''}>Next</button></div></div>` : '';
    return { body, pager };
  };

  K.registry = () => {
    const e = K.list();
    const gate = PL.gate(e, { key: 'kc:list', errorTitle: 'The KPI registry could not be loaded' });
    if (gate) return `<div class="page kc-page">${NOEXPORT}${head('')}${gate}</div>`;
    const d = e.data; const s = d.summary; const r = K.rowsHtml(d);
    const actions = `<button class="btn" data-pl="kc-export">${PL.icon('download')}Export registry</button>${d.canManage ? `<button class="btn primary" data-pl="kc-new">${PL.icon('plus')}New KPI</button>` : ''}`;
    return `<div class="page kc-page">${NOEXPORT}${head(actions)}<div class="v20-metrics">${metric('Registered KPIs', s.registered, 'Governed definitions')}${metric('Active', s.active, 'Available to scorecards')}${metric('Manual / workflow', s.manual, 'Requires controlled update')}${metric('Integrated', s.integrated, 'Mapped to source systems')}${metric('Approval exceptions', s.exceptions, 'Requires governance review')}</div><section class="v20-card" style="margin-top:12px"><div class="v20-card-head"><div><h3>Governed KPI registry</h3><p>Open any KPI to configure its measurement policy and data controls.</p></div><div class="v20-toolbar"><input class="v20-search" data-kc-search placeholder="Search KPI, code, owner or source" aria-label="Search KPI, code, owner or source" value="${h(K.q)}"><select class="v20-select" data-kc-persp aria-label="Perspective"><option value="">All perspectives</option>${d.perspectives.map((p) => `<option${p.name === K.persp ? ' selected' : ''}>${h(p.name)}</option>`).join('')}</select></div></div><div class="v20-table-wrap"><table class="v20-table"><thead><tr>${['Code', 'KPI', 'Perspective', 'Company goal', 'Owner', 'Source', 'Frequency', 'Target', 'Update method', 'Status'].map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody data-kc-rows>${r.body}</tbody></table></div><div data-kc-pager>${r.pager}</div></section></div>`;
  };

  K.detail = (id) => {
    const back = '<button class="v20-back" data-pl="kc-back">← Return to KPI Registry</button>';
    const e = K.det(id);
    const gate = PL.gate(e, { key: 'kc:d:' + id, errorTitle: 'This KPI could not be loaded' });
    if (gate) return `<div class="page v20-stack kc-page">${NOEXPORT}${back}${gate}</div>`;
    const { kpi: k, history, allowedActions: may, canManage } = e.data;
    const attr = `data-id="${h(k.id)}"`;
    const approval = [['submit', 'kp-submit', 'Submit for approval'], ['withdraw', 'kp-withdraw', 'Withdraw to draft'], ['reject', 'kp-reject', 'Return'], ['approve', 'kp-approve', 'Approve']].filter((a) => may.includes(a[0])).map((a) => `<button class="btn" data-pl="${a[1]}" ${attr}>${a[2]}</button>`).join('');
    const buttons = `${approval}${canManage ? `<button class="btn" data-pl="kc-dup" ${attr}>Duplicate KPI</button>${k.approvalStatus === 'retired' ? '' : `<button class="btn" data-pl="kc-toggle" ${attr}>${k.switchedOff ? 'Activate' : 'Deactivate'}</button>`}<button class="btn primary" data-pl="kc-edit" ${attr}>${PL.icon('edit')}Edit configuration</button>` : ''}`;
    const rec = (l, v) => `<div class="v20-record"><span>${h(l)}</span><strong>${h(dash(v))}</strong></div>`;
    const card = (title, sub, body) => `<section class="v20-card"><div class="v20-card-head"><div><h3>${title}</h3>${sub ? `<p>${sub}</p>` : ''}</div></div><div class="v20-card-body">${body}</div></section>`;
    const evidence = k.evidenceRule ? [k.evidenceRule, k.evidenceType].filter(Boolean).join(' · ') : null;
    const hist = history.length ? `<div class="v20-history">${history.map((x) => `<div class="v20-history-row"><time>${h(PL.fmtDate(x.at))}</time><strong>${h(x.text)}</strong><span>${h(x.by)}</span></div>`).join('')}</div>` : PL.empty('No configuration changes are recorded for this KPI yet.');
    return `<div class="page v20-stack kc-page">${NOEXPORT}${back}<section class="v20-config-hero"><div><span class="v20-config-code">${h(dash(k.code))} · Governed KPI configuration</span><h2>${h(k.name)}</h2><p>${h(dash(k.description))}</p><div class="v20-toolbar" style="margin-top:10px"><span class="v20-chip blue">${h(k.perspective || 'No perspective')}</span><span class="v20-chip">Owner · ${h(dash(k.owner))}</span><span class="v20-chip ${k.active ? 'green' : 'amber'}">${k.active ? 'Active' : 'Inactive'}</span>${K.status(k.approvalLabel)}</div></div><div class="v20-config-actions">${buttons}</div></section><div class="v20-metrics">${metric('Target', K.value(k, k.target), label(K.UNITS, k.unit))}${metric('Warning', K.value(k, k.warning), 'Attention threshold')}${metric('Critical', K.value(k, k.critical), 'Escalation threshold')}${metric('Frequency', label(K.FREQ, k.frequency), 'Refresh cadence')}${metric('Source', dash(k.source), k.updateMethod ? K.METHOD[k.updateMethod] || '' : '')}</div><div class="v20-grid"><main class="v20-stack">${card('Measurement policy', 'Definition, formula and scoring behaviour used by scorecards and reviews.', `<div class="v20-record-grid">${rec('Company goal linkage', k.companyGoal)}${rec('Direction', label(K.DIR, k.direction))}${rec('Calculation method', k.calculation)}${rec('Formula', k.formula)}${rec('Aggregation', k.aggregation ? label(K.AGG.concat([['period_end', 'Period end value']]), k.aggregation) : null)}${rec('Precision', k.decimals == null ? null : `${k.decimals} decimal place(s)`)}</div>`)}${card('Data source &amp; assurance', 'Controlled source mapping and evidence requirements.', `<div class="v20-record-grid">${rec('Source system', k.source)}${rec('Source field / mapping', k.sourceField)}${rec('Update method', k.updateMethod ? K.METHOD[k.updateMethod] || PL.label(k.updateMethod) : null)}${rec('Evidence rule', evidence)}${rec('KPI owner', k.owner)}${rec('Verifier', k.verifier)}</div>`)}${card('Configuration history', 'Material policy changes are retained for audit.', hist)}</main><aside class="v20-stack">${card('Threshold preview', 'How the KPI will be classified.', `<div class="v20-kpi-preview">${K.bands(k).map((b) => `<div><span>${b[0]}</span><strong>${h(b[1])}</strong></div>`).join('')}</div>`)}${card('Configuration readiness', '', k.readiness.map((x) => `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 0;border-bottom:1px solid #e8ecf1;font-size:11px"><span>${h(x.label)}</span>${K.status(x.done ? 'Complete' : 'Missing')}</div>`).join(''))}</aside></div></div>`;
  };

  PL.pages.kpiManagement = () => {
    /* arriving from another page reads the registry again (it may have changed in Goals & KPIs) */
    const w = document.querySelector('#workspace'); if (w && w.__plPage !== 'kpiManagement' && !PL.touched) K.drop();
    const id = K.id();
    return id ? K.detail(id) : K.registry();
  };

  /* ---------------------------------------------------------------------------------------------- navigation */
  const go = (id) => { PL.gkUrl.set({ kpi: id }, { keep: false, push: true }); PL.redraw(); const w = document.querySelector('#workspace'); if (w) w.scrollTop = 0; window.scrollTo(0, 0); };
  PL.actions['kc-open'] = (el) => go(el.dataset.id);
  PL.actions['kc-back'] = () => go('');
  PL.actions['kc-page'] = (el) => { K.page += Number(el.dataset.to); PL.redraw(); };
  if (!window.__KC_HOOKS__) {
    window.__KC_HOOKS__ = true;
    window.addEventListener('popstate', () => { if (state.page === 'kpiManagement') setTimeout(() => PL.redraw(), 0); });
    /* the sidebar entry always opens the registry, also while a KPI is open */
    window.addEventListener('click', (ev) => { const n = ev.target && ev.target.closest && ev.target.closest('#nav [data-page="kpiManagement"]'); if (n && state.page === 'kpiManagement' && PL.kc.id()) PL.actions['kc-back'](); }, true);
    const refilter = () => {
      const e = PL.cache['kc:list']; const body = document.querySelector('[data-kc-rows]'); if (!e || e.state !== 'ok' || !body) return;
      const r = PL.kc.rowsHtml(e.data); body.innerHTML = r.body; const p = document.querySelector('[data-kc-pager]'); if (p) p.innerHTML = r.pager;
      const w = document.querySelector('#workspace'); if (w) w.__plHtml = null;
    };
    document.addEventListener('input', (ev) => { const t = ev.target; if (t && t.matches && t.matches('[data-kc-search]')) { PL.kc.q = t.value; PL.kc.page = 1; refilter(); } }, true);
    document.addEventListener('change', (ev) => { const t = ev.target; if (t && t.matches && t.matches('[data-kc-persp]')) { PL.kc.persp = t.value; PL.kc.page = 1; refilter(); } }, true);
    document.addEventListener('keydown', (ev) => { const t = ev.target; if (ev.key === 'Enter' && t && t.matches && t.matches('tr[data-pl="kc-open"]')) { ev.preventDefault(); t.click(); } }, true);
  }

  /* ---------------------------------------------------------------------------------------------- create / edit dialog */
  const field = (l, ctl, full) => `<div class="v20-field${full ? ' full' : ''}"><label>${l}</label>${ctl}</div>`;
  const input = (name, v, extra) => `<input name="${name}" value="${h(v == null ? '' : v)}" aria-label="${name}" ${extra || ''}>`;
  const area = (name, v) => `<textarea name="${name}" aria-label="${name}">${h(v || '')}</textarea>`;
  const select = (name, pairs, cur, blank) => {
    const list = cur && !pairs.some((p) => String(p[0]) === String(cur)) ? pairs.concat([[cur, cur]]) : pairs;
    return `<select name="${name}" aria-label="${name}">${blank ? `<option value="">${h(blank)}</option>` : ''}${list.map((p) => `<option value="${h(p[0])}"${String(p[0]) === String(cur == null ? '' : cur) ? ' selected' : ''}>${h(p[1])}</option>`).join('')}</select>`;
  };
  const section = (title, sub, body) => `<section class="v20-form-section"><h4>${title}</h4><p>${sub}</p><div class="v20-form-grid">${body}</div></section>`;
  const same = (list) => list.map((x) => [x, x]);

  K.dialog = async (id) => {
    K.opts(); await Promise.all([PL.cache['kc:opts'].pending, PL.staffReady(), K.list().pending]);
    const o = PL.cache['kc:opts']; const l = PL.cache['kc:list'];
    if (o.state !== 'ok' || l.state !== 'ok') { toast('Could not open the form', o.error || l.error || 'Try again.'); PL.invalidate('kc:opts'); return; }
    let k = { direction: 'higher', unit: 'percent', calculation: 'Percentage of total', frequency: 'monthly', aggregation: 'average', decimals: 1, evidenceRule: 'Required', updateMethod: 'manual', source: 'Performance Management', switchedOff: false };
    if (id) {
      const e = K.det(id); await e.pending; if (e.state !== 'ok') { toast('Could not open the KPI', e.error || 'Try again.'); return; }
      const d = e.data; k = d.kpi;
      if (!d.allowedActions.includes('edit')) { toast('This KPI cannot be edited now', k.approvalStatus === 'pending_approval' ? 'It is waiting for approval. The approver can return it, or withdraw it first.' : k.approvalStatus === 'retired' ? 'It is retired. Reinstate it from Goals & KPIs first.' : 'You can edit only KPIs you own or govern.'); return; }
    }
    K.editing = id || '';
    const goals = o.data.companyGoals.map((g) => [g.id, g.year ? `${g.title} (${g.year})` : g.title]);
    if (k.companyGoalId && !goals.some((g) => g[0] === k.companyGoalId)) goals.push([k.companyGoalId, k.companyGoal || 'Linked goal']);
    const people = PL.staff().map((u) => [u.id, u.name || PL.person(u)]).sort((a, b) => a[1].localeCompare(b[1]));
    const person = (pid, name) => (pid && !people.some((p) => p[0] === pid) ? people.concat([[pid, name || 'Current person']]) : people);
    const persp = l.data.perspectives.map((p) => [p.id, p.name]);
    const body = `<div class="notice pl-error" data-kc-errors role="alert" hidden><div><strong>Not saved</strong><ul style="margin:4px 0 0;padding-left:18px"></ul></div></div><form id="kcForm" class="v20-form" novalidate>
      ${section('1. KPI identity &amp; strategic linkage', 'Use a precise name and link the measure to the specific company goal it supports.', field('KPI code', input('code', k.code, 'maxlength="80"')) + field('KPI name', input('name', k.name, 'maxlength="191"')) + field('Balanced scorecard perspective', select('pillarId', persp, k.pillarId, 'Choose…')) + field('Linked company goal', select('linkedObjectiveId', goals, k.companyGoalId, 'Choose…')) + field('Definition', area('description', k.description), true))}
      ${section('2. Measurement &amp; scoring policy', 'Make the calculation reproducible and the thresholds unambiguous.', field('Unit', select('unitKind', K.UNITS, k.unit, k.unit ? '' : 'Choose…')) + field('Direction', select('direction', K.DIR, k.direction)) + field('Calculation method', select('calculationMethod', same(K.CALC), k.calculation, k.calculation ? '' : 'Choose…')) + field('Frequency', select('frequency', K.FREQ, k.frequency, k.frequency ? '' : 'Choose…')) + field('Formula / calculation specification', area('formula', k.formula), true) + field('Target', input('targetValue', k.target, 'inputmode="decimal"')) + field('Warning threshold', input('warningValue', k.warning, 'inputmode="decimal"')) + field('Critical threshold', input('criticalValue', k.critical, 'inputmode="decimal"')) + field('Aggregation', select('aggregation', k.aggregation === 'period_end' ? K.AGG.concat([['period_end', 'Period end value']]) : K.AGG, k.aggregation, k.aggregation ? '' : 'Choose…')) + field('Decimal places', select('rounding', same(['0', '1', '2', '3']), k.decimals == null ? '1' : String(k.decimals))))}
      ${section('3. Source, ownership &amp; evidence', 'Specify where the value comes from, who owns it and what evidence is required.', field('Source system', select('sourceSystem', same(o.data.sources), k.source, k.source ? '' : 'Choose…')) + field('Source field / mapping', input('sourceField', k.sourceField, 'maxlength="128"')) + field('Update method', select('updateMethod', K.METHODS, k.updateMethod === 'workflow' ? 'manual' : k.updateMethod, k.updateMethod ? '' : 'Choose…')) + field('KPI owner', select('ownerId', person(k.ownerId, k.owner), k.ownerId, 'Choose…')) + field('Verifier / approver', select('approverId', person(k.verifierId, k.verifier), k.verifierId, 'Choose…')) + field('Evidence policy', select('evidenceRule', same(K.EVIDENCE), k.evidenceRule, k.evidenceRule ? '' : 'Choose…')) + field('Evidence type / validation requirement', area('evidenceType', k.evidenceType), true) + `<label class="v20-switchline full"><input name="active" type="checkbox"${k.switchedOff ? '' : ' checked'}><div><strong>Available for scorecards and reviews</strong><span>Inactive KPIs remain in history but cannot be assigned to new scorecards.</span></div></label>`)}</form>`;
    K.original = k;
    modal(id ? 'Edit KPI configuration' : 'Create KPI configuration', id ? (k.code || k.name) : 'Define the measurement policy before use in scorecards', body, '<button class="btn" data-action="close-overlays" type="button">Cancel</button><button class="btn primary" data-pl="kc-save" type="button">Save KPI configuration</button>', 'xl');
  };

  const showErrors = (list) => {
    const box = document.querySelector('[data-kc-errors]'); if (!box) { toast('Not saved', list.join(' ')); return; }
    box.hidden = !list.length; box.querySelector('ul').innerHTML = list.map((m) => `<li>${h(m)}</li>`).join(''); if (list.length) box.scrollIntoView({ block: 'nearest' });
  };
  const number = (v) => { const s = String(v || '').replace(/[%$,\s]/g, ''); return s === '' ? null : Number.isFinite(Number(s)) ? Number(s) : NaN; };
  K.validate = (v, rows, id) => {
    const e = [];
    const code = v.code.toUpperCase();
    if (!code) e.push('Code is required.');
    else if (!/^[A-Z0-9_-]{2,80}$/.test(code)) e.push('Code: use 2 to 80 letters, digits, hyphens or underscores.');
    else if (rows.some((r) => String(r.code || '').toUpperCase() === code && r.id !== id)) e.push('A KPI with this code already exists.');
    [['name', 'KPI name is required.'], ['pillarId', 'Choose the balanced scorecard perspective.'], ['linkedObjectiveId', 'Choose the company goal this KPI supports.'], ['description', 'Definition is required.']].forEach(([k, m]) => { if (!v[k]) e.push(m); });
    const t = number(v.targetValue); const w = number(v.warningValue); const c = number(v.criticalValue);
    [[t, 'Target'], [w, 'Warning threshold'], [c, 'Critical threshold']].forEach(([n, l]) => { if (n == null || Number.isNaN(n)) e.push(`${l} is required and must be a number.`); });
    if (v.calculationMethod === 'Custom formula' && !v.formula) e.push('A custom formula needs its formula specification.');
    if ([t, w, c].every((n) => n != null && !Number.isNaN(n))) {
      if (v.direction === 'band') { if (!(w > 0 && c > w)) e.push('Target band: warning and critical are distances from the target, with 0 < warning < critical.'); }
      else if (v.direction === 'lower') { if (!(t < w && w < c)) e.push('Lower is better: the thresholds must satisfy target < warning < critical.'); }
      else if (!(c < w && w < t)) e.push('Higher is better: the thresholds must satisfy critical < warning < target.');
    }
    if (v.ownerId && v.approverId && v.ownerId === v.approverId) e.push('The approver must be someone other than the owner.');
    return e;
  };
  PL.actions['kc-save'] = async (el) => {
    const f = document.getElementById('kcForm'); if (!f || el.disabled) return;
    const v = {}; [...f.elements].forEach((c) => { if (c.name) v[c.name] = c.type === 'checkbox' ? c.checked : String(c.value).trim(); });
    const id = K.editing;
    const errors = K.validate(v, (PL.cache['kc:list'] && PL.cache['kc:list'].data.rows) || [], id);
    showErrors(errors); if (errors.length) return;
    const old = K.original || {};
    const body = { config: true, code: v.code.toUpperCase(), name: v.name, description: v.description, pillarId: v.pillarId, direction: v.direction, targetValue: number(v.targetValue), warningValue: number(v.warningValue), criticalValue: number(v.criticalValue), sourceSystem: v.sourceSystem || null, ownerId: v.ownerId || null, evidenceRule: v.evidenceRule || null, active: v.active,
      performanceMetadata: { linkedObjectiveId: v.linkedObjectiveId, calculationMethod: v.calculationMethod, formula: v.formula, aggregation: v.aggregation, rounding: Number(v.rounding), sourceField: v.sourceField, approverId: v.approverId, evidenceType: v.evidenceType } };
    if (v.unitKind && (!id || v.unitKind !== old.unit)) { body.unitKind = v.unitKind; body.confirmUnitChange = true; }
    if (v.frequency) body.frequency = v.frequency;
    if (v.updateMethod) body.updateMethod = old.updateMethod === 'workflow' && v.updateMethod === 'manual' ? 'workflow' : v.updateMethod;
    el.disabled = true; el.classList.add('pl-busy');
    try {
      const saved = id ? await PL.put(`${API}/${encodeURIComponent(id)}`, body) : await PL.post(API, body);
      closeOverlays();
      const reapproval = id && old.approvalStatus === 'approved' && saved && saved.status === 'draft';
      toast('KPI configuration saved', reapproval ? `${body.code} changed how it is measured, so it is a draft again. Submit it for approval.` : id ? `${body.code} is updated.` : `${body.code} is a draft. Submit it for approval.`);
      K.changed();
    } catch (e) {
      const list = (e && (e.errors || (e.data && e.data.errors) || (e.response && e.response.errors))) || [];
      showErrors(list.length ? list.map((x) => x.message) : [PL.msg(e)]);
    } finally { el.disabled = false; el.classList.remove('pl-busy'); }
  };
  PL.actions['kc-new'] = () => K.dialog('');
  PL.actions['kc-edit'] = (el) => K.dialog(el.dataset.id);

  /* ---------------------------------------------------------------------------------------------- duplicate, activate / deactivate */
  PL.actions['kc-dup'] = async (el) => {
    if (el.disabled || K.duplicating) return;
    K.duplicating = true; el.disabled = true; el.classList.add('pl-busy');
    try {
      const r = await PL.post(`${API}/${encodeURIComponent(el.dataset.id)}/duplicate`, {});
      K.changed(); go(r.id); toast('KPI duplicated', `${r.code} is a draft configuration.`);
    } catch (e) { toast('Not duplicated', PL.msg(e)); } finally { K.duplicating = false; el.disabled = false; el.classList.remove('pl-busy'); }
  };
  PL.actions['kc-toggle'] = (el) => {
    const id = el.dataset.id; const e = K.det(id); if (e.state !== 'ok') return;
    const { kpi: k, usage: u } = e.data; const on = k.switchedOff;
    const n = (x, w) => `${x} ${w}${x === 1 ? '' : 's'}`;
    const used = `It is used by ${n(u.goals, 'goal')}, ${n(u.contracts, 'contract')} and ${n(u.scorecards, 'scorecard')}.`;
    PL.confirm({ title: on ? 'Activate KPI' : 'Deactivate KPI', sub: `${k.code || ''} · ${k.name}`, confirmLabel: on ? 'Activate' : 'Deactivate', doneTitle: on ? 'KPI activated' : 'KPI deactivated',
      body: on ? `${used} ${k.approvalStatus === 'approved' ? 'It becomes available to new goals and scorecards.' : 'It becomes available once it is approved.'}` : `${used} Existing assignments and history stay; it cannot be assigned to anything new.`,
      after: () => K.changed(),
      onConfirm: async () => { await PL.post(`${API}/${encodeURIComponent(id)}/${on ? 'activate' : 'deactivate'}`, {}); return `${k.code || k.name} is ${on ? 'activated' : 'deactivated'}.`; } });
  };

  /* ---------------------------------------------------------------------------------------------- export: the filtered rows */
  PL.actions['kc-export'] = () => {
    modal('Export registry', `${K.filtered((PL.cache['kc:list'].data || {}).rows || []).length} KPI(s) match the search and perspective on screen`, '<div class="v20-toolbar"><button class="btn" type="button" data-pl="kc-export-run" data-kind="pdf">PDF</button><button class="btn" type="button" data-pl="kc-export-run" data-kind="excel">Excel</button><button class="btn" type="button" data-pl="kc-export-run" data-kind="csv">CSV</button></div>', '<button class="btn" data-action="close-overlays" type="button">Close</button>', '');
  };
  PL.actions['kc-export-run'] = (el) => {
    const rows = K.filtered(PL.cache['kc:list'].data.rows);
    closeOverlays();
    if (!rows.length) { toast('Nothing to export', 'No KPI matches the search and perspective on screen.'); return; }
    const b = PL.brand ? PL.brand() : { org: '' };
    const meta = [['Records', String(rows.length)], ['Perspective', K.persp || 'All perspectives'], ['Search', K.q || 'None'], ['Organisation', b.org || ''], ['Exported by', PL.me().name || ''], ['Exported on', PL.fmtDateTime(new Date())]].filter((m) => m[1]);
    PL.gkEmit(el.dataset.kind, { title: 'KPI Registry', subtitle: `${rows.length} KPI${rows.length === 1 ? '' : 's'}`, filename: 'performance-kpi-registry', meta,
      columns: ['Code', 'KPI', 'Definition', 'Perspective', 'Company goal', 'Owner', 'Verifier', 'Source', 'Frequency', 'Target', 'Warning', 'Critical', 'Direction', 'Formula', 'Update method', 'Status'],
      rows: rows.map((k) => [dash(k.code), k.name, dash(k.description), dash(k.perspective), dash(k.companyGoal), dash(k.owner), dash(k.verifier), dash(k.source), label(K.FREQ, k.frequency), K.value(k, k.target), K.value(k, k.warning), K.value(k, k.critical), label(K.DIR, k.direction), dash(k.formula), k.updateMethod ? K.METHOD[k.updateMethod] || PL.label(k.updateMethod) : '—', k.statusLabel]) });
  };
})();
