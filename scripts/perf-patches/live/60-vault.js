/* Document Vault: /performance/vault. The original's layout over GET /performance/documents/vault/library: documents kept in the
 * vault plus the contracts, reviews, KPI evidence, corrective actions and report runs that belong in its folders. */
PL.VT_STATUS = { draft: 'Draft', in_review: 'In Review', approved: 'Approved', archived: 'Archived' };
PL.VT_FOLDERS = ['All documents', 'Strategy', 'Performance Contracts', 'Reviews', 'KPI Evidence', 'Corrective Actions', 'Performance Reports', 'Compliance Reports', 'Templates'];
PL.VT_PATHS = { contracts: '/performance/contracts', reviews: '/performance/reviews', corrective: '/performance/corrective', objectives: '/performance/objectives', scorecards: '/performance/scorecards', performanceReports: '/performance/performance-reports' };
PL.VT_PAGE = 25;
PL.vt = { folder: 'All documents', q: '', status: '', retention: '', page: 1, doc: null, edit: false, draft: null, version: null, url: null };
PL.vtLoad = () => PL.res('vault', () => PL.get('/performance/documents/vault/library'));
PL.vtMetaLoad = () => PL.res('vault-meta', () => PL.get('/performance/documents/vault/meta'));
PL.vtRows = () => {
  const e = PL.cache.vault; const s = PL.vt; const q = s.q.trim().toLowerCase();
  return (e && e.data ? e.data.rows : []).filter((d) => (s.folder === 'All documents' || d.folder === s.folder)
    && (!s.status || d.status === s.status) && (!s.retention || d.retentionLabel === s.retention)
    && (!q || `${d.name} ${d.code} ${d.ownerName || ''}`.toLowerCase().includes(q)));
};
PL.vtTone = (s) => (s === 'approved' ? 'approved' : s === 'in_review' ? 'in-review' : s === 'archived' ? '' : 'draft');
PL.vtKey = (k) => encodeURIComponent(k);
PL.vtRetention = (d) => `${d.retentionLabel}${d.retentionUntil ? ' · until ' + PL.fmtDate(d.retentionUntil) : ''}`;
PL.vtSize = (n) => (n == null ? '—' : n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

PL.vtTable = () => {
  const rows = PL.vtRows(); const pages = Math.max(1, Math.ceil(rows.length / PL.VT_PAGE));
  PL.vt.page = Math.min(Math.max(1, PL.vt.page), pages);
  const slice = rows.slice((PL.vt.page - 1) * PL.VT_PAGE, PL.vt.page * PL.VT_PAGE);
  const body = slice.map((d) => `<tr data-pl="vt-open" data-id="${h(d.id)}" style="cursor:pointer"><td><div class="cell-main"><span class="document-type ${d.badge === 'PDF' ? 'pdf' : d.badge === 'XLS' ? 'sheet' : 'doc'}">${h(d.badge)}</span><div class="cell-copy"><strong>${h(d.name)}</strong><span>${h(d.code)} · ${h(d.type)}</span></div></div></td><td>${h(d.folder)}</td><td>${h(d.version)}</td><td>${h(d.ownerName || '—')}</td><td>${PL.badge(d.statusLabel, PL.vtTone(d.status))}</td><td style="white-space:nowrap">${h(PL.fmtDate(d.updatedAt))}</td><td>${h(PL.vtRetention(d))}</td><td>${PL.badge(d.canEdit ? 'Edit + Preview' : 'Preview only')}</td><td><div class="actions"><button class="btn small" type="button" data-pl="vt-open" data-id="${h(d.id)}">Preview</button>${d.canEdit ? `<button class="btn small" type="button" data-pl="vt-edit-open" data-id="${h(d.id)}">Edit</button>` : ''}</div></td></tr>`).join('')
    || '<tr><td colspan="9" class="pl-empty-cell">No documents match this folder and these filters.</td></tr>';
  const pager = `<div class="table-tools" style="justify-content:space-between;padding:10px 12px"><span class="muted">Showing ${rows.length ? (PL.vt.page - 1) * PL.VT_PAGE + 1 : 0}–${Math.min(rows.length, PL.vt.page * PL.VT_PAGE)} of ${rows.length}</span><div class="actions"><button class="btn small" type="button" data-pl="vt-export"${rows.length ? '' : ' disabled'}>${PL.icon('download')}Export list</button><button class="btn small" type="button" data-pl="vt-page" data-to="-1"${PL.vt.page <= 1 ? ' disabled' : ''}>Previous</button><button class="btn small" type="button" data-pl="vt-page" data-to="1"${PL.vt.page >= pages ? ' disabled' : ''}>Next</button></div></div>`;
  return `<div class="table-wrap"><table><thead><tr>${['Document', 'Folder', 'Version', 'Owner', 'Status', 'Updated', 'Retention', 'Access', 'Actions'].map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody id="documentRows">${body}</tbody></table></div>${pager}`;
};

PL.pages.vault = () => {
  const e = PL.vtLoad(); PL.vtMetaLoad();
  const create = !!(e.data && e.data.can && e.data.can.create);
  const head = PL.head('Controlled Content', 'Document Vault', 'Secure, versioned performance documents with role-aware preview, editing, retention, approval and publication controls.',
    create ? `${PL.btn('Upload document', 'vt-upload', '', 'upload')}${PL.btn('New document', 'vt-new', 'primary', 'plus')}` : '') + '<span data-performance-page-exports="none" hidden></span>';
  const gate = PL.gate(e, { key: 'vault', errorTitle: 'The vault could not be loaded' });
  if (gate) return `<div class="page">${head}${gate}</div>`;
  const { rows, unavailable } = e.data; const s = PL.vt;
  const blk = (l, v, c = '') => `<div class="enterprise-meta-block-v7${c}"><span>${h(l)}</span><strong>${h(v)}</strong></div>`;
  const ctx = `<details class="sg-system-meta"><summary><strong>System &amp; governance context</strong><span>Audit on · governed data</span></summary><div class="sg-meta-grid">${blk('Workspace', 'Document Vault')}${blk('Entity', PL.brand().org)}${blk('Role scope', PL.me().role || '—')}${blk('Documents you can see', String(rows.length))}${blk('Control status', 'Audit enabled', ' status grow')}</div></details>`;
  const banner = `<div class="rbac-banner"><div><h3>Document access is policy-driven</h3><p>Preview, edit, approve, publish, share and download are independently controlled by role, document class, owner, status and audience.</p></div>${PL.badge(PL.me().role || '—')}</div>`;
  const warn = unavailable.length ? `<div class="notice pl-error" role="alert"><div><strong>Some folders could not be loaded</strong><p>${h(unavailable.join(', '))}</p></div><button class="btn small" type="button" data-pl="retry" data-key="vault">Try again</button></div>` : '';
  const folders = `<div class="folder-bar">${PL.VT_FOLDERS.map((f) => `<button type="button" class="folder${s.folder === f ? ' active' : ''}" data-pl="vt-folder" data-id="${h(f)}">${PL.icon('folder')}<span>${h(f)}</span></button>`).join('')}</div>`;
  const opts = (list, cur) => list.map(([v, l]) => `<option value="${h(v)}"${v === cur ? ' selected' : ''}>${h(l)}</option>`).join('');
  const retentions = [...new Set(rows.map((d) => d.retentionLabel))].sort();
  const tools = `<div class="table-tools" style="padding:12px 12px 0"><input type="search" data-vtf="q" placeholder="Search documents, IDs or owners" aria-label="Search documents" value="${h(s.q)}"><select data-vtf="status" aria-label="Status">${opts([['', 'All statuses'], ...Object.entries(PL.VT_STATUS)], s.status)}</select><select data-vtf="retention" aria-label="Retention class">${opts([['', 'All retention classes'], ...retentions.map((r) => [r, r])], s.retention)}</select><div style="margin-left:auto" id="vtCount">${PL.badge(`${PL.vtRows().length} documents`)}</div></div>`;
  return `<div class="page vt-page">${head}${ctx}${banner}${warn}${folders}<section class="card">${tools}<div id="vtTable">${PL.vtTable()}</div></section></div>`;
};
/* filtering redraws only the table, so the search box keeps its caret */
PL.vtRefilter = () => { const t = document.getElementById('vtTable'); if (!t) return PL.redraw(); t.innerHTML = PL.vtTable(); const c = document.getElementById('vtCount'); if (c) c.innerHTML = PL.badge(`${PL.vtRows().length} documents`); const w = document.querySelector('#workspace'); if (w) w.__plHtml = null; };
PL.wire.vault = (w) => { w.querySelectorAll('[data-vtf]').forEach((el) => { el[el.tagName === 'SELECT' ? 'onchange' : 'oninput'] = () => { PL.vt[el.dataset.vtf] = el.value; PL.vt.page = 1; PL.vtRefilter(); }; }); };
PL.actions['vt-folder'] = (el) => { PL.vt.folder = el.dataset.id; PL.vt.page = 1; PL.redraw(); };
PL.actions['vt-page'] = (el) => { PL.vt.page += Number(el.dataset.to); PL.vtRefilter(); };
PL.actions['vt-export'] = () => modal('Export document list', `${PL.vtRows().length} documents`, `<div class="v20-toolbar">${[['pdf', 'PDF'], ['excel', 'Excel'], ['csv', 'CSV']].map((k) => `<button class="btn" type="button" data-pl="vt-export-run" data-kind="${k[0]}">${k[1]}</button>`).join('')}</div>`, '<button class="btn" data-action="close-overlays" type="button">Close</button>', '');
PL.actions['vt-export-run'] = (el) => {
  const rows = PL.vtRows();
  PL.gkEmit(el.dataset.kind, { title: 'Document Vault', subtitle: `${PL.vt.folder} · ${rows.length} documents`, filename: 'document-vault', meta: [['Records', String(rows.length)], ['Organisation', PL.brand().org], ['Exported by', PL.me().name || '—'], ['Exported on', PL.fmtDateTime(new Date())]],
    columns: ['ID', 'Document', 'Class', 'Folder', 'Version', 'Owner', 'Status', 'Updated', 'Retention', 'Access'],
    rows: rows.map((d) => [d.code, d.name, d.type, d.folder, d.version, d.ownerName || '—', d.statusLabel, PL.fmtDate(d.updatedAt), PL.vtRetention(d), d.canEdit ? 'Edit + Preview' : 'Preview only']) });
};

// ------------------------------------------------------------------------------------------------------- the document view
PL.vtFetch = (key, version, kind = '') => PL.get(`/performance/documents/vault/library/${PL.vtKey(key)}${kind}${version ? '?version=' + version : ''}`);
PL.vtShell = (title, sub, actions, body, foot) => {
  const layer = document.querySelector('#modalLayer'); if (!layer) return;
  layer.innerHTML = `<section class="modal document-modal vt-doc" role="dialog" aria-label="${h(title)}"><div class="modal-head"><div><h2>${h(title)}</h2><p>${h(sub)}</p></div><div class="actions">${actions}<button class="close-x" type="button" data-action="close-overlays" aria-label="Close">${PL.icon('x')}</button></div></div>${body}<div class="modal-foot">${foot}</div></section>`;
  document.querySelector('#scrim')?.classList.add('on');
};
PL.vtOpen = async (key, edit = false, version = null) => {
  PL.vt.open = key; PL.vt.version = version;
  try { closeOverlays(); } catch (_) { /* nothing open */ }
  PL.vtShell('Document', 'Loading…', '', '<div class="pl-state pl-loading" role="status">Loading the document…</div>', '');
  try {
    const d = await PL.vtFetch(key, version);
    if (PL.vt.open !== key) return;
    d.fileData = null;
    if (d.file && d.file.stored && /^(application\/pdf|image\/(png|jpeg)|text\/)/.test(d.file.mime || '')) { try { d.fileData = await PL.vtFetch(key, version, '/file'); } catch (_) { d.fileData = null; } }
    PL.vt.doc = d; PL.vt.edit = !!(edit && d.actions.edit); PL.vt.draft = d.content;
    PL.vtDraw();
  } catch (e) {
    PL.vtShell('Document', '', '', `<div class="notice pl-state pl-error" role="alert"><div><strong>The document could not be opened</strong><p>${h(PL.msg(e))}</p></div></div>`, `<button class="btn" type="button" data-pl="vt-open" data-id="${h(key)}">Try again</button>`);
  }
};
PL.vtBytes = (f) => Uint8Array.from(atob(f.base64), (c) => c.charCodeAt(0));
PL.vtBlobUrl = (f) => { if (PL.vt.url) URL.revokeObjectURL(PL.vt.url); return (PL.vt.url = URL.createObjectURL(new Blob([PL.vtBytes(f)], { type: f.mime }))); };
PL.vtBody = (d) => {
  if (d.content != null) return PL.vt.draft;
  const head = `<h1>${h(d.name)}</h1>`;
  if (d.reportHtml) return `<iframe sandbox title="${h(d.name)}" style="width:100%;height:760px;border:0" srcdoc="${h(d.reportHtml)}"></iframe>`;
  const f = d.fileData;
  if (f && f.mime === 'application/pdf') return `<iframe class="v12-file-preview" title="${h(d.name)} preview" style="width:100%;height:760px;border:0" src="${PL.vtBlobUrl(f)}"></iframe>`;
  if (f && /^image\//.test(f.mime)) return `${head}<img alt="${h(d.name)}" style="max-width:100%;height:auto" src="${PL.vtBlobUrl(f)}">`;
  if (f && /^text\//.test(f.mime)) return `${head}<pre style="white-space:pre-wrap">${h(new TextDecoder().decode(PL.vtBytes(f)).slice(0, 200000))}</pre>`;
  return `${head}<p>This ${h(d.type.toLowerCase())} is stored as a file${d.file && d.file.size ? ` (${h(PL.vtSize(d.file.size))})` : ''} and has no on-screen preview. Use Download to open it.</p>`;
};
PL.vtDraw = () => {
  const d = PL.vt.doc; if (!d) return; const a = d.actions; const edit = PL.vt.edit; const b = PL.brand();
  const id = `data-id="${h(d.id)}"`;
  const btn = (label, act, kind = '', ico = '') => PL.btn(label, act, kind, ico, `type="button" ${id}`);
  const link = d.link && PL.VT_PATHS[d.link.page] ? btn('Open source record', 'vt-source', '', 'link') : '';
  const meta = [['Document ID', d.code], ['Version', d.version], ['Status', d.statusLabel], ['Owner', d.ownerName || '—'], ['Audience', d.audience], ['Retention', PL.vtRetention(d)], ['Updated', PL.fmtDate(d.updatedAt)], [d.approvedByName ? 'Approved by' : 'Classification', d.approvedByName || 'Enterprise controlled']];
  const content = PL.vtBody(d);
  const embedded = /^<iframe/.test(content);
  const left = embedded ? '' : edit
    ? `<div class="doc-editor-panel"><div class="doc-toolbar"><button class="tool-btn" type="button" data-pl="vt-format" data-cmd="bold"><b>B</b></button><button class="tool-btn" type="button" data-pl="vt-format" data-cmd="italic"><i>I</i></button><button class="tool-btn" type="button" data-pl="vt-format" data-cmd="insertUnorderedList">• List</button><button class="tool-btn" type="button" data-pl="vt-format" data-cmd="formatBlock">H2</button><span class="tiny" style="align-self:center;margin-left:auto">Autosave off · Save creates a new version</span></div><div class="doc-editor-scroll"><div id="richEditor" class="rich-editor" contenteditable="true">${content}</div></div></div>`
    : `<div class="doc-editor-panel"><div class="read-only-banner">${d.historic ? 'Read-only: this is an earlier version.' : a.edit ? 'Preview mode - choose Edit document to modify this draft.' : 'Read-only by policy for your current role or this document status.'}${d.approvalNote ? ' ' + h(d.approvalNote) : ''}</div><div class="doc-editor-scroll"><div class="rich-editor" contenteditable="false">${content}</div></div></div>`;
  const paper = `<div class="doc-preview-panel"><article class="paper v14-gold-document"><div class="paper-letterhead">${b.logo ? `<img src="${h(b.logo)}" alt="${h(b.name)}">` : `<strong>${h(b.name)}</strong>`}<div>Performance Management<br>Controlled Document</div></div><div class="v14-doc-meta">${meta.map(([k, v]) => `<div><span>${h(k)}</span><strong>${h(v)}</strong></div>`).join('')}</div><div id="docPreview" class="doc-content">${content}</div><div class="v14-doc-seal"><span>Governed under ${h(b.name)} Performance Management document controls</span><strong>Versioned · auditable · role-controlled</strong></div><div class="paper-footer"><span>${h(d.code)} · ${h(d.version)}</span><span>Controlled copy · ${h(d.audience)}</span></div></article></div>`;
  const actions = a.edit ? btn(edit ? 'Preview mode' : 'Edit document', 'vt-mode', '', 'edit') : '';
  const printable = d.content != null || (d.file && d.file.mime === 'application/pdf') || d.reportHtml;
  const foot = `<span class="tiny" style="margin-right:auto">Retention: ${h(PL.vtRetention(d))} · Last updated ${h(PL.fmtDate(d.updatedAt))}</span>${edit ? '<input id="vtNote" maxlength="500" placeholder="What changed (optional)" aria-label="What changed" style="max-width:220px">' : ''}${link}${a.details ? btn('Details', 'vt-edit') : ''}${a.newFile ? btn('New version', 'vt-version', '', 'upload') : ''}${a.remove ? btn('Delete', 'vt-delete', 'danger') : ''}${a.archive ? btn('Archive', 'vt-archive', 'danger') : ''}${btn('Version history', 'vt-history', '', 'history')}${d.file ? btn('Download', 'vt-download', '', 'download') : ''}${printable ? btn('Print / PDF', 'vt-pdf', '', 'print') : ''}${a.reject ? btn('Return to draft', 'vt-reject') : ''}${a.submit && !edit ? btn('Submit for review', 'vt-submit', 'primary', 'check') : ''}${a.approve ? btn('Approve', 'vt-approve', 'primary', 'check') : ''}${edit ? btn('Save new version', 'vt-save', 'primary', 'file') : ''}`;
  PL.vtShell(d.name, `${d.code} · ${d.version} · ${d.statusLabel} · ${d.ownerName || '—'}`, actions, `<div class="doc-workbench"${embedded ? ' style="grid-template-columns:1fr"' : ''}>${left}${paper}</div>`, foot);
  const ed = document.getElementById('richEditor');
  if (ed) {
    ed.addEventListener('input', () => { PL.vt.draft = ed.innerHTML; const p = document.getElementById('docPreview'); if (p) p.innerHTML = ed.innerHTML; });
    document.querySelectorAll('.vt-doc .tool-btn').forEach((t) => t.addEventListener('mousedown', (e) => e.preventDefault()));
  }
};
PL.actions['vt-open'] = (el) => PL.vtOpen(el.dataset.id);
PL.actions['vt-edit-open'] = (el) => PL.vtOpen(el.dataset.id, true);
PL.actions['vt-mode'] = () => { PL.vt.edit = !PL.vt.edit; PL.vtDraw(); };
PL.actions['vt-format'] = (el) => {
  const ed = document.getElementById('richEditor'); if (!ed) return; ed.focus();
  document.execCommand(el.dataset.cmd, false, el.dataset.cmd === 'formatBlock' ? 'h2' : null);
  ed.dispatchEvent(new Event('input'));
};
PL.vtBusy = async (el, fn) => { if (el.disabled) return; el.disabled = true; el.classList.add('pl-busy'); try { await fn(); } finally { el.disabled = false; el.classList.remove('pl-busy'); } };
PL.actions['vt-save'] = (el) => PL.vtBusy(el, async () => {
  const d = PL.vt.doc; const ed = document.getElementById('richEditor'); if (!ed) return;
  const note = (document.getElementById('vtNote') || {}).value;
  const fd = new FormData(); fd.append('changeNote', (note || '').trim() || 'Content edited in the vault'); fd.append('content', ed.innerHTML);
  const r = await PL.post(`/performance/documents/vault/${d.id}/versions`, fd);
  toast('New version saved', `${r.version} was created and added to the audit trail.`);
  PL.run('vault'); await PL.vtOpen(d.id);
});
PL.vtSaveFile = (f) => {
  const a = document.createElement('a');
  if (f.url) { a.href = f.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; } else { a.href = URL.createObjectURL(new Blob([PL.vtBytes(f)], { type: f.mime })); a.download = f.filename; setTimeout(() => URL.revokeObjectURL(a.href), 10000); }
  document.body.appendChild(a); a.click(); a.remove();
};
PL.actions['vt-download'] = (el) => PL.vtBusy(el, async () => { const f = await PL.vtFetch(el.dataset.id, PL.vt.version, '/file'); PL.vtSaveFile(f); toast('Download ready', f.filename || ''); });
PL.actions['vt-pdf'] = (el) => PL.vtBusy(el, async () => { const f = await PL.vtFetch(el.dataset.id, PL.vt.version, '/pdf'); PL.vtSaveFile(f); toast('PDF ready', f.filename || ''); });
PL.actions['vt-source'] = () => { const d = PL.vt.doc; const l = d.link; const query = l.page === 'corrective' ? `?action=${encodeURIComponent(String(d.id).split('~')[1] || '')}` : (l.query || ''); window.location.assign(PL.VT_PATHS[l.page] + query); };
PL.actions['vt-history'] = () => {
  const d = PL.vt.doc;
  const vers = d.versions.map((v) => `<div class="list-row"><div class="list-main"><strong>${h(v.label)}${v.current ? ' · current' : ''}</strong><span>${h([PL.fmtDateTime(v.at), v.by, v.note].filter(Boolean).join(' · '))}</span></div>${v.readOnlyList || d.source !== 'vault' ? '' : `<button class="btn small" type="button" data-pl="vt-open-version" data-id="${h(d.id)}" data-version="${v.no}">Open</button>`}</div>`).join('');
  const events = d.events.map((x) => `<div class="list-row"><div class="list-main"><strong>${h(x.title)}</strong><span>${h([PL.fmtDateTime(x.at), x.by, x.note].filter(Boolean).join(' · '))}</span></div></div>`).join('');
  try { closeOverlays(); } catch (_) { /* n/a */ }
  /* written into the drawer directly: openDrawer() adds the runtime's typed-in analytics tiles */
  const el = document.querySelector('#drawer'); if (!el) return;
  el.innerHTML = `<div class="drawer-head"><div><h2>Version history</h2><p>${h(d.code)} · controlled document</p></div><button class="close-x" type="button" data-action="close-overlays" aria-label="Close">${PL.icon('x')}</button></div><div class="drawer-body"><h3>Versions</h3><div class="list">${vers}</div>${events ? `<div class="divider"></div><h3>Audit trail</h3><div class="list">${events}</div>` : ''}<div class="divider"></div><div class="sensitive-mask"><span>Versions are immutable after approval and remain searchable under retention policy.</span>${PL.badge('Controlled')}</div><div class="actions" style="margin-top:18px">${PL.btn('Back to document', 'vt-open', '', '', `type="button" data-id="${h(d.id)}"`)}</div></div>`;
  el.classList.add('on'); document.querySelector('#scrim')?.classList.add('on');
};
PL.actions['vt-open-version'] = (el) => { try { closeOverlays(); } catch (_) { /* n/a */ } PL.vtOpen(el.dataset.id, false, Number(el.dataset.version)); };

// ------------------------------------------------------------------------------------------------------- create, upload, lifecycle
PL.vtMetaFields = () => {
  const m = (PL.cache['vault-meta'] || {}).data || { folders: [], retentionClasses: [], audiences: [] };
  return [
    { k: 'folder', label: 'Folder', type: 'select', required: true, options: m.folders },
    { k: 'ownerId', label: 'Owner (defaults to you)', type: 'user' },
    { k: 'retentionClass', label: 'Retention', type: 'select', required: true, options: m.retentionClasses },
    { k: 'audience', label: 'Audience', type: 'select', required: true, options: m.audiences },
  ];
};
PL.vtInitial = () => ({ folder: PL.VT_FOLDERS.indexOf(PL.vt.folder) > 0 ? PL.vt.folder : '', retentionClass: '7_years', audience: 'Leadership' });
PL.actions['vt-new'] = () => {
  const m = (PL.cache['vault-meta'] || {}).data; if (!m) { if ((PL.cache['vault-meta'] || {}).state === 'error') PL.run('vault-meta'); return toast('Still loading', 'Try again in a moment.'); }
  const [folder, owner, retention, audience] = PL.vtMetaFields();
  PL.form({ title: 'New Performance Document', sub: 'Create a controlled, versioned document from a blank page or template.', wide: true, submitLabel: 'Create document', doneTitle: 'Document created', initial: { ...PL.vtInitial(), template: 'blank' },
    fields: [{ k: 'name', label: 'Document title', required: true, maxlength: 255, span2: true }, folder, { k: 'template', label: 'Template', type: 'select', blank: false, options: m.templates }, owner, retention, { ...audience, span2: true }],
    onSubmit: async (v) => { const r = await PL.post('/performance/documents/vault/authored', { name: v.name, folder: v.folder, template: v.template, ownerId: v.ownerId || null, retentionClass: v.retentionClass, audience: v.audience }); PL.vtCreated = r.id; return 'A version 1 draft was added to the Document Vault.'; },
    after: () => PL.vtOpen(PL.vtCreated, true) });
};
PL.vtCheckFile = (v) => (v.file && v.file.size > 15 * 1048576 ? 'The file is larger than 15 MB.' : null);
PL.actions['vt-upload'] = () => PL.form({ title: 'Upload document', sub: 'The file is checked, stored with a checksum and added as a draft, version 1.', wide: true, submitLabel: 'Upload', doneTitle: 'Document uploaded', initial: PL.vtInitial(), validate: PL.vtCheckFile,
  fields: [{ k: 'file', label: 'File (PDF, image, Office, CSV or text, up to 15 MB)', type: 'file', required: true, span2: true, accept: '.pdf,.png,.jpg,.jpeg,.doc,.docx,.xls,.xlsx,.pptx,.csv,.txt,.md' }, { k: 'name', label: 'Title (defaults to the file name)', maxlength: 255, span2: true }, ...PL.vtMetaFields()],
  onSubmit: async (v) => { const fd = new FormData(); fd.append('file', v.file); ['name', 'folder', 'ownerId', 'retentionClass', 'audience'].forEach((k) => { if (v[k]) fd.append(k, v[k]); }); const r = await PL.post('/performance/documents/vault/upload', fd); PL.vtCreated = r.id; return `${r.name} is in the vault as ${r.version}.`; },
  after: () => PL.vtOpen(PL.vtCreated) });
PL.vtAfter = (id) => () => PL.vtOpen(id);
PL.actions['vt-edit'] = () => {
  const d = PL.vt.doc;
  const m = PL.cache['vault-meta'].data;
  PL.form({ title: 'Document details', sub: d.name, wide: true, submitLabel: 'Save changes', doneTitle: 'Details updated', after: PL.vtAfter(d.id),
    initial: { name: d.name, folder: d.folder, ownerId: d.ownerId, audience: d.audience, retentionClass: (m.retentionClasses.find((r) => r.label === d.retentionLabel) || {}).value },
    fields: [{ k: 'name', label: 'Document title', required: true, maxlength: 255, span2: true }, ...PL.vtMetaFields()],
    onSubmit: async (v) => { await PL.put(`/performance/documents/vault/${d.id}`, { name: v.name, folder: v.folder, ownerId: v.ownerId || null, retentionClass: v.retentionClass, audience: v.audience }); return `${v.name} was updated.`; } });
};
PL.actions['vt-version'] = () => {
  const d = PL.vt.doc;
  PL.form({ title: 'New version', sub: `${d.name} · currently ${d.version}`, wide: true, submitLabel: 'Save new version', doneTitle: 'Version added', after: PL.vtAfter(d.id), validate: PL.vtCheckFile,
    fields: [{ k: 'file', label: 'File', type: 'file', required: true, span2: true }, { k: 'changeNote', label: 'What changed', required: true, maxlength: 500, span2: true }],
    onSubmit: async (v) => { const fd = new FormData(); fd.append('changeNote', v.changeNote); fd.append('file', v.file); const r = await PL.post(`/performance/documents/vault/${d.id}/versions`, fd); return `${r.name} is now ${r.version}.`; } });
};
PL.vtMove = (label, path, needNote, noteLabel, danger) => () => {
  const d = PL.vt.doc;
  PL.form({ title: label, sub: d.name, danger, submitLabel: label, doneTitle: `${label} done`, after: PL.vtAfter(d.id), fields: [{ k: 'note', label: noteLabel, type: 'textarea', required: needNote, span2: true, maxlength: 1000 }],
    onSubmit: async (v) => { await PL.post(`/performance/documents/vault/${d.id}/${path}`, { note: v.note || null }); return `${d.name}: ${label.toLowerCase()}.`; } });
};
PL.actions['vt-submit'] = PL.vtMove('Submit for review', 'submit', false, 'Note to the reviewer (optional)');
PL.actions['vt-approve'] = PL.vtMove('Approve', 'approve', false, 'Approval note (optional)');
PL.actions['vt-reject'] = PL.vtMove('Return to draft', 'reject', true, 'What needs to change');
PL.actions['vt-archive'] = PL.vtMove('Archive', 'archive', true, 'Why it is being archived', true);
PL.actions['vt-delete'] = () => { const d = PL.vt.doc; PL.confirm({ title: 'Delete draft', sub: d.name, danger: true, confirmLabel: 'Delete document', body: 'The draft and its versions are removed from the vault.', doneTitle: 'Document deleted', onConfirm: async () => { await PL.del(`/performance/documents/vault/${d.id}`); return `${d.name} was deleted.`; } }); };
