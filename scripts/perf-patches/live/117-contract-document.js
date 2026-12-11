/* Performance Contracts: the controlled-document viewer (Preview document, Print / PDF, Version history) and every export of the page.
   - PL.contractPreview(id)                the original `document-modal`, generated from the contract workspace (real data, real owner, real sign-off)
   - PL.contractExport(id, kind)           one contract as docx | pdf (the branded client contract document) or csv | excel (branded table)
   - PL.contractsExportRegister(kind)      the registry exactly as filtered (search, FY, status, type, department, KPI card, sort), every page
   The brand (name, logo, address, e-mail, website) always comes from lib/branding.ts through window.__ARCUS_BRAND; nothing here names a company. */

/* ---- brand ------------------------------------------------------------------------------------------------------------ */
PL.ctBrand = (src) => {
  const b = src || window.__ARCUS_BRAND || {}; const lines = Array.isArray(b.addressLines) ? b.addressLines : [];
  return { key: b.key || '', name: b.name || 'The organisation', org: b.legalName || b.name || 'The organisation', logo: b.contractLogo || b.logo || '', letterhead: b.letterhead || null,
    address: lines.filter(Boolean).join(', '), email: b.email || '', website: b.website || '', phone: b.phone || '', prefix: b.filePrefix || '', headerTitle: b.headerTitle || '' };
};
PL.ctBrandContact = (b) => [b.address, b.phone, b.email, b.website].filter(Boolean).join(' · ');

/* ---- small formatters (date-only values are UTC calendar days, never shifted by the browser's zone) ------------------------- */
PL.ctDay = (v, withYear) => { if (!v) return ''; const d = new Date(v); if (Number.isNaN(d.getTime())) return ''; return d.toLocaleDateString('en-GB', Object.assign({ timeZone: 'UTC', day: '2-digit', month: 'short' }, withYear === false ? {} : { year: 'numeric' })); };
PL.ctPeriodText = (a, b) => {
  if (!a || !b) return PL.ctDay(a) || PL.ctDay(b) || '—'; const x = new Date(a); const y = new Date(b);
  return x.getUTCFullYear() === y.getUTCFullYear() ? `${PL.ctDay(a, false)} – ${PL.ctDay(b)}` : `${PL.ctDay(a)} – ${PL.ctDay(b)}`;
};
PL.ctWt = (v) => { const n = Number(v); return v == null || v === '' || !Number.isFinite(n) ? '—' : `${Math.round(n * 100) / 100}%`; };
PL.ctSlug = (x) => String(x == null ? '' : x).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
PL.ctTypeLabel = (t) => ({ EMPLOYEE: 'Individual', DEPARTMENT: 'Department', CEO: 'CEO', BOARD: 'Board' })[String(t || '').toUpperCase()] || (t ? PL.label(t) : '');
const ctPick = (o, ...ks) => { for (const k of ks) { const v = k.split('.').reduce((a, p) => (a == null ? a : a[p]), o); if (v != null && v !== '') return v; } return ''; };
const ctName = (x) => (x && typeof x === 'object' ? x.name || x.title || '' : x || '');

/* ---- the document model: one shape for the preview, print, CSV and Excel, built from GET /performance/contracts/:id/workspace -- */
PL.ctSignRoles = { employee: 'Employee acknowledgement', manager: 'Manager acknowledgement', hr: 'HR approval' };
PL.ctDocModel = (w, doc) => {
  w = w || {}; doc = doc || {}; const sc = w.scope || {}; const nar = w.narrative || {}; const gov = w.governance || {}; const wd = w.document || {};
  const type = String(ctPick(w, 'type', 'contractType') || '').toUpperCase(); const emp = ctName(sc.employee) || ctPick(doc, 'header.employee') || ctPick(w, 'subjectName');
  const dept = ctPick(sc, 'department') || ctPick(doc, 'header.department') || ctPick(w, 'departmentName'); const holder = type === 'DEPARTMENT' ? dept || emp : emp || dept || ctPick(w, 'title');
  const periodStart = ctPick(sc, 'periodStart') || w.periodStart; const periodEnd = ctPick(sc, 'periodEnd') || w.periodEnd;
  const fy = ctPick(w, 'fy') || (periodStart ? new Date(periodStart).getUTCFullYear() : '');
  const objectives = (w.objectives || []).map((o) => ({ id: o.id, title: o.title || '', goal: ctName(o.linkedGoal) || ctName(o.linkedCompanyGoal), perspective: o.perspective || '', weight: o.weight, measure: o.measure || '', target: o.target || '', evidence: o.evidenceSource || '', progress: o.progressPct }));
  const weightTotal = w.weightTotal != null ? Number(w.weightTotal) : objectives.reduce((a, o) => a + (Number(o.weight) || 0), 0);
  const sigs = (w.signatures || []).map((s) => ({ role: s.role, label: PL.ctSignRoles[s.role] || s.label || PL.label(s.role), name: s.name || '', state: s.state || (s.signedAt ? 'signed' : 'pending'), signedAt: s.signedAt || null }));
  const versions = (w.versions || []).map((v) => ({ label: v.label || (v.versionNo != null ? 'v' + v.versionNo : ''), status: v.status || '', at: v.effectiveFrom || v.at || null, by: v.by || '', reason: v.reason || '', weightTotal: v.weightTotal }));
  const history = (w.history || []).map((e) => ({ at: e.at, label: e.label || PL.label(e.event), actor: e.actorName || '', note: e.note || '' }));
  const updated = wd.updatedAt || (history[0] && history[0].at) || (versions[0] && versions[0].at) || '';
  const acts = w.allowedActions || [];
  return {
    id: w.id, code: ctPick(w, 'code') || ctPick(wd, 'documentId'), type, typeLabel: PL.ctTypeLabel(type), fy, holder, employee: emp, department: dept, role: ctPick(sc, 'roleTitle') || ctPick(sc, 'employee.role'),
    manager: ctName(sc.lineManager) || ctName(sc.reviewer), cadence: ctPick(sc, 'reviewCadence'), period: PL.ctPeriodText(periodStart, periodEnd), periodStart, periodEnd,
    version: ctPick(wd, 'version') || ctPick(w, 'version'), status: ctPick(w, 'statusLabel') || PL.label(w.status), phase: w.phase || '',
    owner: ctPick(wd, 'owner') || ctPick(doc, 'owner'), audience: ctPick(wd, 'audience') || ctPick(doc, 'audience'), retention: ctPick(wd, 'retention') || ctPick(gov, 'retention') || ctPick(doc, 'retention'), classification: ctPick(wd, 'classification') || ctPick(doc, 'classification') || 'Enterprise controlled',
    updated: updated ? PL.fmtDate(updated) : '—', narrative: nar.bodyText || ctPick(doc, 'narrative'), notes: nar.notes || ctPick(doc, 'notes'), development: nar.development || ctPick(doc, 'development'),
    objectives, weightTotal, governance: gov, govText: ctPick(doc, 'governanceText'), signoff: sigs, versions, history, canEdit: acts.includes('editNarrative') || acts.includes('edit'), canAmend: acts.includes('amend'), canReopen: acts.includes('reopen'), closed: String(w.status || '').toUpperCase() === 'CLOSED', statusKey: String(w.status || '').toUpperCase(),
  };
};

