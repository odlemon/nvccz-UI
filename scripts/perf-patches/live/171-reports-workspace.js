/* Performance Reports (Reporting section): the original's Library / Report Studio / Schedules / History workspace.
 * Server: /performance/reports (see design-refs/performance-redesign-notes-D.md). The Compliance Centre keeps live/170. */
PL.rw = { q: '', page: 1, hPage: 1, sel: '', hidden: false, dtab: 'summary', run: null, pick: [] };
['rw-new', 'rw-edit', 'rw-save', 'rw-generate', 'rw-retire', 'rw-reinstate', 'rw-schedule', 'rw-schedule-save', 'rw-schedule-stop', 'rw-sched-run', 'rw-sched-toggle', 'rw-add', 'rw-block-edit', 'rw-block-save', 'rw-block-move', 'rw-block-remove', 'rw-draft-preview', 'rw-publish', 'rw-retry'].forEach((id) => { PL.WRITE_ACTION_RES[id] = 'analytics'; });
const rwBrand = () => `${PL.brand().org || ''}`;
const rwStatus = { generated: ['Completed', 'completed'], published: ['Published', 'completed'], pending_publication: ['Awaiting approval', 'amber'], failed: ['Failed', 'red'] };
const rwBadge = (s) => { const m = rwStatus[s] || [PL.label(s), '']; return `<span class="badge ${m[1]}">${h(m[0])}</span>`; };
const rwTest = (name) => /^(AGENT-TEST|C Pass\b|UAT\b|PERF UAT|TRAIN\b)|\bUAT-\d|\bPM-\d{2}-\d{3}/i.test(String(name || ''));
const rwNoExport = '<span data-performance-page-exports="none" hidden></span>';
const rwData = () => (PL.cache.reports && PL.cache.reports.data) || { defs: [], runs: [], schedules: [], catalog: [], departments: [] };
const rwBusy = async (el, fn, fail) => { if (el.disabled || el.classList.contains('pl-busy')) return; el.disabled = true; el.classList.add('pl-busy'); try { await fn(); } catch (e) { if (document.getElementById('plFormError')) PL.formError(PL.msg(e)); else toast(fail || 'Not done', PL.msg(e)); } finally { el.disabled = false; el.classList.remove('pl-busy'); } };
const rwReload = async () => { await PL.run('reports'); Object.keys(PL.cache).filter((k) => /^rwfig:/.test(k)).forEach((k) => { delete PL.cache[k]; }); PL.redraw(); };
const rwDay = (v) => (v ? PL.fmtDate(v) : 'Never');
const rwFigures = (defId) => { const e = PL.res(`rwfig:${defId || ''}`, () => PL.get(`/performance/reports/figures${defId ? `?definitionId=${encodeURIComponent(defId)}` : ''}`)); return e; };
const rwPct = (e, k) => (e.state === 'loading' ? '…' : e.state !== 'ok' || e.data[k] == null ? '—' : k === 'exceptions' ? PL.num(e.data[k]) : PL.pct(e.data[k], 1));
const rwOptions = () => { const e = PL.res('rwopts', () => PL.get('/performance/reports/options')); if (e.state === 'error') PL.run('rwopts'); return e; };
const rwSave = (file) => { const bin = atob(file.base64); const bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i); const url = URL.createObjectURL(new Blob([bytes], { type: file.mime })); const a = document.createElement('a'); a.href = url; a.download = file.filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000); };
const rwSum = (cells) => `<div class="v12-report-summary">${cells.map((c) => `<div><span>${h(c[0])}</span><strong>${h(c[1])}</strong></div>`).join('')}</div>`;
const rwHead = (title, sub, right) => `<div class="v12-card-head"><div><h3>${h(title)}</h3><p>${h(sub)}</p></div>${right || ''}</div>`;
const rwPager = (page, pages, act) => (pages > 1 ? `<div class="rw-foot"><span class="muted">Page ${page} of ${pages}</span>${PL.btn('Previous', act, 'small', '', `data-to="-1"${page <= 1 ? ' disabled' : ''}`)}${PL.btn('Next', act, 'small', '', `data-to="1"${page >= pages ? ' disabled' : ''}`)}</div>` : '');