/* governance wording is written from the contract itself: the real weight total, the real linkage, the real cadence (the API's static governanceText would claim every KPI is linked even when none is) */
PL.ctGovText = (m) => {
  const n = m.objectives.length; const unlinked = m.objectives.filter((o) => !o.goal).length; const g = m.governance || {};
  const total = Math.abs(m.weightTotal - 100) < 0.005 ? 'Objective weights total 100%.' : `Objective weights total ${PL.ctWt(m.weightTotal)} and must total 100% before signatures can be requested.`;
  const link = !n ? 'No objective has been recorded yet.' : unlinked ? `${unlinked} of ${n} objective${n === 1 ? ' is' : 's are'} not yet linked to an approved company goal.` : 'Every KPI is linked to an approved company goal.';
  const ca = g.changeApproval ? String(g.changeApproval).replace(/^./, (c) => c.toLowerCase()) : 'manager and HR/M&E'; const change = `Changes require ${ca}${/approv|required/i.test(ca) ? '' : ' approval'}.`;
  const cad = m.cadence ? `Evidence is reviewed at each ${String(m.cadence).toLowerCase()} check-in.` : 'Evidence is reviewed at each check-in.';
  return `${total} ${link} ${change} ${cad}`;
};
PL.ctSignParts = (m) => (m.signoff.length ? m.signoff.map((s) => `${s.label}: ${s.state === 'signed' ? 'Signed' + (s.signedAt ? ' ' + PL.fmtDate(s.signedAt) : '') : s.state === 'pending' ? 'Pending' : 'Not requested'}`) : ['No signature has been requested yet.']);

/* the controlled document's content (the same markup as the original's contract document) */
PL.ctDocBody = (m) => {
  const strong = (k, v) => (v ? `<strong>${h(k)}:</strong> ${h(v)}` : '');
  const line = (...a) => a.filter(Boolean).join(' &nbsp; ');
  const who = m.type === 'EMPLOYEE' || !m.type ? line(strong('Employee', m.employee), strong('Role', m.role), strong('Department', m.department)) : line(strong('Contract type', m.typeLabel), strong(m.type === 'DEPARTMENT' ? 'Department' : 'Holder', m.holder), m.type === 'DEPARTMENT' ? '' : strong('Department', m.department));
  const rows = m.objectives.map((o) => `<tr><td>${h(o.title)}</td><td>${h(o.goal || 'Unlinked')}</td><td>${h(o.perspective || '—')}</td><td>${h(PL.ctWt(o.weight))}</td><td>${h(o.measure || '—')}</td><td>${h(o.target || '—')}</td><td>${h(o.evidence || '—')}</td></tr>`).join('');
  const table = m.objectives.length ? `<table><tbody><tr><th>Objective / KPI</th><th>Linked company goal</th><th>Perspective</th><th>Weight</th><th>Measure</th><th>Target</th><th>Evidence</th></tr>${rows}</tbody></table>` : '<p>No objective has been recorded on this contract yet.</p>';
  return `<h1>Performance Contract — ${h(m.holder || m.code)}</h1><p>${line(strong('Contract ID', m.code), strong('Review period', m.period))}</p><p>${who}</p><p>${line(strong('Manager', m.manager), strong('Review cadence', m.cadence))}</p>`
    + `<h2>Contract narrative</h2><p>${h(m.narrative || 'No narrative has been written for this contract yet.')}</p>${m.development ? `<h2>Development commitments</h2><p>${h(m.development)}</p>` : ''}`
    + `<h2>Performance objectives &amp; KPI alignment</h2>${table}${m.notes ? `<h2>Contract notes</h2><p>${h(m.notes)}</p>` : ''}`
    + `<h2>Governance</h2><p>${h(PL.ctGovText(m))}</p><h2>Sign-off</h2><p>${PL.ctSignParts(m).map(h).join(' &nbsp; ')}</p>${(m.signoff || []).some((s) => s.image) ? `<div style="display:flex;gap:28px;flex-wrap:wrap;margin-top:12px">${m.signoff.filter((s) => s.image).map((s) => `<figure style="margin:0;min-width:160px"><img src="${s.image}" alt="Signature of ${h(s.name)}" style="height:44px;max-width:200px;display:block;border-bottom:1px solid #98a2b3"><figcaption style="font-size:10px">${h(s.name)} · ${h(s.label)}</figcaption></figure>`).join('')}</div>` : ''}`;
};
/* the controlled-document footer: the six fields the original prints, in its order */
PL.ctFooterCells = (m) => [['Document ID', m.code], ['Version', m.version], ['Status', m.status + (m.phase ? ' · ' + PL.label(m.phase) : '')], ['Owner', m.owner || '—'], ['Audience', m.audience || '—'], ['Retention', m.retention || '—']];
PL.ctDocMetaCells = (m) => [['Document ID', m.code], ['Version', m.version], ['Status', m.status + (m.phase ? ' · ' + PL.label(m.phase) : '')], ['Owner', m.owner || '—'], ['Audience', m.audience || '—'], ['Retention', m.retention || '—'], ['Updated', m.updated], ['Classification', m.classification]];
PL.ctDocPaper = (m, b, origin) => {
  const cell = ([k, v]) => `<div><span>${h(k)}</span><strong>${h(v)}</strong></div>`;
  const logo = b.logo ? `<img class="pc-doc-logo" src="${h((origin || '') + b.logo)}" alt="${h(b.name)}">` : '';
  const contact = PL.ctBrandContact(b);
  return `<article class="paper v14-gold-document"><div class="paper-letterhead"><div class="pc-doc-brand">${logo}<div class="pc-doc-org"><strong>${h(b.org)}</strong>${contact ? `<small>${h(contact)}</small>` : ''}</div></div><div>Performance Management<br>Controlled Document</div></div>`
    + `<div class="v14-doc-meta">${PL.ctDocMetaCells(m).map(cell).join('')}</div><div id="docPreview" class="doc-content">${PL.ctDocBody(m)}</div>`
    + `<div class="v14-doc-seal"><span>Governed under ${h(b.name)} Performance Management document controls</span><strong>Versioned · auditable · role-controlled</strong></div>`
    + `<div class="paper-footer pc-doc-footer"><span>${PL.ctFooterCells(m).map(([k, v]) => `${h(k)}: ${h(v)}`).join(' · ')}</span><span>Controlled copy</span></div></article>`;
};

/* Print / PDF: a standalone branded controlled copy. Pure: returns the HTML; ct-doc-print writes it into a hidden frame and prints it. */
PL.ctPrintHtml = (m, b, origin) => {
  const css = '*{box-sizing:border-box}body{font-family:Roboto,"Segoe UI",Arial,sans-serif;color:#162033;margin:0;padding:32px 40px;line-height:1.55;font-size:12px}header{display:flex;justify-content:space-between;align-items:center;gap:16px;border-bottom:3px solid #102a4f;padding-bottom:14px;margin-bottom:16px}.brand{display:flex;align-items:center;gap:12px}.brand img{max-height:52px;max-width:200px;width:auto;height:auto;object-fit:contain}.brand strong{display:block;font-size:14px;color:#102a4f}.brand small{display:block;font-size:9.5px;color:#64748b;margin-top:2px}header .tag{text-align:right;font-size:9px;letter-spacing:.12em;text-transform:uppercase;color:#40506a}.meta{display:grid;grid-template-columns:repeat(4,1fr);gap:1px;background:#dfe5ee;border:1px solid #dfe5ee;margin:0 0 22px}.meta div{background:#f8fafc;padding:8px 10px}.meta span{display:block;font-size:8px;text-transform:uppercase;letter-spacing:.07em;color:#7b8798}.meta strong{display:block;font-size:11px;margin-top:2px;color:#1c2a3f;font-weight:600}h1{font-size:24px;color:#102a4f;margin:0 0 12px;letter-spacing:-.02em}h2{font-size:14px;color:#102a4f;border-bottom:1px solid #dfe5ee;padding-bottom:5px;margin:22px 0 8px}p{margin:6px 0}table{width:100%;border-collapse:collapse;margin:12px 0}th,td{border:1px solid #dde2eb;padding:6px 7px;font-size:10px;text-align:left;vertical-align:top}th{background:#102a4f;color:#fff;font-weight:600}tr{break-inside:avoid}.seal{display:flex;justify-content:space-between;gap:12px;border:1px solid #d8e0eb;background:#f8fafc;padding:8px 10px;margin-top:20px;font-size:9px;color:#64748b}.seal strong{color:#183458;font-weight:600}footer{margin-top:14px;border-top:2px solid #102a4f;padding-top:8px;display:flex;justify-content:space-between;font-size:9px;color:#65728a}@page{margin:14mm}@media print{body{padding:0}}';
  const contact = PL.ctBrandContact(b); const logo = b.logo ? `<img src="${h((origin || '') + b.logo)}" alt="${h(b.name)}">` : '';
  return `<!doctype html><html><head><meta charset="utf-8"><title>${h(m.code)} · ${h(m.holder)} · ${h(b.name)}</title><style>${css}</style></head><body><header><div class="brand">${logo}<div><strong>${h(b.org)}</strong>${contact ? `<small>${h(contact)}</small>` : ''}</div></div><div class="tag">Performance Management<br>Controlled Document</div></header>`
    + `<div class="meta">${PL.ctDocMetaCells(m).map(([k, v]) => `<div><span>${h(k)}</span><strong>${h(v)}</strong></div>`).join('')}</div>${PL.ctDocBody(m)}`
    + `<div class="seal"><span>Governed under ${h(b.name)} Performance Management document controls</span><strong>Versioned · auditable · role-controlled</strong></div><footer><span>${PL.ctFooterCells(m).map(([k, v]) => `${h(k)}: ${h(v)}`).join(' · ')}</span><span>Controlled copy</span></footer></body></html>`;
};

/* ---- Preview document (modal) ----------------------------------------------------------------------------------------- */
PL.ctDocSkeleton = () => `<div class="doc-workbench pc-doc-skel" role="status" aria-label="Loading the contract document"><div class="doc-editor-panel"><div class="read-only-banner">&nbsp;</div><div class="doc-editor-scroll"><div class="rich-editor"><span class="pc-sk" style="width:60%;height:22px"></span><span class="pc-sk" style="width:80%"></span><span class="pc-sk" style="width:70%"></span><span class="pc-sk" style="width:90%;height:90px;margin-top:18px"></span></div></div></div><div class="doc-preview-panel"><article class="paper"><span class="pc-sk" style="width:40%;height:34px"></span><span class="pc-sk" style="width:100%;height:90px;margin-top:18px"></span><span class="pc-sk" style="width:55%;height:22px;margin-top:22px"></span><span class="pc-sk" style="width:95%"></span><span class="pc-sk" style="width:85%"></span></article></div></div>`;
/* what the banner says follows the contract's status and what this caller may do (the API's allowedActions) */
PL.ctDocBanner = (m) => {
  const st = m.statusKey || '';
  if (m.canEdit && !m.closed) return st === 'IN_REVIEW' ? 'Preview mode - choose Edit document to modify this contract. Nobody has signed yet, so it can still be changed.' : 'Preview mode - choose Edit document to modify this draft.';
  if (st === 'CLOSED') return m.canReopen ? 'Read-only: this contract is closed. Reopen it from the contract workspace to modify this document.' : 'Read-only: this contract is closed.';
  if (m.canAmend) return `Read-only: this contract is ${m.status.toLowerCase()}. To modify this document, amend the contract from the workspace; the amendment opens a new draft version.`;
  return `Read-only: this contract is ${String(m.status || 'controlled').toLowerCase()} and your role cannot modify this document.`;
};
PL.ctDocBodyPanels = (m, b) => {
  const banner = PL.ctDocBanner(m);
  /* ONE controlled page: the letterhead document is the preview; the body text is edited through Edit document, not shown a second time beside it */
  return `<div class="doc-workbench sg-doc-single" style="display:flex;flex-direction:column;height:100%;min-height:0"><div class="read-only-banner">${h(banner)}</div><div class="doc-preview-panel" style="flex:1 1 auto;min-height:0">${PL.ctDocPaper(m, b)}</div></div>`;
};
PL.ctDocFoot = (m) => `<span class="tiny pc-doc-foot-note">Retention: ${h(m.retention || '—')} · Last updated ${h(m.updated)}</span>${PL.btn('Version history', 'ct-doc-history', '', 'clock')}${PL.btn('Print / PDF', 'ct-doc-print', '', 'file')}`;
PL.ctDocModalTitle = (m) => `Performance Contract - ${m.holder || m.code} - FY${m.fy}`;