// ------------------------------------------------------------------------------------------------ library
const rwFrequency = (d) => (d.schedule ? PL.label(d.schedule.frequency) : 'On demand');
const rwShownDefs = () => { const all = rwData().defs; const live = all.filter((d) => d.status === 'active' && !rwTest(d.name)); return PL.rw.hidden || !live.length ? all : live; };
const rwMatches = () => { const q = PL.rw.q.trim().toLowerCase(); return rwShownDefs().filter((d) => !q || `${d.name} ${d.reference} ${d.category} ${d.ownerName || ''}`.toLowerCase().includes(q)); };
const rwSelected = (list) => list.find((d) => d.id === PL.rw.sel) || list[0] || null;
const rwRows = () => {
  const list = rwMatches(); const pages = Math.max(1, Math.ceil(list.length / 12)); PL.rw.page = Math.min(PL.rw.page, pages);
  const sel = rwSelected(list);
  const rows = list.slice((PL.rw.page - 1) * 12, PL.rw.page * 12).map((d) => `<tr data-pl="rw-select" data-id="${h(d.id)}" tabindex="0" class="${sel && sel.id === d.id ? 'rw-sel' : ''}"><td><strong>${h(d.name)}</strong><div class="tiny">${h(d.reference)}</div></td><td>${h(d.category)}</td><td>${h(d.ownerName || '—')}</td><td>${h(rwFrequency(d))}</td><td>${h(rwDay(d.lastRun && d.lastRun.generatedAt))}</td><td>${h((d.formats || []).join(' / '))}</td><td><span class="badge ${d.status === 'active' ? 'active' : ''}">${h(PL.label(d.status))}</span></td><td><button class="btn small" type="button" data-pl="rw-preview" data-id="${h(d.id)}">${PL.icon('eye')}Preview</button></td></tr>`).join('');
  return { rows: rows || `<tr><td colspan="8">${PL.empty(PL.rw.q ? 'No report matches your search.' : PL.may('analytics') ? 'No reports yet. Use “New report” to create the first.' : 'There are no reports for your area yet.')}</td></tr>`, pager: rwPager(PL.rw.page, pages, 'rw-page') };
};
const rwPanel = () => {
  const d = rwSelected(rwMatches());
  const more = d && PL.may('analytics') ? `<button class="btn small" type="button" data-pl="rw-more" data-id="${h(d.id)}" aria-label="Report actions" title="Edit or retire">•••</button>` : '';
  const head = rwHead('Document preview', 'Reports are previewable before generation or publication.', `<div class="actions"><span class="badge controlled">Controlled</span>${more}</div>`);
  if (!d) return `${head}<div class="v12-card-body">${PL.empty('Choose a report to preview it.')}</div>`;
  const f = rwFigures(d.id);
  return `${head}<div class="v12-card-body"><div class="v12-report-preview"><div class="v12-report-cover"><span>${h(rwBrand())} · Performance Management</span><h3>${h(d.name)}</h3><p>${h(d.category)} · ${h((d.formats || []).join(' / '))}</p></div>${rwSum([['Overall score', rwPct(f, 'score')], ['Evidence', rwPct(f, 'evidence')], ['Exceptions', rwPct(f, 'exceptions')]])}<div class="v12-report-actions"><button class="btn primary" type="button" data-pl="rw-preview" data-id="${h(d.id)}">${PL.icon('eye')}Preview full report</button>${d.status === 'active' ? `<button class="btn" type="button" data-pl="rw-generate" data-id="${h(d.id)}">${PL.icon('reports')}Generate copy</button>` : ''}</div></div></div>`;
};
const rwLibrary = () => {
  const t = rwRows(); const all = rwData().defs; const hiddenN = all.length - all.filter((d) => d.status === 'active' && !rwTest(d.name)).length;
  const toggle = hiddenN && hiddenN < all.length ? `<div class="rw-foot">${PL.btn(PL.rw.hidden ? 'Hide retired and test reports' : `Show ${hiddenN} retired or test report${hiddenN === 1 ? '' : 's'}`, 'rw-hidden', 'small')}</div>` : '';
  return `<div class="v12-report-grid"><section class="v12-card">${rwHead('Report library', 'One governed library for executive, board, department and employee outputs.', `<input class="v8-search" data-rw-search placeholder="Search reports" aria-label="Search reports" value="${h(PL.rw.q)}">`)}<div class="table-wrap"><table><thead><tr><th>Report</th><th>Category</th><th>Owner</th><th>Frequency</th><th>Last run</th><th>Format</th><th>Status</th><th></th></tr></thead><tbody class="v12-report-rows">${t.rows}</tbody></table></div><div data-rw-pager>${t.pager}</div>${toggle}</section><aside class="v12-card" data-rw-panel>${rwPanel()}</aside></div>`;
};
const rwPaint = () => { const body = document.querySelector('.v12-report-rows'); if (!body) { PL.redraw(); return; } const t = rwRows(); body.innerHTML = t.rows; const p = document.querySelector('[data-rw-pager]'); if (p) p.innerHTML = t.pager; const panel = document.querySelector('[data-rw-panel]'); if (panel) { panel.innerHTML = rwPanel(); PL.hideWrites(panel); } };
window.addEventListener('input', (ev) => { const t = ev.target; if (t && t.matches && t.matches('[data-rw-search]')) { PL.rw.q = t.value; PL.rw.page = 1; rwPaint(); } }, true);
window.addEventListener('keydown', (ev) => { const t = ev.target; if ((ev.key === 'Enter' || ev.key === ' ') && t && t.matches && t.matches('tr[data-pl="rw-select"]')) { ev.preventDefault(); PL.rw.sel = t.dataset.id; rwPaint(); } }, true);
PL.actions['rw-select'] = (el) => { PL.rw.sel = el.dataset.id; rwPaint(); };
PL.actions['rw-page'] = (el) => { PL.rw.page += Number(el.dataset.to); rwPaint(); };
PL.actions['rw-hidden'] = () => { PL.rw.hidden = !PL.rw.hidden; PL.rw.page = 1; PL.redraw(); };

const rwDocument = (title, sub, html, foot) => { modal(title, sub, `<iframe id="rwDoc" sandbox="allow-same-origin allow-modals" title="${h(title)}" style="width:100%;height:62vh;border:1px solid var(--line);border-radius:10px;background:#fff"></iframe>`, `<button class="btn" data-action="close-overlays" type="button">Close</button><button class="btn" type="button" data-pl="rw-print">${PL.icon('download')}Print / PDF</button>${foot || ''}`, 'xl'); const f = document.getElementById('rwDoc'); if (f) f.srcdoc = html; PL.hideWrites(); };
PL.actions['rw-print'] = () => { const f = document.getElementById('rwDoc'); if (f && f.contentWindow) f.contentWindow.print(); };
PL.actions['rw-preview'] = (el) => rwBusy(el, async () => {
  const d = rwData().defs.find((x) => x.id === el.dataset.id); const r = await PL.get(`/performance/reports/${el.dataset.id}/document`);
  rwDocument(`${r.title} · Preview`, `${d ? d.reference : ''} · controlled performance report · not saved`, r.html, d && d.status === 'active' ? `<button class="btn primary" type="button" data-pl="rw-generate" data-id="${h(d.id)}">Generate fresh copy</button>` : '');
}, 'No preview');
PL.actions['rw-generate'] = (el) => rwBusy(el, async () => {
  const r = await PL.post(`/performance/reports/${el.dataset.id}/generate`, {}).catch(async (e) => { await rwReload(); throw e; }); // a failed run is kept: list it so it can be retried
  closeOverlays(); toast('Report generated', r.status === 'pending_publication' ? `${r.reference} awaits approval before it is distributed.` : `${r.reference} is ready to download.`);
  await rwReload(); await rwOpenRun(r.id);
}, 'Not generated');
PL.actions['rw-more'] = (el) => {
  const d = rwData().defs.find((x) => x.id === el.dataset.id); if (!d) return;
  modal(d.name, `${d.reference} · ${PL.label(d.status)}`, `<p class="muted">${h(d.typeLabel)} · ${h((d.formats || []).join(' / '))} · ${h(String(d.runCount))} run(s)</p>`, `<button class="btn" data-action="close-overlays" type="button">Close</button>${d.status === 'active' ? `${PL.btn('Retire', 'rw-retire', 'danger', '', `data-id="${h(d.id)}"`)}${PL.btn('Schedule', 'rw-schedule', '', '', `data-id="${h(d.id)}"`)}${PL.btn('Edit', 'rw-edit', 'primary', '', `data-id="${h(d.id)}"`)}` : PL.btn('Reinstate', 'rw-reinstate', 'primary', '', `data-id="${h(d.id)}"`)}`, '');
};
PL.actions['rw-retire'] = (el) => { const d = rwData().defs.find((x) => x.id === el.dataset.id); PL.form({ title: 'Retire report', sub: d.name, danger: true, fields: [{ k: 'note', label: 'Why it is being retired', type: 'textarea', required: true, span2: true, maxlength: 500 }], submitLabel: 'Retire', doneTitle: 'Report retired', doneMessage: 'Its schedule was stopped. Past runs stay in History.', onSubmit: async (v) => { await PL.post(`/performance/reports/${d.id}/status`, { status: 'retired', note: v.note }); } }); };
PL.actions['rw-reinstate'] = (el) => rwBusy(el, async () => { await PL.post(`/performance/reports/${el.dataset.id}/status`, { status: 'active' }); closeOverlays(); toast('Report reinstated', 'It can be generated again.'); await rwReload(); }, 'Not reinstated');