PL.ctDocCtx = null;
PL.contractPreview = async (id) => {
  if (!id) return; const tok = Symbol('doc'); PL.ctDocTok = tok;
  const shell = (title, sub, body, foot) => { modal(title, sub, body, foot, 'document-modal pc-doc'); const sec = document.querySelector('#modalLayer .modal'); if (sec) sec.dataset.pcDoc = id; return sec; };
  shell('Performance contract', 'Preparing the controlled document…', PL.ctDocSkeleton(), '<span class="tiny pc-doc-foot-note">&nbsp;</span>');
  let w; let doc = null; try { [w, doc] = await Promise.all([PL.get(`/performance/contracts/${id}/workspace`), PL.get(`/performance/contracts/${id}/document`).catch(() => null)]); } catch (e) { if (PL.ctDocTok !== tok) return; shell('Performance contract', 'The document could not be loaded', `<div class="pc-doc-error">${PL.empty ? PL.empty(PL.msg(e)) : h(PL.msg(e))}</div>`, `<button class="btn" data-action="close-overlays" type="button">Close</button>`); return; }
  const live = document.querySelector('#modalLayer .modal'); if (PL.ctDocTok !== tok || !live || live.dataset.pcDoc !== id) return;
  const m = PL.ctDocModel(w, doc); const b = PL.ctBrand(); PL.ctDocCtx = { id, m, b, w };
    // Signature images of the people who have signed this version.
    const imgs = (await PL.get(`/performance/contracts/${encodeURIComponent(id)}/signature-images`).catch(() => null)) || [];
    (m.signoff || []).forEach((s) => { const hit = s.state === 'signed' && imgs.find((x) => x.image && x.name === s.name); if (hit) s.image = hit.image; });
  const sec = shell(PL.ctDocModalTitle(m), `${m.code} · ${m.version} · ${m.status} · ${m.owner || '—'}`, PL.ctDocBodyPanels(m, b), PL.ctDocFoot(m));
  if (sec && m.canEdit && !m.closed) { // "Edit document" sits beside the close button in the head, as in the original
    const head = sec.querySelector('.modal-head'); const close = head && head.querySelector('.close-x');
    if (close) { const box = document.createElement('div'); box.className = 'actions'; box.innerHTML = PL.btn('Edit document', 'ct-doc-edit', '', 'edit', `data-id="${h(id)}"`); head.appendChild(box); box.appendChild(close); }
  }
};
PL.actions['ct-doc-edit'] = (el) => {
  const id = (el && el.dataset && el.dataset.id) || (PL.ctDocCtx && PL.ctDocCtx.id); if (!id) return;
  if (typeof PL.contractForm !== 'function') { toast('Not available', 'The contract editor is not loaded.'); return; }
  PL.ctDocTok = null; PL.contractForm('narrative', id);
};
PL.actions['ct-doc-history'] = () => {
  const c = PL.ctDocCtx; if (!c) return; const m = c.m; const empty = (t) => `<div class="muted" style="padding:6px 0">${h(t)}</div>`;
  const vers = m.versions.length ? m.versions.map((v) => `<div class="timeline-item"><span class="timeline-dot">•</span><div class="timeline-copy"><strong>${h(v.label)}${v.label === m.version ? ' current version' : ''}${v.status ? ' · ' + h(PL.label(v.status)) : ''}</strong><span>${h([v.by, v.reason].filter(Boolean).join(' · ') || 'Controlled version')}</span></div><span class="timeline-time">${h(v.at ? PL.fmtDate(v.at) : '—')}</span></div>`).join('') : `<div class="timeline-item"><span class="timeline-dot">•</span><div class="timeline-copy"><strong>${h(m.version)} current version</strong><span>${h(m.owner || '—')}</span></div><span class="timeline-time">${h(m.updated)}</span></div>`;
  const acts = m.history.length ? m.history.slice(0, 40).map((e) => `<div class="timeline-item"><span class="timeline-dot">•</span><div class="timeline-copy"><strong>${h(e.label)}</strong><span>${h([e.actor, e.note].filter(Boolean).join(' · ') || '—')}</span></div><span class="timeline-time">${h(e.at ? PL.fmtDateTime(e.at) : '—')}</span></div>`).join('') : empty('No activity has been recorded on this contract yet.');
  const sec = document.querySelector('#modalLayer .pc-doc'); if (!sec) return; const old = sec.querySelector('.pc-doc-drawer'); if (old) { old.remove(); return; }
  const aside = document.createElement('aside'); aside.className = 'pc-doc-drawer'; aside.setAttribute('aria-label', 'Version history');
  aside.innerHTML = `<div class="pc-doc-drawer-head"><div><h2>Version history</h2><p>${h(m.code)} · controlled document</p></div><button class="close-x" data-pl="ct-doc-history" type="button" aria-label="Close version history">${PL.icon('x')}</button></div><div class="pc-doc-drawer-body pc-doc-hist"><h3>Versions</h3><div class="timeline">${vers}</div><div class="divider"></div><h3>Activity</h3><div class="timeline">${acts}</div><div class="divider"></div><div class="sensitive-mask"><span>Versions are immutable after approval and remain searchable under retention policy.</span><span class="badge controlled">Controlled</span></div></div>`;
  sec.appendChild(aside);
};
PL.actions['ct-doc-print'] = () => {
  const c = PL.ctDocCtx; if (!c) return; const html = PL.ctPrintHtml(c.m, PL.ctBrand(), location.origin);
  const old = document.getElementById('pcPrintFrame'); if (old) old.remove();
  const f = document.createElement('iframe'); f.id = 'pcPrintFrame'; f.setAttribute('aria-hidden', 'true'); f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
  f.onload = () => {
    const win = f.contentWindow; const imgs = [...win.document.images]; const ready = Promise.all(imgs.map((i) => (i.complete ? 0 : new Promise((r) => { i.onload = i.onerror = r; }))));
    const t = new Promise((r) => setTimeout(r, 2500));
    Promise.race([ready, t]).then(() => { try { if (typeof window.__PC_PRINT_HOOK__ === 'function') window.__PC_PRINT_HOOK__(win); else { win.focus(); win.print(); } } catch (e) { toast('Print not available', PL.msg(e)); } setTimeout(() => f.remove(), 60000); });
  };
  f.srcdoc = html; document.body.appendChild(f);
};

/* ---- exports ---------------------------------------------------------------------------------------------------------- */
/* hands a table spec to the host (lib/accounting-v52/export.ts): branded letterhead / header rows, one file, one toast */
PL.ctEmitTable = (kind, spec) => window.dispatchEvent(new CustomEvent('matanho:performance-page-export', { detail: Object.assign({ kind: kind === 'xlsx' ? 'excel' : kind }, spec) }));

/* ---- one contract, every format. All four are built from GET /performance/contracts/:id/workspace (+ /document): the same model as the preview.
   csv / excel / pdf go through the shared branded table writer (letterhead from lib/branding.ts); docx is written here as a real Word package. */
PL.ctControlledRows = (m) => PL.ctFooterCells(m);
PL.ctGovRows = (m) => { const g = m.governance || {}; return [['Summary', PL.ctGovText(m)], ['Weight validation', g.weightValidation || (Math.abs(m.weightTotal - 100) < 0.005 ? 'Passed' : 'Failed')], ['Evidence rule', g.evidenceRule || 'Required per objective'], ['Change approval', g.changeApproval || '—'], ['Retention', g.retention || m.retention || '—']]; };
PL.ctNarrativeRows = (m) => [['Contract body', m.narrative || 'No narrative has been written for this contract yet.']].concat(m.development ? [['Development commitments', m.development]] : [], m.notes ? [['Contract notes', m.notes]] : []);
PL.ctSignState = (s) => (s.state === 'signed' ? 'Signed' : s.state === 'pending' ? 'Pending' : 'Not requested');
PL.ctContractFile = (m) => `${PL.ctSlug(`${m.code} ${m.holder}`) || 'performance-contract'}-contract`;
PL.ctObjCols = ['No.', 'Objective / KPI', 'Linked company goal', 'Perspective', 'Weight (%)', 'Measure', 'Target', 'Evidence', 'Progress (%)'];
/* progress is a figure of an approved contract: a draft or a contract still in review has none to report */
PL.ctShowsProgress = (m) => m.statusKey === 'APPROVED' || m.statusKey === 'CLOSED';
PL.ctObjRows = (m) => m.objectives.map((o, i) => [i + 1, o.title, o.goal || 'Unlinked', o.perspective, o.weight == null || o.weight === '' ? '' : Math.round(Number(o.weight) * 100) / 100, o.measure, o.target, o.evidence, !PL.ctShowsProgress(m) || o.progress == null || o.progress === '' ? '' : Math.round(Number(o.progress) * 10) / 10]);
PL.ctContractSpec = (m, b, kind) => {
  const meta = [['Contract ID', m.code], ['Employee / holder', m.holder], ['Role', m.role], ['Department', m.department], ['Manager', m.manager], ['Contract type', m.typeLabel], ['Review period', m.period], ['Review cadence', m.cadence], ['Version', PL.ctVersionCell(m.version)], ['Status', m.status], ['Weight total', PL.ctWt(m.weightTotal)], ['Owner', m.owner], ['Audience', m.audience], ['Retention', m.retention], ['Issued by', b.org]].filter((x) => x[1] !== '' && x[1] != null);
  const sign = m.signoff.length ? { title: 'Sign-off', columns: ['Party', 'Name', 'Status', 'Signed on'], rows: m.signoff.map((s) => [s.label, s.name, PL.ctSignState(s), s.signedAt ? PL.fmtDate(s.signedAt) : '']) } : { title: 'Sign-off', columns: ['Party', 'Name', 'Status', 'Signed on'], rows: [['No signature has been requested yet.', '', '', '']] };
  const narrative = { title: 'Contract narrative', columns: ['Section', 'Text'], rows: PL.ctNarrativeRows(m) };
  const gov = { title: 'Governance', columns: ['Control', 'Detail'], rows: PL.ctGovRows(m) };
  const ctrl = { title: 'Controlled document', columns: PL.ctControlledRows(m).map((x) => x[0]), rows: [PL.ctControlledRows(m).map((x) => (x[0] === 'Version' ? PL.ctVersionCell(x[1]) : x[1]))] };
  const hist = m.history.length ? [{ title: 'Contract history', columns: ['When', 'Event', 'By', 'Note'], rows: m.history.slice(0, 60).map((e) => [e.at ? PL.fmtDateTime(e.at) : '', e.label, e.actor, e.note]) }] : [];
  const head = { title: `Performance Contract - ${m.holder || m.code} - FY${m.fy}`, subtitle: `${m.code} · ${PL.ctVersionCell(m.version)} · ${m.status}${m.owner ? ' · ' + m.owner : ''}`, filename: PL.ctContractFile(m), meta,
    note: `Controlled contract ${m.code} (${PL.ctVersionCell(m.version)}), ${m.status}. ${m.objectives.length} objective${m.objectives.length === 1 ? '' : 's'}, weights total ${PL.ctWt(m.weightTotal)}. Issued by ${b.org}.` };
  const objectives = { title: 'Performance objectives & KPI alignment', columns: PL.ctObjCols, rows: PL.ctObjRows(m) };
  if (kind === 'pdf') return Object.assign(head, { columns: ['Section', 'Text'], rows: PL.ctNarrativeRows(m), extra: [objectives, gov, sign, ctrl].concat(hist) });
  return Object.assign(head, { columns: PL.ctObjCols, rows: PL.ctObjRows(m), extra: [narrative, gov, sign, ctrl].concat(hist) });
};