// ------------------------------------------------------------------------------------------------ builder
const rwOpt = (value, label, cur) => `<option value="${h(value)}"${String(value) === String(cur) ? ' selected' : ''}>${h(label)}</option>`;
const rwCheck = (name, value, on) => `<label class="checkline"><input type="checkbox" name="${h(name)}" value="${h(value)}"${on ? ' checked' : ''}>${h(value)}</label>`;
const rwError = '<div id="plFormError" class="notice pl-error" role="alert" hidden><div><strong></strong><p></p></div></div>';
const rwBuilder = async (def) => {
  const e = rwOptions(); if (e.state !== 'ok') await e.pending; if (e.state !== 'ok') { toast('Not opened', e.error || 'The report options could not be loaded.'); return; }
  const o = e.data; const f = (def && def.filters) || {}; const pack = !def || def.type === 'performance_pack';
  const studio = PL.cache.rwstudio && PL.cache.rwstudio.data; const nBlocks = def ? (f.blocks || []).length : studio ? studio.blocks.length : 0;
  const q = `Q${Math.floor(new Date().getMonth() / 3) + 1}`;
  const sections = f.sections || o.sections.slice(0, 6);
  const formats = (def && def.formats) || ['PDF', 'PPTX'];
  const scopeMode = f.scopeMode || (f.departments && f.departments.length ? 'selected' : 'organisation');
  const body = `<form id="rwForm" class="form-grid" novalidate>
<div class="field full"><label>Report title</label><input name="title" maxlength="200" required value="${h(def ? def.name : `${q} Executive Performance Review`)}"></div>
${pack ? `<div class="field"><label>Reporting period</label><select name="period">${o.periods.map((p, i) => rwOpt(['current_quarter', 'previous_quarter', 'ytd', 'all'][i], p.label, f.period || 'current_quarter')).join('')}</select></div>
<div class="field"><label>Audience</label><select name="audience">${['Executive Committee', 'Board', 'HR & M&E', 'Department Heads'].map((a) => rwOpt(a, a, f.audience)).join('')}</select></div>
<div class="field full"><label>Sections</label><div class="control-grid">${o.sections.map((s) => rwCheck('section', s, sections.includes(s))).join('')}</div></div>
<div class="field"><label>Data scope</label><select name="scopeMode">${rwOpt('organisation', 'Organization', scopeMode)}${rwOpt('all', 'All departments', scopeMode)}${rwOpt('selected', 'Selected departments', scopeMode)}</select></div>
<div class="field"><label>Executive sponsor</label><select name="sponsorId"><option value="">— none —</option>${o.sponsors.filter((p) => /executive|chief|ceo|director|admin/i.test(p.role) || p.id === f.sponsorId).slice(0, 200).map((p) => rwOpt(p.id, `${p.name} - ${p.role}`, f.sponsorId)).join('')}</select></div>
<div class="field full" data-rw-depts${scopeMode === 'selected' ? '' : ' hidden'}><label>Departments</label><div class="control-grid">${o.departments.map((d) => rwCheck('department', d, (f.departments || []).includes(d))).join('')}</div></div>` : `<div class="field full"><p class="muted">${h(def.typeLabel)}: this report's content follows its type.</p></div>`}
<div class="field full"><label>Formats</label><div class="control-grid">${o.formats.map((x) => rwCheck('format', x, formats.includes(x))).join('')}</div></div>
<div class="field full"><label>Preparation note</label><textarea name="note" maxlength="1000" placeholder="Focus on material changes, overdue governance actions and decisions required from leadership.">${h(f.note || '')}</textarea></div>
${pack && nBlocks ? `<label class="checkline full"><input type="checkbox" name="studio"${def ? ' checked' : ''}> Include the ${nBlocks} Report Studio component${nBlocks === 1 ? '' : 's'}</label>` : ''}
</form>${rwError}`;
  modal(def ? 'Edit report' : 'Performance Report Builder', def ? def.reference : 'Compose a controlled executive performance report.', body, `<button class="btn" data-action="close-overlays" type="button">Cancel</button><button class="btn primary" type="button" data-pl="rw-save" data-id="${h(def ? def.id : '')}">${def ? 'Save report' : 'Generate draft'}</button>`, 'xl');
};
window.addEventListener('change', (ev) => { const t = ev.target; if (t && t.name === 'scopeMode' && t.closest('#rwForm')) { const box = document.querySelector('[data-rw-depts]'); if (box) box.hidden = t.value !== 'selected'; } }, true);
PL.actions['rw-new'] = (el) => rwBusy(el, () => rwBuilder(null));
PL.actions['rw-edit'] = (el) => rwBusy(el, () => rwBuilder(rwData().defs.find((x) => x.id === el.dataset.id)));
PL.actions['rw-save'] = (el) => rwBusy(el, async () => {
  const form = document.getElementById('rwForm'); const def = rwData().defs.find((x) => x.id === el.dataset.id);
  const all = (n) => [...form.querySelectorAll(`input[name="${n}"]:checked`)].map((i) => i.value);
  const val = (n) => (form.elements[n] ? String(form.elements[n].value || '').trim() : '');
  const pack = !def || def.type === 'performance_pack';
  const useStudio = !!(form.elements.studio && form.elements.studio.checked);
  const problems = [];
  if (!val('title')) problems.push('Report title is required.');
  if (!all('format').length) problems.push('Choose at least one format.');
  if (pack && !all('section').length && !useStudio) problems.push('Choose at least one section.');
  if (pack && val('scopeMode') === 'selected' && !all('department').length) problems.push('Choose the departments, or change the data scope.');
  if (problems.length) { PL.formError(problems.join(' ')); return; }
  const filters = { formats: all('format'), note: val('note') || undefined };
  if (pack) Object.assign(filters, { period: val('period'), audience: val('audience'), sections: all('section'), scopeMode: val('scopeMode'), departments: val('scopeMode') === 'selected' ? all('department') : [], sponsorId: val('sponsorId') || undefined, blocks: useStudio ? (def ? def.filters.blocks : PL.cache.rwstudio.data.blocks) : [] });
  else if (def.filters) Object.assign(filters, { department: def.filters.department, from: def.filters.from, to: def.filters.to });
  if (def) { await PL.put(`/performance/reports/${def.id}`, { name: val('title'), filters }); closeOverlays(); toast('Report saved', val('title')); await rwReload(); return; }
  const audience = val('audience');
  const row = await PL.post('/performance/reports', { name: val('title'), type: 'performance_pack', category: audience === 'Board' ? 'Board' : /HR/.test(audience) ? 'People' : 'Executive', filters });
  PL.rw.sel = row.id; PL.rw.hidden = PL.rw.hidden || rwTest(row.name);
  const run = await PL.post(`/performance/reports/${row.id}/generate`, {});
  closeOverlays(); toast('Draft generated', `${row.reference} · ${run.reference}`); await rwReload(); await rwOpenRun(run.id);
}, 'Not saved');

// ------------------------------------------------------------------------------------------------ Report Studio
const rwStudioLoad = () => PL.res('rwstudio', () => PL.get('/performance/reports/studio'));
const RW_PARTS = [['Text', 'Narrative section'], ['Chart', 'Labelled analytical chart'], ['Table', 'Governed data table'], ['Insight', 'Executive decision insight'], ['Page break', 'Start new report page'], ['Evidence', 'Attach source evidence']];
const rwBlockText = (b) => {
  const o = PL.cache.rwopts && PL.cache.rwopts.data; const data = o && o.studioData[b.type] ? o.studioData[b.type][b.data] : b.data;
  if (b.type === 'Page break') return 'Page break inserted for publication layout.';
  if (b.type === 'Chart' || b.type === 'Table') return `${data || ''}, filled from live records when previewed or generated.${b.text ? ` ${b.text}` : ''}`;
  if (b.type === 'Evidence') return `Evidence coverage by performance contract.${b.text ? ` ${b.text}` : ''}`;
  return b.text || 'No text yet. Choose Edit to write it.';
};
const rwStudio = () => {
  const e = rwStudioLoad(); const gate = PL.gate(e, { key: 'rwstudio', errorTitle: 'The studio draft could not be loaded' }); if (gate) return gate;
  rwOptions();
  const s = e.data; const f = rwFigures('');
  const blocks = s.blocks.map((b, i) => `<div class="v12-context-panel"><h4>${h(b.title || b.type)}</h4><p>${h(rwBlockText(b))}</p><div class="actions rw-block-actions">${b.type === 'Page break' ? '' : PL.btn('Edit', 'rw-block-edit', 'small', '', `data-i="${i}"`)}${PL.btn('Move up', 'rw-block-move', 'small', '', `data-i="${i}" data-to="-1"${i === 0 ? ' disabled' : ''}`)}${PL.btn('Move down', 'rw-block-move', 'small', '', `data-i="${i}" data-to="1"${i === s.blocks.length - 1 ? ' disabled' : ''}`)}${PL.btn('Remove', 'rw-block-remove', 'small', '', `data-i="${i}"`)}</div></div>`).join('');
  return `<div class="v12-studio"><section class="v12-studio-canvas"><span class="eyebrow">Executive reporting canvas</span><input class="rw-title" data-rw-draft="title" maxlength="200" aria-label="Report title" value="${h(s.title)}"><input class="rw-desc tiny" data-rw-draft="description" maxlength="1000" aria-label="Report description" value="${h(s.description || '')}">${`<div style="margin-top:14px">${rwSum([['Overall score', rwPct(f, 'score')], ['KPI attainment', rwPct(f, 'attainment')], ['Review completion', rwPct(f, 'reviewCompletion')]])}</div>`}<div id="v12StudioBlocks"><div class="v12-context-panel"><h4>Executive summary</h4><p>${h(f.state === 'ok' ? f.data.summary : f.state === 'loading' ? 'Calculating…' : f.error || '—')}</p></div>${blocks}</div></section><aside class="v12-card">${rwHead('Add report component', 'Every component becomes editable and previewable.')}<div class="v12-card-body"><div class="v12-component-palette">${RW_PARTS.map((p) => `<button type="button" data-pl="rw-add" data-id="${h(p[0])}"><strong>${h(p[0])}</strong><span>${h(p[1])}</span></button>`).join('')}</div><div class="divider"></div><button class="btn primary" style="width:100%" type="button" data-pl="rw-new">Open full report builder</button>${s.blocks.length ? `<button class="btn" style="width:100%;margin-top:8px" type="button" data-pl="rw-draft-preview">${PL.icon('eye')}Preview draft</button>` : ''}</div></aside></div>`;
};
const rwStore = async (patch) => { const s = PL.cache.rwstudio.data; const next = await PL.put('/performance/reports/studio', { title: s.title, description: s.description, blocks: s.blocks, ...patch }); PL.cache.rwstudio.data = next; PL.redraw(); };
window.addEventListener('change', (ev) => { const t = ev.target; if (!t || !t.dataset || !t.dataset.rwDraft) return; rwStore({ [t.dataset.rwDraft]: t.value }).then(() => toast('Draft saved', '')).catch((e) => { toast('Not saved', PL.msg(e)); PL.redraw(); }); }, true);
PL.actions['rw-add'] = (el) => rwBusy(el, () => rwStore({ blocks: [...PL.cache.rwstudio.data.blocks, { type: el.dataset.id, title: el.dataset.id }] }), 'Not added');
PL.actions['rw-block-remove'] = (el) => rwBusy(el, () => rwStore({ blocks: PL.cache.rwstudio.data.blocks.filter((_, i) => i !== Number(el.dataset.i)) }), 'Not removed');
PL.actions['rw-block-move'] = (el) => rwBusy(el, () => { const list = [...PL.cache.rwstudio.data.blocks]; const i = Number(el.dataset.i); const j = i + Number(el.dataset.to); if (j < 0 || j >= list.length) return null; [list[i], list[j]] = [list[j], list[i]]; return rwStore({ blocks: list }); }, 'Not moved');
PL.actions['rw-block-edit'] = (el) => rwBusy(el, async () => {
  const o = rwOptions(); if (o.state !== 'ok') await o.pending;
  const i = Number(el.dataset.i); const b = PL.cache.rwstudio.data.blocks[i]; const data = o.data.studioData[b.type];
  PL.form({ title: `Edit ${b.type.toLowerCase()} component`, fields: [{ k: 'title', label: 'Heading', maxlength: 200, span2: true }, ...(data ? [{ k: 'data', label: 'Data', type: 'select', required: true, blank: false, options: Object.entries(data).map(([value, label]) => ({ value, label })) }] : []), { k: 'text', label: data || b.type === 'Evidence' ? 'Commentary' : 'Text', type: 'textarea', rows: 6, maxlength: 4000, span2: true }], initial: b, submitLabel: 'Save component', doneTitle: 'Component saved', onSubmit: async (v) => { await rwStore({ blocks: PL.cache.rwstudio.data.blocks.map((x, j) => (j === i ? { ...x, ...v } : x)) }); } });
});
PL.actions['rw-draft-preview'] = (el) => rwBusy(el, async () => { const s = PL.cache.rwstudio.data; const r = await PL.post('/performance/reports/preview', { type: 'performance_pack', name: s.title, filters: { blocks: s.blocks, sections: [] } }); rwDocument(`${s.title} · Preview`, 'Report Studio draft · not saved as a report', r.html); }, 'No preview');

// ------------------------------------------------------------------------------------------------ schedules
const rwCadence = (s) => { const d = new Date(s.nextRunAt); const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); if (s.frequency === 'weekly') return `Weekly - ${d.toLocaleDateString('en-GB', { weekday: 'long' })}, ${time}`; if (s.frequency === 'daily') return `Daily - ${time}`; return `${PL.label(s.frequency)} - Day ${d.getDate()}, ${time}`; };
const rwSchedules = () => {
  const list = rwData().schedules.filter((s) => s.isActive || s.paused);
  const cards = list.map((s) => `<div class="v12-schedule"><div class="rw-2" ${PL.may('analytics') ? `data-pl="rw-schedule" data-id="${h(s.definitionId)}" title="Edit schedule" tabindex="0"` : ''}><strong>${h(s.report ? s.report.name : 'Removed report')}</strong><span>${h(s.report ? `${s.report.ownerName || 'No owner'} · ${s.report.formats.join(' / ')}` : '—')}</span></div><div class="rw-2"><strong>${h(rwCadence(s))}</strong><span>${s.paused ? 'Paused' : `Next run ${h(new Date(s.nextRunAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }))}`}</span></div><div><span class="badge ${s.paused ? '' : 'active'}">${s.paused ? 'Paused' : 'Active'}</span></div><div class="actions">${PL.btn('Run now', 'rw-sched-run', 'small', '', `data-id="${h(s.id)}"`)}${PL.btn(s.paused ? 'Resume' : 'Pause', 'rw-sched-toggle', 'small', '', `data-id="${h(s.id)}" data-paused="${s.paused ? 1 : 0}"`)}</div></div>`).join('');
  return `<section class="v12-card">${rwHead('Scheduled distributions', 'Recurring report runs consolidated into this workspace instead of a separate page.', PL.btn('New schedule', 'rw-schedule', 'primary', 'plus'))}<div class="v12-card-body v12-schedule-list">${cards || PL.empty(PL.may('analytics') ? 'No report is scheduled. Use “New schedule”.' : 'No report is scheduled for your area.')}</div></section>`;
};
PL.actions['rw-sched-run'] = (el) => rwBusy(el, async () => { const r = await PL.post(`/performance/reports/schedules/${el.dataset.id}/run`, {}); toast('Report run', r.status === 'pending_publication' ? `${r.reference} awaits approval before distribution.` : `${r.reference} was generated and distributed.`); await rwReload(); }, 'Not run');
PL.actions['rw-sched-toggle'] = (el) => rwBusy(el, async () => { const resume = el.dataset.paused === '1'; await PL.post(`/performance/reports/schedules/${el.dataset.id}/${resume ? 'resume' : 'pause'}`, {}); toast(resume ? 'Schedule resumed' : 'Schedule paused', resume ? 'It runs again from its next date.' : 'Nothing is sent while it is paused.'); await rwReload(); }, 'Not changed');
const rwPickHtml = () => {
  const o = PL.cache.rwopts.data; const chosen = PL.rw.pick.map((id) => o.recipients.find((p) => p.id === id)).filter(Boolean);
  return chosen.map((p) => `<button class="btn small" type="button" data-pl="rw-unpick" data-id="${h(p.id)}" title="Remove">${h(p.name)} ×</button>`).join('') || '<span class="muted">No recipient chosen.</span>';
};
const rwScheduleForm = async (defId) => {
  const e = rwOptions(); if (e.state !== 'ok') await e.pending; if (e.state !== 'ok') { toast('Not opened', e.error || ''); return; }
  const d = rwData(); const active = d.defs.filter((x) => x.status === 'active'); if (!active.length) { toast('No report to schedule', 'Create a report first.'); return; }
  const cur = defId ? d.schedules.find((s) => s.definitionId === defId && (s.isActive || s.paused)) : null;
  PL.rw.pick = cur ? [...cur.recipientIds] : [];
  const local = (v) => { const x = new Date(v); return new Date(x.getTime() - x.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
  const tomorrow = new Date(Date.now() + 86400000); tomorrow.setHours(8, 0, 0, 0);
  const body = `<form id="rwForm" class="form-grid" novalidate><div class="field full"><label>Report</label><select name="definitionId"${cur ? ' disabled' : ''}>${active.map((x) => rwOpt(x.id, x.name, defId)).join('')}</select></div><div class="field"><label>Frequency</label><select name="frequency">${['weekly', 'monthly', 'quarterly', ...(cur && cur.frequency === 'daily' ? ['daily'] : [])].map((x) => rwOpt(x, PL.label(x), cur ? cur.frequency : 'monthly')).join('')}</select></div><div class="field"><label>Next run</label><input type="datetime-local" name="startAt" value="${h(local(cur && new Date(cur.nextRunAt) > new Date() ? cur.nextRunAt : tomorrow))}"></div><div class="field full"><label>Recipients</label><div class="actions" data-rw-picked style="flex-wrap:wrap">${rwPickHtml()}</div><input type="search" data-rw-people autocomplete="off" placeholder="Search people by name or role"><div class="rw-people" hidden></div></div><div class="field full"><label>Publication control</label><select name="publicationControl">${rwOpt('approval', 'Require approval before distribution', cur ? cur.publicationControl : 'approval')}${rwOpt('auto', 'Auto-distribute approved template', cur ? cur.publicationControl : 'approval')}</select></div></form>${rwError}`;
  modal('Schedule Performance Report', 'Create a governed recurring report distribution.', body, `<button class="btn" data-action="close-overlays" type="button">Cancel</button>${cur ? PL.btn('Stop schedule', 'rw-schedule-stop', 'danger', '', `data-id="${h(cur.id)}"`) : ''}<button class="btn primary" type="button" data-pl="rw-schedule-save" data-id="${h(cur ? cur.id : '')}" data-def="${h(defId || '')}">${cur ? 'Save schedule' : 'Create schedule'}</button>`, 'xl');
};
window.addEventListener('input', (ev) => {
  const t = ev.target; if (!t || !t.matches || !t.matches('[data-rw-people]')) return;
  const q = t.value.trim().toLowerCase(); const box = t.parentElement.querySelector('.rw-people'); const o = PL.cache.rwopts.data;
  const hits = q.length < 2 ? [] : o.recipients.filter((p) => !PL.rw.pick.includes(p.id) && `${p.name} ${p.role}`.toLowerCase().includes(q)).slice(0, 12);
  box.hidden = q.length < 2; box.innerHTML = hits.map((p) => `<button type="button" data-pl="rw-pick" data-id="${h(p.id)}"><strong>${h(p.name)}</strong> <span class="muted">${h(p.role)}${p.department ? ` · ${h(p.department)}` : ''}</span></button>`).join('') || '<span class="muted">Nobody allowed to read reports matches.</span>';
}, true);
const rwRepick = () => { const b = document.querySelector('[data-rw-picked]'); if (b) b.innerHTML = rwPickHtml(); };
PL.actions['rw-pick'] = (el) => { if (!PL.rw.pick.includes(el.dataset.id)) PL.rw.pick.push(el.dataset.id); rwRepick(); const box = el.closest('.rw-people'); box.hidden = true; const s = box.parentElement.querySelector('[data-rw-people]'); s.value = ''; };
PL.actions['rw-unpick'] = (el) => { PL.rw.pick = PL.rw.pick.filter((x) => x !== el.dataset.id); rwRepick(); };
PL.actions['rw-schedule'] = (el) => rwBusy(el, () => rwScheduleForm(el.dataset.id || ''));
PL.actions['rw-schedule-save'] = (el) => rwBusy(el, async () => {
  const f = document.getElementById('rwForm').elements; const when = f.startAt.value ? new Date(f.startAt.value) : null;
  const problems = [];
  if (!when || Number.isNaN(+when) || when <= new Date()) problems.push('The next run must be in the future.');
  if (!PL.rw.pick.length) problems.push('Choose at least one recipient.');
  if (problems.length) { PL.formError(problems.join(' ')); return; }
  await PL.post('/performance/reports/schedules', { id: el.dataset.id || undefined, definitionId: f.definitionId.value, frequency: f.frequency.value, startAt: when.toISOString(), recipientIds: PL.rw.pick, publicationControl: f.publicationControl.value });
  closeOverlays(); toast('Schedule saved', 'The report runs on the date shown.'); await rwReload();
}, 'Not saved');
PL.actions['rw-schedule-stop'] = (el) => rwBusy(el, async () => { await PL.del(`/performance/reports/schedules/${el.dataset.id}`); closeOverlays(); toast('Schedule stopped', 'The report stays in the library.'); await rwReload(); }, 'Not stopped');

// ------------------------------------------------------------------------------------------------ history
const rwHistory = () => {
  const runs = rwData().runs; const pages = Math.max(1, Math.ceil(runs.length / 20)); PL.rw.hPage = Math.min(PL.rw.hPage, pages);
  const rows = runs.slice((PL.rw.hPage - 1) * 20, PL.rw.hPage * 20).map((r) => `<button type="button" class="v12-history" data-pl="rw-run" data-id="${h(r.id)}"><div class="rw-2"><strong>${h(r.report ? r.report.name : '—')}</strong><span>${h(r.runReference)}</span></div><span>${h(PL.fmtDateTime(r.generatedAt))}</span><span class="rw-2">${rwBadge(r.status)}${r.error ? `<span>${h(r.error)}</span>` : ''}</span><span>${r.recipientCount} recipient${r.recipientCount === 1 ? '' : 's'}</span></button>`).join('');
  return `<section class="v12-card">${rwHead('Report execution history', 'Immutable generation and distribution events.', `<button class="btn" type="button" data-pl="rw-export" ${runs.length ? '' : 'disabled'}>${PL.icon('download')}Export history</button>`)}<div class="v12-card-body v12-history-list">${rows || PL.empty('No report has been generated yet.')}${rwPager(PL.rw.hPage, pages, 'rw-hpage')}</div></section>`;
};
PL.actions['rw-hpage'] = (el) => { PL.rw.hPage += Number(el.dataset.to); PL.redraw(); };
PL.actions['rw-export'] = () => modal('Export history', `${rwData().runs.length} runs`, `<div class="v20-toolbar">${[['pdf', 'PDF'], ['excel', 'Excel'], ['csv', 'CSV']].map((k) => `<button class="btn" type="button" data-pl="rw-export-run" data-kind="${k[0]}">${k[1]}</button>`).join('')}</div>`, '<button class="btn" data-action="close-overlays" type="button">Close</button>', '');
PL.actions['rw-export-run'] = (el) => {
  const runs = rwData().runs; closeOverlays();
  PL.gkEmit(el.dataset.kind, { title: 'Report execution history', subtitle: `${runs.length} runs`, filename: 'performance-report-history', meta: [['Records', String(runs.length)], ['Organisation', PL.brand().org], ['Exported by', PL.me().name || '—'], ['Exported on', PL.fmtDateTime(new Date())]],
    columns: ['Run', 'Report', 'Generated', 'Generated by', 'Status', 'Recipients', 'Delivered', 'Records'],
    rows: runs.map((r) => [r.runReference, r.report ? r.report.name : '—', PL.fmtDateTime(r.generatedAt), r.generatedByName || '—', (rwStatus[r.status] || [r.status])[0], String(r.recipientCount), String(r.deliveredCount), String(r.rowCount)]) });
};

// ------------------------------------------------------------------------------------------------ run detail
const rwStat = (list) => `<div class="drawer-enterprise-grid-v7">${list.map((m) => `<div class="drawer-stat-v7"><span>${h(m[0])}</span><strong>${h(m[1])}</strong><small>${h(m[2])}</small></div>`).join('')}</div>`;
const rwSec = (title, sub, body) => `<section class="drawer-section-v7"><header><strong>${h(title)}</strong><span>${h(sub)}</span></header><div class="content">${body}</div></section>`;
const rwLine = (a, b, c) => `<div class="dense-line-v7"><strong>${h(a)}</strong><span>${h(b)}</span><em>${h(c)}</em></div>`;
const rwDrawRun = () => {
  const r = PL.rw.run; const el = document.querySelector('#drawer'); if (!el || !r) return;
  const sent = r.recipients.filter((x) => x.status === 'sent').length;
  const delivery = r.recipients.length ? `${Math.round((sent / r.recipients.length) * 100)}%` : '—';
  const status = (rwStatus[r.status] || [r.status])[0];
  const events = r.events.map((e) => `<div class="timeline-item"><span class="timeline-dot">•</span><div class="timeline-copy"><strong>${h(e.title)}</strong><span>${h(e.by)}${e.detail ? ` · ${h(e.detail)}` : ''}</span></div><span class="timeline-time">${h(new Date(e.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }))}</span></div>`).join('') || PL.empty('No audit event is recorded for this run.');
  const metric = (label, value, sub, tone) => `<div class="metric-v6" style="--tone:${tone}"><span>${h(label)}</span><strong>${h(value)}</strong><small>${h(sub)}</small></div>`;
  const item = (a, b, c, tone) => `<div class="side-item ${tone || ''}"><div><strong>${h(a)}</strong><span>${h(b)}</span></div><span>${h(c)}</span></div>`;
  const steps = [['Draft', r.status === 'failed' ? 'Failed' : 'Done'], ['Approval', !r.approvalRequired ? 'Not required' : r.publishedByName ? `Approved by ${r.publishedByName}` : 'Waiting'], ['Publication', r.status === 'published' || (r.status === 'generated' && !r.approvalRequired) ? 'Released' : 'Not released']];
  const retention = `${r.retentionYears}y`;
  const integrity = r.integrity ? String(r.integrity).slice(0, 12) : '—';
  const policy = `${r.classification} · downloads are logged`;
  const readers = {}; r.events.filter((e) => e.action === 'DOWNLOAD').forEach((e) => { readers[e.by] = (readers[e.by] || 0) + 1; });
  const actors = new Set(r.events.map((e) => e.by)).size;
  const summary = `<div class="meta-grid"><div class="meta-tile"><span>Status</span><strong>${h(status)}</strong></div><div class="meta-tile"><span>Runtime</span><strong>${r.runtimeMs == null ? '—' : r.runtimeMs < 1000 ? `${r.runtimeMs} ms` : `${Math.round(r.runtimeMs / 1000)} sec`}</strong></div><div class="meta-tile"><span>Delivery</span><strong>${h(delivery)}</strong></div><div class="meta-tile"><span>Evidence</span><strong>${h(r.integrityState)}</strong></div></div>${r.error ? `<div class="notice pl-error" role="alert"><div><strong>This run failed</strong><p>${h(r.error)}</p></div></div>` : ''}<div class="drawer-section"><h4>Audit events</h4><div class="timeline">${events}</div></div><div class="drawer-context-v6"><div class="metrics-v6">${metric('Classification', r.classification, 'RBAC', '#6517ff')}${metric('Version', r.version || '—', r.periodLabel || '', '#006cff')}${metric('Integrity', r.integrityState, `SHA-256 ${integrity}`, '#00b779')}${metric('Retention', retention, `Until ${PL.fmtDate(r.retainUntil)}`, '#ffad00')}</div><div class="context-split-v6"><section class="panel-v6"><div class="panel-head-v6"><div><h3>Lifecycle</h3><p>Draft → approval → publication</p></div></div><div class="panel-body-v6"><div class="side-list">${steps.map((s) => item(s[0], s[1], '')).join('')}</div></div></section><section class="panel-v6"><div class="panel-head-v6"><div><h3>Controls</h3><p>Document governance</p></div></div><div class="panel-body-v6"><div class="side-list">${item('Owner', r.ownerName || '—', '')}${item('Signatures', r.approvalRequired ? '1 approval required' : 'None required', r.approvalRequired ? (r.publishedByName ? 'Complete' : 'Waiting') : '—')}${item('Access review', 'Checked on every open and delivery', 'Active')}${item('Export policy', policy, 'Active')}</div></div></section></div></div>${r.recipients.length ? `<div class="drawer-section"><h4>Recipients</h4>${r.recipients.map((x) => rwLine(x.name, x.error || '', x.status === 'sent' ? 'Delivered' : x.status === 'failed' ? 'Not delivered' : 'Waiting')).join('')}</div>` : ''}`;
  const panels = {
    summary,
    analytics: rwStat([['Version', r.version || '—', 'this run'], ['Integrity', r.integrityState, 'SHA-256'], ['Readers', String(Object.keys(readers).length), 'who downloaded'], ['Retention', retention, 'policy active']]) + rwSec('Document lifecycle', 'Creation through controlled publication', steps.map((s) => rwLine(s[0], s[1], '')).join('')) + rwSec('Usage', 'Downloads of this run', Object.entries(readers).map(([n, c]) => rwLine(n, `${c} download${c === 1 ? '' : 's'}`, '')).join('') || PL.empty('Not downloaded yet.')),
    controls: rwStat([['Control posture', r.integrityState === 'Mismatch' || r.status === 'failed' ? 'Attention' : 'In order', 'integrity and status'], ['Access', 'Scoped', r.dataScope ? r.dataScope.join(', ') : 'Organisation data'], ['Audit', 'Enabled', 'every event kept'], ['Evidence', r.integrityState, 'stored files']]) + rwSec('Control matrix', 'Policy checks on this document', rwLine('Classification', r.classification, 'Applied') + rwLine('Export policy', policy, 'Active') + rwLine('Retention', `${r.retentionYears} years`, 'Active') + rwLine('Signatures', r.approvalRequired ? '1 approval required' : 'None required', r.approvalRequired && !r.publishedByName ? 'Waiting' : 'Complete')),
    history: rwStat([['Events', String(r.events.length), 'retained'], ['Actors', String(actors), 'unique'], ['Last change', r.events.length ? PL.fmtDate(r.events[r.events.length - 1].at) : '—', ''], ['Anomalies', '—', 'no detection rule']]) + rwSec('Document access and version history', 'Activity trail', r.events.slice().reverse().map((e) => rwLine(PL.fmtDateTime(e.at), `${e.title}${e.detail ? ` · ${e.detail}` : ''}`, e.by)).join('') || PL.empty('No events.')),
  };
  const tabs = [['summary', 'Summary'], ['analytics', 'Analytics'], ['controls', 'Controls'], ['history', 'History']];
  const actions = `<button class="btn" data-action="close-overlays" type="button">Close</button>${r.files.map((f) => PL.btn(f, 'rw-download', '', 'download', `data-id="${h(r.id)}" data-format="${h(f)}"`)).join('')}${r.status === 'pending_publication' ? PL.btn('Approve and distribute', 'rw-publish', 'primary', '', `data-id="${h(r.id)}"`) : ''}${r.status === 'failed' ? PL.btn('Retry', 'rw-retry', 'primary', '', `data-id="${h(r.id)}"`) : ''}`;
  el.innerHTML = `<div class="drawer-head"><div><h2>Report Run ${h(r.runReference)}</h2><p>Generation, recipients, approval chain and delivery evidence</p></div><button class="close-x" data-action="close-overlays" aria-label="Close">${PL.icon('x')}</button></div><div class="drawer-body"><p class="muted">${h(r.name)} · ${h(r.generatedByName)} · ${h(PL.fmtDateTime(r.generatedAt))}</p><nav class="drawer-tabs-v7" role="tablist">${tabs.map((t) => `<button type="button" role="tab" aria-selected="${PL.rw.dtab === t[0]}" class="${PL.rw.dtab === t[0] ? 'active' : ''}" data-pl="rw-dtab" data-tab="${t[0]}">${t[1]}</button>`).join('')}</nav><div class="drawer-panel-v7 active">${panels[PL.rw.dtab]}</div><div class="actions" style="margin-top:18px;flex-wrap:wrap">${actions}</div></div>`;
  el.classList.add('on'); document.querySelector('#scrim').classList.add('on'); PL.hideWrites(el);
};
const rwOpenRun = async (id) => { PL.rw.run = await PL.get(`/performance/reports/runs/${id}`); PL.rw.dtab = 'summary'; rwDrawRun(); };
PL.actions['rw-run'] = (el) => rwBusy(el, () => rwOpenRun(el.dataset.id), 'Not opened');
PL.actions['rw-dtab'] = (el) => { PL.rw.dtab = el.dataset.tab; rwDrawRun(); };
PL.actions['rw-download'] = (el) => rwBusy(el, async () => { rwSave(await PL.get(`/performance/reports/runs/${el.dataset.id}/file?format=${encodeURIComponent(el.dataset.format)}`)); PL.rw.run = await PL.get(`/performance/reports/runs/${el.dataset.id}`); rwDrawRun(); }, 'Not downloaded');
PL.actions['rw-publish'] = (el) => rwBusy(el, async () => { await PL.post(`/performance/reports/runs/${el.dataset.id}/publish`, {}); toast('Report approved', 'It was released to its recipients.'); await rwReload(); const t = PL.rw.dtab; await rwOpenRun(el.dataset.id); PL.rw.dtab = t; }, 'Not approved');
PL.actions['rw-retry'] = (el) => rwBusy(el, async () => { const r = await PL.post(`/performance/reports/runs/${el.dataset.id}/retry`, {}).catch(async (e) => { await rwReload(); throw e; }); toast('Report generated', r.reference); await rwReload(); await rwOpenRun(r.id); }, 'Retry failed');

// ------------------------------------------------------------------------------------------------ page
const RW_TABS = [['library', 'Library'], ['studio', 'Report Studio'], ['schedules', 'Schedules'], ['history', 'History']];
PL.rwPage = (dflt) => () => {
  const e = PL.rpLoad();
  const actions = `${PL.btn('New report', 'rw-new', 'primary', 'plus')}${PL.btn('Schedule report', 'rw-schedule', '', 'calendar')}`;
  const head = PL.head('Reporting', 'Performance Reports', 'Create, preview, schedule and audit reports from one organized reporting workspace.', actions);
  const gate = PL.gate(e, { key: 'reports', errorTitle: 'Reports could not be loaded' }); if (gate) return `<div class="page rw">${rwNoExport}${head}${gate}</div>`;
  const tab = PL.tab('preports', dflt);
  const tabs = `<div class="v12-tabs" role="tablist">${RW_TABS.filter((t) => PL.tabAllowed('preports', t[0])).map((t) => `<button type="button" role="tab" aria-selected="${tab === t[0]}" class="${tab === t[0] ? 'active' : ''}" data-pl="tab" data-key="preports" data-id="${t[0]}">${t[1]}</button>`).join('')}</div>`;
  const body = tab === 'studio' ? rwStudio() : tab === 'schedules' ? rwSchedules() : tab === 'history' ? rwHistory() : rwLibrary();
  return `<div class="page rw">${rwNoExport}${head}${tabs}${body}</div>`;
};
PL.pages.performanceReports = PL.rwPage('library');
PL.pages.adHocReports = PL.rwPage('studio');
PL.pages.scheduledReports = PL.rwPage('schedules');
PL.pages.reportHistory = PL.rwPage('history');