/* ---- Word: a real .docx (stored zip of WordprocessingML) with the brand letterhead in the page header and the controlled-document footer */
PL.ctXml = (s) => String(s == null ? '' : s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
PL.ctCrc = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return (u8) => { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = t[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }; })();
/** files: [{ name, data: Uint8Array }] -> Uint8Array of a zip with every entry stored (Word reads it as any other package). */
PL.ctZip = (files) => {
  const parts = []; const central = []; let off = 0; const now = new Date(); const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1); const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const enc = new TextEncoder();
  files.forEach((f) => {
    const name = enc.encode(f.name); const crc = PL.ctCrc(f.data); const n = f.data.length;
    const lh = new DataView(new ArrayBuffer(30)); lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true); lh.setUint16(10, time, true); lh.setUint16(12, date, true); lh.setUint32(14, crc, true); lh.setUint32(18, n, true); lh.setUint32(22, n, true); lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
    const ch = new DataView(new ArrayBuffer(46)); ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true); ch.setUint16(12, time, true); ch.setUint16(14, date, true); ch.setUint32(16, crc, true); ch.setUint32(20, n, true); ch.setUint32(24, n, true); ch.setUint16(28, name.length, true); ch.setUint32(42, off, true);
    parts.push(new Uint8Array(lh.buffer), name, f.data); central.push(new Uint8Array(ch.buffer), name); off += 30 + name.length + n;
  });
  const cdSize = central.reduce((a, x) => a + x.length, 0); const end = new DataView(new ArrayBuffer(22)); end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, cdSize, true); end.setUint32(16, off, true);
  const all = parts.concat(central, [new Uint8Array(end.buffer)]); const out = new Uint8Array(all.reduce((a, x) => a + x.length, 0)); let p = 0; all.forEach((x) => { out.set(x, p); p += x.length; }); return out;
};
PL.ctPngSize = (u8) => (u8 && u8.length > 24 && u8[0] === 0x89 && u8[1] === 0x50 && u8[2] === 0x4e && u8[3] === 0x47 ? { w: ((u8[16] << 24) | (u8[17] << 16) | (u8[18] << 8) | u8[19]) >>> 0, h: ((u8[20] << 24) | (u8[21] << 16) | (u8[22] << 8) | u8[23]) >>> 0 } : null);
PL.ctLoadLogo = async (b, origin) => {
  const src = b.letterhead || b.logo; if (!src) return null;
  try { const r = await fetch((origin || '') + src, { cache: 'force-cache' }); if (!r.ok) return null; const bytes = new Uint8Array(await r.arrayBuffer()); const d = PL.ctPngSize(bytes); return d ? { bytes, w: d.w, h: d.h, banner: !!b.letterhead } : null; } catch (_) { return null; }
};
PL.ctDocx = (m, b, logo) => {
  const x = PL.ctXml; const W = 10206; const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
  const run = (t, o = {}) => `<w:r><w:rPr>${o.b ? '<w:b/>' : ''}${o.i ? '<w:i/>' : ''}${o.color ? `<w:color w:val="${o.color}"/>` : ''}${o.sz ? `<w:sz w:val="${o.sz}"/><w:szCs w:val="${o.sz}"/>` : ''}</w:rPr><w:t xml:space="preserve">${x(t)}</w:t></w:r>`;
  const para = (runs, o = {}) => `<w:p><w:pPr>${o.style ? `<w:pStyle w:val="${o.style}"/>` : ''}${o.keep ? '<w:keepNext/>' : ''}${o.border ? `<w:pBdr><w:${o.border} w:val="single" w:sz="8" w:space="4" w:color="102A4F"/></w:pBdr>` : ''}${o.after != null ? `<w:spacing w:before="${o.before || 0}" w:after="${o.after}"/>` : ''}${o.jc ? `<w:jc w:val="${o.jc}"/>` : ''}</w:pPr>${runs}</w:p>`;
  const text = (t, o) => String(t == null ? '' : t).split(/\r?\n/).map((l) => para(run(l, o), { after: 80 })).join('');
  const h2 = (t) => para(run(t, { b: true, color: '102A4F', sz: 24 }), { keep: true, border: 'bottom', before: 240, after: 100 });
  const cell = (t, w, o = {}) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${o.fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${o.fill}"/>` : ''}</w:tcPr>${String(t == null ? '' : t).split(/\r?\n/).map((l) => para(run(l, { b: o.b, color: o.color, sz: o.sz || 16 }), { after: 0 })).join('')}</w:tc>`;
  const table = (widths, head, rows) => {
    const tot = widths.reduce((a, c) => a + c, 0); const bd = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((s) => `<w:${s} w:val="single" w:sz="4" w:space="0" w:color="D7DEE8"/>`).join('');
    const tr = (cells, header) => `<w:tr><w:trPr><w:cantSplit/>${header ? '<w:tblHeader/>' : ''}</w:trPr>${cells}</w:tr>`;
    return `<w:tbl><w:tblPr><w:tblW w:w="${tot}" w:type="dxa"/><w:tblBorders>${bd}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="50" w:type="dxa"/><w:left w:w="80" w:type="dxa"/><w:bottom w:w="50" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>${head ? tr(head.map((c, i) => cell(c, widths[i], { fill: '102A4F', color: 'FFFFFF', b: true })).join(''), true) : ''}${rows.map((r) => tr(r.map((c, i) => cell(c, widths[i], {})).join(''))).join('')}</w:tbl>${para('', { after: 60 })}`;
  };
  const kv = (pairs) => { const q = [1500, 3603, 1500, 3603]; const rows = []; for (let i = 0; i < pairs.length; i += 2) { const a = pairs[i]; const c = pairs[i + 1] || ['', '']; rows.push(`<w:tr><w:trPr><w:cantSplit/></w:trPr>${cell(a[0], q[0], { fill: 'F1F4F9', b: true, color: '40506A' })}${cell(a[1], q[1])}${cell(c[0], q[2], { fill: 'F1F4F9', b: true, color: '40506A' })}${cell(c[1], q[3])}</w:tr>`); } const bd = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((s) => `<w:${s} w:val="single" w:sz="4" w:space="0" w:color="D7DEE8"/>`).join(''); return `<w:tbl><w:tblPr><w:tblW w:w="${W}" w:type="dxa"/><w:tblBorders>${bd}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="50" w:type="dxa"/><w:left w:w="80" w:type="dxa"/><w:bottom w:w="50" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${q.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>${rows.join('')}</w:tbl>${para('', { after: 60 })}`; };
  const who = m.type === 'EMPLOYEE' || !m.type ? [['Employee', m.employee], ['Role', m.role], ['Department', m.department]] : [['Contract type', m.typeLabel], [m.type === 'DEPARTMENT' ? 'Department' : 'Holder', m.holder]].concat(m.type === 'DEPARTMENT' ? [] : [['Department', m.department]]);
  const idPairs = [['Contract ID', m.code], ['Review period', m.period]].concat(who, [['Manager', m.manager || '—'], ['Review cadence', m.cadence || '—'], ['Weight total', PL.ctWt(m.weightTotal)], ['Issued by', b.org]]).map(([k, v]) => [k, v == null || v === '' ? '—' : v]);
  const objW = [520, 1950, 1700, 1050, 700, 1400, 1300, 1586];
  const objRows = m.objectives.map((o, i) => [String(i + 1), o.title, o.goal || 'Unlinked', o.perspective || '—', PL.ctWt(o.weight), o.measure || '—', o.target || '—', o.evidence || '—']);
  const objTbl = m.objectives.length ? table(objW, ['No.', 'Objective / KPI', 'Linked company goal', 'Perspective', 'Weight', 'Measure', 'Target', 'Evidence'], objRows) : para(run('No objective has been recorded on this contract yet.'), { after: 80 });
  const body = para(run('Performance Contract', { b: true, color: '102A4F', sz: 44 }), { after: 40 }) + para(run(m.holder || m.code, { color: '40506A', sz: 26 }), { after: 160 }) + kv(idPairs)
    + h2('Contract narrative') + text(m.narrative || 'No narrative has been written for this contract yet.', { sz: 19 }) + (m.development ? h2('Development commitments') + text(m.development, { sz: 19 }) : '')
    + h2('Performance objectives & KPI alignment') + objTbl + (m.notes ? h2('Contract notes') + text(m.notes, { sz: 19 }) : '')
    + h2('Governance') + text(PL.ctGovText(m), { sz: 19 })
    + h2('Sign-off') + (m.signoff.length ? table([3200, 3000, 1800, 2206], ['Party', 'Name', 'Status', 'Signed on'], m.signoff.map((s) => [s.label, s.name || '—', PL.ctSignState(s), s.signedAt ? PL.fmtDate(s.signedAt) : '—'])) : text('No signature has been requested yet.', { sz: 19 }))
    + h2('Controlled document') + kv(PL.ctControlledRows(m).map(([k, v]) => [k, v || '—']))
    + para(run(`Governed under ${b.name} Performance Management document controls. Versioned, auditable, role-controlled.`, { i: true, color: '64748B', sz: 16 }), { after: 0 })
    + `<w:sectPr><w:headerReference w:type="default" r:id="rId2"/><w:footerReference w:type="default" r:id="rId3"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1900" w:right="850" w:bottom="1200" w:left="850" w:header="400" w:footer="400" w:gutter="0"/></w:sectPr>`;
  const contact = PL.ctBrandContact(b);
  let headBody; let drawing = '';
  if (logo) {
    const maxW = logo.banner ? W : 2400; const wTw = Math.min(maxW, logo.banner ? W : Math.round(logo.w * 15)); const cx = Math.round(wTw * 635); const cy = Math.round(cx * logo.h / logo.w);
    drawing = `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="1" name="Letterhead" descr="${x(b.org)}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="0" name="letterhead"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
  }
  headBody = (drawing ? para(drawing, { after: 40 }) : '') + (logo && logo.banner ? '' : para(run(b.org, { b: true, color: '102A4F', sz: 26 }), { after: 0 }) + (contact ? para(run(contact, { color: '64748B', sz: 16 }), { after: 40 }) : ''));
  const header = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:hdr ${NS}>${headBody || para('', {})}</w:hdr>`;
  const foot = (t, o) => run(t, Object.assign({ color: '657287', sz: 14 }, o));
  const fld = (instr) => `<w:fldSimple w:instr=" ${instr} "><w:r><w:rPr><w:color w:val="657287"/><w:sz w:val="14"/></w:rPr><w:t>1</w:t></w:r></w:fldSimple>`;
  const footer = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr ${NS}>${para(foot(PL.ctFooterCells(m).map(([k, v]) => `${k}: ${v}`).join(' · ')), { border: 'top', after: 0 })}${para(foot(`${b.org} · Performance Management · Controlled copy · Page `) + fld('PAGE') + foot(' of ') + fld('NUMPAGES'), { after: 0 })}</w:ftr>`;
  const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${NS}><w:body>${body}</w:body></w:document>`;
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:sz w:val="19"/><w:szCs w:val="19"/><w:lang w:val="en-GB"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="80" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style></w:styles>`;
  const ct = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`;
  const R = (id, type, target) => `<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/${type}" Target="${target}"/>`;
  const rels = (inner) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${inner}</Relationships>`;
  const core = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${x(`Performance Contract - ${m.holder || m.code} - FY${m.fy}`)}</dc:title><dc:subject>${x(m.code)}</dc:subject><dc:creator>${x(b.org)}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString().replace(/\.\d+Z$/, 'Z')}</dcterms:created></cp:coreProperties>`;
  const enc = new TextEncoder(); const f = (name, s) => ({ name, data: typeof s === 'string' ? enc.encode(s) : s });
  const files = [f('[Content_Types].xml', ct), f('_rels/.rels', rels(R('rId1', 'officeDocument/2006/relationships/officeDocument', 'word/document.xml') + R('rId2', 'package/2006/relationships/metadata/core-properties', 'docProps/core.xml'))), f('docProps/core.xml', core), f('word/document.xml', doc), f('word/styles.xml', styles), f('word/header1.xml', header), f('word/footer1.xml', footer),
    f('word/_rels/document.xml.rels', rels(R('rId1', 'officeDocument/2006/relationships/styles', 'styles.xml') + R('rId2', 'officeDocument/2006/relationships/header', 'header1.xml') + R('rId3', 'officeDocument/2006/relationships/footer', 'footer1.xml')))];
  if (logo) { files.push(f('word/_rels/header1.xml.rels', rels(R('rId1', 'officeDocument/2006/relationships/image', 'media/letterhead.png')))); files.push({ name: 'word/media/letterhead.png', data: logo.bytes }); }
  return PL.ctZip(files);
};
PL.ctRunDate = () => { const d = new Date(); const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
PL.ctDownloadBlob = (blob, name) => { const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000); };

PL.contractExport = async (id, kind, el) => {
  kind = String(kind || '').toLowerCase(); if (kind === 'word') kind = 'docx'; if (kind === 'xlsx') kind = 'excel';
  if (!id || !['docx', 'pdf', 'csv', 'excel'].includes(kind)) return;
  if (PL.ctBusy) return; PL.ctBusy = true; if (el) { el.disabled = true; el.classList.add('pl-busy'); }
  try {
    const [w, doc] = await Promise.all([PL.get(`/performance/contracts/${encodeURIComponent(id)}/workspace`), PL.get(`/performance/contracts/${encodeURIComponent(id)}/document`).catch(() => null)]);
    const m = PL.ctDocModel(w, doc); const b = PL.ctBrand();
    if (kind === 'docx') {
      const logo = await PL.ctLoadLogo(b, location.origin); const bytes = PL.ctDocx(m, b, logo);
      const name = `${PL.ctContractFile(m)}-${PL.ctRunDate()}.docx`;
      PL.ctDownloadBlob(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }), name);
      toast('Contract exported', `Saved ${name}.`);
    } else PL.ctEmitTable(kind, PL.ctContractSpec(m, b, kind));
  } catch (e) { toast('Contract not exported', PL.msg(e)); } finally { PL.ctBusy = false; if (el) { el.disabled = false; el.classList.remove('pl-busy'); } }
};
PL.actions['ct-doc-docx'] = (el) => PL.contractExport(el.dataset.id, 'docx', el);
PL.actions['ct-doc-pdf'] = (el) => PL.contractExport(el.dataset.id, 'pdf', el);
PL.actions['ct-doc-csv'] = (el) => PL.contractExport(el.dataset.id, 'csv', el);
PL.actions['ct-doc-xlsx'] = (el) => PL.contractExport(el.dataset.id, 'excel', el);

/* the registry as filtered. The filters are the registry's own state (PL.ctQuery, which is also what the address bar carries: fy, q, status, type, department, kpi, sort, dir). */
PL.ctRegQuery = () => {
  if (typeof PL.ctRegFilters === 'function') { const f = PL.ctRegFilters(); if (f) return f; }
  let qs = ''; try { qs = typeof PL.ctQuery === 'function' ? PL.ctQuery(true) : location.search.replace(/^\?/, ''); } catch (_) { qs = location.search.replace(/^\?/, ''); }
  const o = {}; new URLSearchParams(qs).forEach((v, k) => { if (v && k !== 'page' && k !== 'pageSize' && k !== 'format') o[k] = v; }); return o;
};
PL.CT_REG_STATUS = { draft: 'Draft', in_review: 'In Review', approved: 'Approved', closed: 'Closed', missing: 'No contract' };
PL.CT_REG_KPI = { approved: 'Approved', in_review: 'In review', drafts: 'Drafts', overdue: 'Overdue', evidence_gap: 'Evidence below 100%', no_contract: 'Employees without a contract' };
PL.CT_REG_COLS = ['Contract ID', 'Employee', 'Role', 'Department', 'Manager', 'Type', 'Review period', 'Weight total (%)', 'Evidence (%)', 'Status', 'Version', 'Signatures'];
/* the export writer reads a column of "v1.0" as money text and turns it into the number 1: a version is written "Version 1.0" */
PL.ctVersionCell = (v) => String(v || '').replace(/^v(\d+\.\d+)$/i, 'Version $1');
PL.ctRegRow = (r) => {
  const missing = r.rowKind === 'missing'; const e = r.employee && typeof r.employee === 'object' ? r.employee : {}; const sig = r.signatures;
  const num = (v, d) => (v == null || v === '' || !Number.isFinite(Number(v)) ? '' : Math.round(Number(v) * d) / d);
  const status = missing ? 'No contract' : (r.statusLabel || PL.CT_REG_STATUS[String(r.status || '').toLowerCase()] || PL.label(r.status)) + (r.phase ? ' (' + PL.label(r.phase) + ')' : '') + (r.overdue ? ' · Overdue' : '');
  return [missing ? '' : r.code || '', e.name || r.subjectName || r.departmentName || '', e.role || '', r.department || e.department || '', ctName(r.manager), missing ? '' : r.typeLabel || PL.ctTypeLabel(r.type),
    missing ? '' : r.periodLabel || PL.ctPeriodText(r.periodStart, r.periodEnd), missing ? '' : num(r.weightTotal, 100), missing ? '' : num(r.evidencePct, 10), status, missing ? '' : PL.ctVersionCell(r.version),
    sig && sig.total ? `${sig.signed}/${sig.total} signed` : ''];
};
PL.ctRegisterSpec = (res, query, total) => {
  res = res || {}; query = query || {}; const rows = (res.rows || []).map(PL.ctRegRow); const fy = res.fy || query.fy || ''; const k = res.kpis || {};
  const meta = [['Fiscal year', fy ? 'FY' + fy : 'All'], ['Records exported', String(rows.length) + (total != null && total !== rows.length ? ` of ${total}` : '')]];
  const low = (x) => String(x || '').toLowerCase();
  const filt = [['Search', query.q], ['Status', query.status && (PL.CT_REG_STATUS[low(query.status)] || query.status)], ['Type', query.type && PL.ctTypeLabel(query.type)], ['Department', query.department], ['KPI card', query.kpi && (PL.CT_REG_KPI[low(query.kpi)] || query.kpi)], ['Sorted by', query.sort ? PL.label(query.sort) + (query.dir ? ' (' + (low(query.dir) === 'asc' ? 'ascending' : 'descending') + ')' : '') : '']].filter((x) => x[1]);
  meta.push(...(filt.length ? filt : [['Filters', 'None']]));
  const cc = k.contractCoverage;
  if (cc) meta.push(['Contract coverage', `${cc.pct}% (${cc.covered} of ${cc.eligible} employees)`]);
  if (k.approved != null) meta.push(['Approved contracts', String(k.approved)]); if (k.inReview != null) meta.push(['In review', String(k.inReview)]); if (k.drafts != null) meta.push(['Drafts', String(k.drafts)]);
  if (k.evidenceCoverage != null) meta.push(['Evidence coverage', `${k.evidenceCoverage}%${k.evidenceNeedingCount != null ? ` (${k.evidenceNeedingCount} contract${k.evidenceNeedingCount === 1 ? '' : 's'} need evidence)` : ''}`]);
  if (k.overdue != null) meta.push(['Overdue', String(k.overdue)]);
  return { title: 'Performance Contracts', subtitle: `${fy ? 'FY' + fy + ' · ' : ''}${rows.length} contract${rows.length === 1 ? '' : 's'}${filt.length ? ' · filtered' : ''}`, filename: 'performance-contracts', columns: PL.CT_REG_COLS, rows, meta,
    note: `The performance contract register${fy ? ' for FY' + fy : ''}, exactly as filtered on screen (${filt.length ? filt.map((x) => x[0].toLowerCase() + ': ' + x[1]).join('; ') : 'no filter applied'}), all pages.` };
};
PL.ctRegFetchAll = async (query) => {
  const base = new URLSearchParams(); Object.entries(query).forEach(([k, v]) => { if (v != null && v !== '') base.set(k, v); }); base.set('format', 'json'); base.delete('page'); base.set('pageSize', '100');
  let first = null; const rows = []; let total = 0;
  for (let page = 1; page <= 200; page++) {
    base.set('page', String(page)); const r = await PL.get(`/performance/contracts/registry?${base.toString()}`); if (!first) first = r; const part = (r && r.rows) || []; total = Number(r && r.total) || 0; rows.push(...part);
    if (!part.length || rows.length >= total) break;
  }
  return Object.assign({}, first, { rows, total });
};
PL.contractsExportRegister = async (kind, query) => {
  kind = String(kind || 'csv').toLowerCase(); if (kind === 'xlsx') kind = 'excel'; if (!['pdf', 'excel', 'csv'].includes(kind)) return;
  if (PL.ctBusy) return; PL.ctBusy = true;
  try {
    const q = query || PL.ctRegQuery(); const res = await PL.ctRegFetchAll(q);
    if (!res.rows.length) { toast('Nothing to export', 'No contract matches the filters on screen.'); return; }
    PL.ctEmitTable(kind, PL.ctRegisterSpec(res, q, res.total));
  } catch (e) { toast('Register not exported', PL.msg(e)); } finally { PL.ctBusy = false; }
};

/* The page's PDF / Excel / CSV group would export only what the DOM shows (page 1). On the Contracts routes it exports the full, filtered register,
   or, inside one contract's workspace, that contract. A window capture listener runs before the runtime's own document-level handler. */
window.__PC_EXPORT_ROUTE__ = (kind) => {
  const m = /^\/performance\/contracts(?:\/([^/?#]+))?\/?$/.exec(location.pathname); if (!m) return false;
  if (m[1]) PL.contractExport(decodeURIComponent(m[1]), kind); else PL.contractsExportRegister(kind);
  return true;
};
if (!window.__PC_EXPORT_HOOK__) {
  window.__PC_EXPORT_HOOK__ = true;
  window.addEventListener('click', (ev) => {
    const btn = ev.target && ev.target.closest ? ev.target.closest('[data-performance-export]') : null; if (!btn) return;
    if (window.__PC_EXPORT_ROUTE__ && window.__PC_EXPORT_ROUTE__(btn.dataset.performanceExport)) { ev.preventDefault(); ev.stopImmediatePropagation(); }
  }, true);
}
