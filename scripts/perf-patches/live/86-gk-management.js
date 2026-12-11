/* Goals & KPIs > KPI Management tab (U5). The original's registry layout: toolbar (search, All categories, All owners, All status, New KPI),
 * registry table (Code, KPI Name, Category, Owner, Data Source, Calculation, Frequency, Status, •••) and six side cards, every figure from
 * GET /performance/kpi-registry/management. Filters, sort, page, the open KPI and the open monthly series are in the address bar.
 * Rules: PL.gkManagement() is a pure function of caches (the shell morphs the DOM); writes go through the existing kpi-registry endpoints,
 * which enforce ownership and separation of duties; reasons are required for Reject and Retire; the old extra filters (update method,
 * frequency, exceptions, sort select) are folded into "All status" (exceptions) or dropped. */
(() => {
  const G = (PL.gkm = PL.gkm || {});
  G.SIZE = 25;
  G.KEYS = ['q', 'cat', 'owner', 'st', 'source', 'page', 'sort', 'dir'];
  G.det = G.det || {};

  /* ---------------------------------------------------------------------------------------------- state from the address bar */
  G.f = () => { const o = {}; G.KEYS.forEach((k) => { o[k] = PL.gkUrl.param(k, ''); }); return o; };
  G.active = (f) => !!(f.q || f.cat || f.owner || f.st || f.source);
  G.query = (f, extra) => {
    const p = new URLSearchParams();
    if (f.q) p.set('q', f.q); if (f.cat) p.set('category', f.cat); if (f.owner) p.set('owner', f.owner); if (f.st) p.set('status', f.st); if (f.source) p.set('source', f.source);
    if (f.sort) { p.set('sort', f.sort); p.set('dir', f.dir === 'desc' ? 'desc' : 'asc'); }
    p.set('page', String(Math.max(1, Number(f.page) || 1))); p.set('pageSize', String((extra && extra.pageSize) || G.SIZE));
    if (extra && extra.page) p.set('page', String(extra.page));
    return p.toString();
  };
  G.entry = () => {
    const qs = G.query(G.f()); const e = PL.gkFetch('kpm:' + qs, '/performance/kpi-registry/management?' + qs);
    if (e.state === 'ok' && e.data) G.last = e.data;
    return e;
  };
  G.after = () => { PL.gkDrop('kpm:'); PL.gkRepaint(); };
  /* The row shows its new status the moment the action succeeds; the refetch that follows only confirms it. */
  G.NEXT_STATUS = { retire: 'retired', reinstate: 'approved', approve: 'approved', submit: 'pending_approval', withdraw: 'draft', reject: 'rejected' };
  G.optimistic = (id, path) => {
    const ns = G.NEXT_STATUS[path]; if (!ns) return;
    const patch = (d) => { const r = d && Array.isArray(d.rows) ? d.rows.find((x) => x.id === id) : null; if (r) { r.status = ns; r.statusLabel = PL.KP_STATUS[ns] || PL.label(ns); } };
    patch(G.last); Object.keys(PL.gk.cache).forEach((k) => { if (k.startsWith('kpm:') && PL.gk.cache[k].data) patch(PL.gk.cache[k].data); });
  };
  G.row = (id) => { const d = G.last; return ((d && d.rows) || []).find((r) => r.id === id) || G.det[id] || null; };
  const ago = (iso) => { const t = new Date(iso).getTime(); if (!t) return ''; const s = Math.max(0, (Date.now() - t) / 1000); return s < 60 ? 'just now' : s < 3600 ? `${Math.floor(s / 60)}m ago` : s < 86400 ? `${Math.floor(s / 3600)}h ago` : s < 86400 * 30 ? `${Math.floor(s / 86400)}d ago` : PL.gkDate(iso); };
  const STATUS_TONE = { approved: 'approved', pending_approval: 'pending', draft: 'draft', rejected: 'off-track', retired: '' };
  const statusBadge = (st, label) => PL.gkBadge(label || PL.KP_STATUS[st] || PL.label(st), STATUS_TONE[st] == null ? '' : STATUS_TONE[st]);
  const EVENT = { created: 'created', updated: 'updated', approved: 'approved', returned: 'returned', retired: 'retired', reinstated: 'reinstated', submitted: 'submitted for approval', withdrawn: 'withdrawn to draft', actual_recorded: 'actual recorded', period_closed: 'month closed', commentary: 'commented on' };
  const EVENT_TONE = { approved: 'green', reinstated: 'green', created: 'green', actual_recorded: 'green', updated: 'green', returned: 'amber', retired: 'amber' };
  const short = (n) => (String(n || '').split(/\s*[&/]\s*|\s+/)[0] || String(n || '')).replace(/[,;:]+$/, '');

  /* ---------------------------------------------------------------------------------------------- the tab body */
  const sideItem = (title, sub, end, tone, attrs) => `<div class="side-item${attrs ? ' gkm-click' : ''}"${attrs || ''}><i class="mini-dot ${h(tone || '')}"></i><div><strong>${h(title)}</strong><span>${h(sub || '')}</span></div><div>${end == null ? '' : end}</div></div>`;
  const skelCard = (title, rows) => `<section class="card"><div class="card-head"><h3>${h(title)}</h3></div><div class="card-body side-list">${Array.from({ length: rows }, () => `<div class="side-item"><i class="mini-dot"></i><div><strong>${PL.gkSkel(70, 11)}</strong><span>${PL.gkSkel(40, 9)}</span></div><div></div></div>`).join('')}</div></section>`;
  const filterAttr = (k, v) => ` role="button" tabindex="0" data-pl="gkm-filter" data-k="${h(k)}" data-v="${h(v)}"`;

  G.tools = (d, f) => {
    const flt = (d && d.filters) || {}; const ex = (d && d.cards && d.cards.workflowRules && d.cards.workflowRules.exceptions) || {};
    const opt = (v, t, cur) => `<option value="${h(v)}"${String(cur) === String(v) ? ' selected' : ''}>${h(t)}</option>`;
    const cats = (flt.categories || []).map((c) => opt(c.id == null ? '__none__' : c.id, c.name, f.cat)).join('');
    const owners = (flt.owners || []).map((o) => opt(o.id, o.name, f.owner)).join('');
    const sts = (flt.statuses || []).map((s) => opt(s.value, s.label, f.st)).join('');
    const exc = [['awaiting_approval', 'Awaiting approval', ex.awaitingApproval], ['missing_owner', 'Missing owner', ex.missingOwner], ['missing_target', 'Missing target', ex.missingTarget]].filter((x) => d).map((x) => opt(x[0], `${x[1]}${x[2] != null ? ` (${x[2]})` : ''}`, f.st)).join('');
    // a value the lists do not carry (a shared link) still shows as the current choice
    const keep = (cur, list, label) => (cur && !list.includes(`value="${cur}"`) ? opt(cur, label(cur), cur) : '');
    const src = f.source ? `<button type="button" class="gkm-chip" data-pl="gkm-filter" data-k="source" data-v="${h(f.source)}" title="Remove this filter">Source: ${h(((flt.sources || []).find((s) => String(s.value) === f.source) || {}).label || (f.source === '__none__' ? 'No source' : f.source))} <span aria-hidden="true">×</span></button>` : '';
    return `<div class="table-tools gkm-tools"><input type="search" data-gkm="q" placeholder="Search KPIs by name, code or owner" value="${h(f.q)}" aria-label="Search KPIs by name, code or owner" autocomplete="off">
      <select data-gkm="cat" aria-label="Category"><option value="">All categories</option>${cats}${keep(f.cat, cats, (c) => c)}</select>
      <select data-gkm="owner" aria-label="Owner"><option value="">All owners</option>${owners}${keep(f.owner, owners, () => 'Selected owner')}</select>
      <select data-gkm="st" aria-label="Status"><option value="">All status</option>${sts}${d ? `<optgroup label="Needs attention">${exc}</optgroup>` : ''}${keep(f.st, sts + exc, (c) => PL.label(c))}</select>${src}
      ${G.active(f) ? '<button type="button" class="gkm-clear" data-pl="gkm-clear">Clear filters</button>' : ''}
      <div class="gkm-new">${PL.btn('New KPI', 'kp-new', 'primary', 'plus')}</div></div>`;
  };

  const COLS = [['Code', 'code'], ['KPI Name', 'name'], ['Category', 'category'], ['Owner', 'owner'], ['Data Source', ''], ['Calculation', ''], ['Frequency', ''], ['Status', 'status'], ['', '']];
  G.head = (f) => `<colgroup><col style="width:14%"><col style="width:14%"><col style="width:10%"><col style="width:14%"><col style="width:10%"><col style="width:10%"><col style="width:8%"><col style="width:14%"><col style="width:5%"></colgroup><thead><tr>${COLS.map(([l, k]) => (k ? `<th data-pl="gkm-sort" data-sort="${k}" aria-sort="${f.sort === k ? (f.dir === 'desc' ? 'descending' : 'ascending') : 'none'}" class="gkm-sortable">${h(l)}${f.sort === k ? `<span class="gkm-arrow" aria-hidden="true">${f.dir === 'desc' ? '▼' : '▲'}</span>` : ''}</th>` : `<th>${h(l)}</th>`)).join('')}</tr></thead>`;
  G.ownerCell = (o) => (o && o.name ? `<div class="person gk-person gkm-owner">${PL.gkAvatar(o)}<div><strong title="${h(o.jobTitle || '')}">${h(o.name)}</strong></div></div>` : '<span class="badge at-risk">Unassigned</span>');
  G.rowHtml = (r) => `<tr class="gkm-row" tabindex="0" data-pl="kp-open" data-id="${h(r.id)}"><td><strong title="${h(r.code || '')}">${h(r.code || '—')}</strong></td><td class="gkm-name"><span title="${h(r.name)}">${h(r.name)}</span></td><td>${h((r.category && r.category.name) || '—')}</td><td>${G.ownerCell(r.owner)}</td><td>${h(r.dataSource || '—')}</td><td>${r.calculation ? `<span class="goal-chip">${h(r.calculation)}</span>` : '—'}</td><td>${h(r.frequency === 'semiannual' ? 'Semi-annual' : r.frequency ? PL.label(r.frequency) : '—')}</td><td>${statusBadge(r.status, r.statusLabel)}</td><td class="gkm-dotcell"><button type="button" class="gkm-dots" data-pl="kp-menu" data-id="${h(r.id)}" aria-haspopup="menu" aria-label="Actions for ${h(r.code || r.name)}">•••</button></td></tr>`;
  G.skelRows = () => Array.from({ length: 8 }, () => `<tr class="gkm-skel-row"><td>${PL.gkSkel(70, 10)}</td><td>${PL.gkSkel(85, 10)}</td><td>${PL.gkSkel(60, 10)}</td><td>${PL.gkSkel(75, 10)}</td><td>${PL.gkSkel(60, 10)}</td><td>${PL.gkSkel(60, 10)}</td><td>${PL.gkSkel(60, 10)}</td><td>${PL.gkSkel(70, 16)}</td><td></td></tr>`).join('');
  G.table = (e, d, f) => {
    let body; let state = '';
    if (!d && e.state === 'error') body = `<tr><td colspan="9" class="pl-empty-cell"><strong>The KPI registry could not be loaded</strong><br>${h(e.error || '')}<br><button type="button" class="btn small gkm-retry" data-pl="gkm-retry">Try again</button></td></tr>`;
    else if (!d) body = G.skelRows();
    else if (!d.rows.length) body = `<tr><td colspan="9" class="pl-empty-cell">${G.active(f) ? 'No KPIs match these filters. <button type="button" class="gkm-linkbtn" data-pl="gkm-clear">Clear filters</button>' : 'No KPIs yet. Use “New KPI” to define the first one.'}</td></tr>`;
    else body = d.rows.map(G.rowHtml).join('');
    if (d && e.state === 'loading') state = ' gkm-busy';
    const total = d ? d.total : 0; const page = d ? d.page : 1; const size = d ? d.pageSize : G.SIZE; const pages = Math.max(1, Math.ceil(total / size));
    const from = total ? (page - 1) * size + 1 : 0; const to = Math.min(total, page * size);
    const failed = !d && e.state === 'error';
    const pager = failed ? '' : `<div class="table-tools gkm-pager"><span class="muted">${d ? (total ? `Showing ${from}–${to} of ${total} KPI${total === 1 ? '' : 's'}` : '0 KPIs') : '&nbsp;'}</span><div class="actions"><button type="button" class="btn small" data-pl="gkm-page" data-to="prev"${page <= 1 ? ' disabled' : ''}>Previous</button><span class="muted">Page ${page} of ${pages}</span><button type="button" class="btn small" data-pl="gkm-page" data-to="next"${page >= pages ? ' disabled' : ''}>Next</button></div></div>`;
    return `<div class="table-wrap gkm-wrap${state}"><table class="gkm-table">${G.head(f)}<tbody>${body}</tbody></table></div>${pager}`;
  };

  G.categoryCard = (c, f) => {
    const list = (c && c.categorySummary) || [];
    return `<section class="card"><div class="card-head"><h3>Category summary</h3></div><div class="card-body">${c ? (list.length ? `<div class="summary-strip gkm-cats" style="grid-template-columns:repeat(${Math.min(5, Math.max(1, list.length))},minmax(0,1fr))">${list.map((x) => { const v = x.pillarId == null ? '__none__' : x.pillarId; return `<div class="summary-cell gkm-click${f.cat === v ? ' on' : ''}"${filterAttr('cat', v)} title="${h(x.name)}: show these KPIs"><span>${h(short(x.name))}</span><strong>${h(x.count)}</strong></div>`; }).join('')}</div>` : PL.empty('No categories yet.')) : `<div class="summary-strip">${[1, 2, 3, 4].map(() => `<div class="summary-cell"><span>${PL.gkSkel(60, 9)}</span><strong>${PL.gkSkel(40, 16)}</strong></div>`).join('')}</div>`}</div></section>`;
  };
  G.departmentCard = (c) => {
    const list = (c && c.departmentMapping) || [];
    return `<section class="card"><div class="card-head"><h3>Department mapping</h3></div><div class="card-body side-list">${c ? (list.length ? list.slice(0, 8).map((x) => sideItem(x.department, `${x.count} KPI${x.count === 1 ? '' : 's'}`, `<strong>${h(PL.gkPct(x.pct))}</strong>`, '')).join('') : PL.empty('No departments to show.')) : [1, 2, 3, 4].map(() => sideItem('…', '…', '', '').replace(/…/g, PL.gkSkel(60, 10))).join('')}</div></section>`;
  };
  G.recentCard = (c) => {
    const list = (c && c.recentUpdates) || [];
    return `<section class="card"><div class="card-head"><h3>Recent KPI updates</h3></div><div class="card-body side-list">${c ? (list.length ? list.slice(0, 6).map((x) => `<div class="side-item gkm-click" role="button" tabindex="0" data-pl="kp-open" data-id="${h(x.kpiId)}"><i class="mini-dot ${EVENT_TONE[x.event] || ''}"></i><div><strong>${h(`${x.name || x.code || 'KPI'} ${EVENT[x.event] || 'updated'}`)}</strong><span>${h(x.byName || '')}</span></div><div>${h(ago(x.at))}</div></div>`).join('') : PL.empty('No KPI activity yet.')) : [1, 2, 3].map(() => sideItem('…', '…', '', '').replace(/…/g, PL.gkSkel(60, 10))).join('')}</div></section>`;
  };
  G.integrationCard = (c, f) => {
    const list = (c && c.integrationMapping) || [];
    return `<section class="card"><div class="card-head"><h3>Integration mapping</h3>${list.length > 5 ? '<button type="button" class="btn small" data-pl="gkm-sources">View all</button>' : ''}</div><div class="card-body side-list">${c ? (list.length ? list.slice(0, 5).map((x) => sideItem(x.system, x.status === 'connected' ? 'Connected' : 'Manual entry', `${h(x.kpiCount)} KPI${x.kpiCount === 1 ? '' : 's'}`, x.status === 'connected' ? 'green' : '', filterAttr('source', x.value == null ? x.system : x.value))).join('') : PL.empty('No source systems are set on any KPI yet.')) : [1, 2, 3, 4].map(() => sideItem('…', '…', '', '').replace(/…/g, PL.gkSkel(60, 10))).join('')}</div></section>`;
  };
  G.workflowCard = (c, f) => {
    const w = c && c.workflowRules; const flows = (w && w.flows) || []; const ex = (w && w.exceptions) || {};
    const exRow = (label, n, v) => sideItem(label, n ? 'Show these KPIs' : 'None', `<strong>${h(n)}</strong>`, n ? 'amber' : 'green', n ? `${filterAttr('st', v)}${f.st === v ? ' data-on="1"' : ''}` : '');
    return `<section class="card"><div class="card-head"><h3>Workflow rules</h3></div><div class="card-body side-list">${c ? `${flows.map((x) => sideItem(`${x.name} flow`.replace(/ flow flow$/i, ' flow'), `Level ${x.level}${x.steps && x.steps.length ? ' · ' + x.steps.join(' › ') : ''}`, x.active ? 'Active' : 'Off', x.active ? 'green' : '')).join('')}${exRow('Awaiting approval', ex.awaitingApproval || 0, 'awaiting_approval')}${exRow('Missing owner', ex.missingOwner || 0, 'missing_owner')}${exRow('Missing target', ex.missingTarget || 0, 'missing_target')}` : [1, 2, 3, 4].map(() => sideItem('…', '…', '', '').replace(/…/g, PL.gkSkel(60, 10))).join('')}</div></section>`;
  };
  G.pillarCard = (c, f) => {
    const list = (c && c.pillarWeights) || [];
    return `<section class="card"><div class="card-head"><h3>BSC pillar weights</h3></div><div class="card-body bars gkm-bars">${c ? (list.length ? list.map((x) => `<div class="bar-row gkm-click${f.cat === x.pillarId ? ' on' : ''}"${filterAttr('cat', x.pillarId)} title="${h(`${x.name}: ${x.kpiCount} KPI${x.kpiCount === 1 ? '' : 's'}${x.ownerName ? ' · owner ' + x.ownerName : ''}. Click to show them.`)}"><strong>${h(x.name)}</strong><div class="bar-track"><div class="bar-fill" style="width:${Math.max(0, Math.min(100, Number(x.weight) || 0))}%"></div></div><strong>${h(PL.gkPct(x.weight))}</strong></div>`).join('') : PL.empty('No scorecard pillars are configured.')) : [1, 2, 3, 4].map(() => `<div class="bar-row"><strong>${PL.gkSkel(70, 10)}</strong><div class="bar-track"></div><strong></strong></div>`).join('')}</div></section>`;
  };

  PL.gkManagement = () => {
    const e = G.entry(); const d = e.state === 'ok' ? e.data : G.last; const f = G.f(); const c = d && d.cards; const failed = !d && e.state === 'error';
    return `<div class="inspo-grid gkm" id="gkm"><div class="inspo-main"><section class="card gkm-card">${G.tools(d, f)}${G.table(e, d, f)}</section>${failed ? '' : `<div class="grid three gkm-below">${G.categoryCard(c, f)}${G.departmentCard(c)}${G.recentCard(c)}</div>`}</div>${failed ? '' : `<aside class="inspo-side">${G.integrationCard(c, f)}${G.workflowCard(c, f)}${G.pillarCard(c, f)}</aside>`}</div>`;
  };
  PL.kpBody = PL.gkManagement;

  /* ---------------------------------------------------------------------------------------------- filter, sort, page */
  const set = (patch) => { PL.gkUrl.set(patch); PL.gkRepaint(); };
  PL.actions['gkm-filter'] = (el) => { const k = el.dataset.k; const cur = PL.gkUrl.param(k, ''); set({ [k]: cur === el.dataset.v ? '' : el.dataset.v, page: '' }); };
  PL.actions['gkm-clear'] = () => set({ q: '', cat: '', owner: '', st: '', source: '', page: '' });
  PL.actions['gkm-retry'] = () => { PL.gkDrop('kpm:'); PL.gkRepaint(); };
  PL.actions['gkm-page'] = (el) => { const f = G.f(); const d = G.last; const pages = d ? Math.max(1, Math.ceil(d.total / d.pageSize)) : 1; const p = Math.min(pages, Math.max(1, (Number(f.page) || 1) + (el.dataset.to === 'next' ? 1 : -1))); set({ page: p === 1 ? '' : String(p) }); };
  PL.actions['gkm-sort'] = (el) => { const f = G.f(); const k = el.dataset.sort; if (f.sort !== k) set({ sort: k, dir: '', page: '' }); else if (f.dir !== 'desc') set({ sort: k, dir: 'desc', page: '' }); else set({ sort: '', dir: '', page: '' }); };
  let qTimer = null;
  document.addEventListener('input', (ev) => { const t = ev.target; if (!t || !t.matches || !t.matches('input[data-gkm="q"]') || !t.closest('#gk-root')) return; clearTimeout(qTimer); qTimer = setTimeout(() => set({ q: t.value.trim(), page: '' }), 250); }, true);
  document.addEventListener('change', (ev) => { const t = ev.target; if (!t || !t.matches || !t.matches('select[data-gkm]') || !t.closest('#gk-root')) return; set({ [t.dataset.gkm]: t.value, page: '' }); }, true);
  document.addEventListener('keydown', (ev) => {
    const t = ev.target; if (!t || !t.closest || !t.closest('#gk-root')) return;
    if ((ev.key === 'Enter' || ev.key === ' ') && t.matches('[role="button"][data-pl]')) { ev.preventDefault(); t.click(); return; }
    if (ev.key === 'Enter' && t.matches('tr.gkm-row')) { ev.preventDefault(); PL.actions['kp-open'](t); }
  }, true);
  /** Integration mapping > View all: every source system with its KPI count; choosing one filters the registry. */
  PL.actions['gkm-sources'] = () => {
    const list = (G.last && G.last.cards && G.last.cards.integrationMapping) || [];
    modal('Integration mapping', 'Every source system that feeds a KPI', `<div class="gkm-modal side-list">${list.map((x) => `<div class="side-item"><i class="mini-dot ${x.status === 'connected' ? 'green' : ''}"></i><div><strong>${h(x.system)}</strong><span>${x.status === 'connected' ? 'Connected' : 'Manual entry'} · ${h(x.kpiCount)} KPI${x.kpiCount === 1 ? '' : 's'}</span></div><div><button type="button" class="btn small" data-pl="gkm-source-pick" data-v="${h(x.value == null ? x.system : x.value)}">Show KPIs</button></div></div>`).join('')}</div>`, '<button class="btn" data-action="close-overlays" type="button">Close</button>', '');
  };
  PL.actions['gkm-source-pick'] = (el) => { closeOverlays(); set({ source: el.dataset.v, page: '' }); };

  /* ---------------------------------------------------------------------------------------------- row menu ••• */
  const closeMenu = () => { const m = document.getElementById('gkm-menu'); if (m) m.remove(); };
  G.menuItems = (r) => {
    const a = r.allowedActions || []; const has = (x) => a.includes(x); const it = [['kp-open', 'View']];
    if (has('edit')) it.push(['kp-edit', 'Edit']);
    if (has('series')) it.push(['kp-series', 'Monthly series']);
    if (has('record_actual')) it.push(['kp-actual', 'Record actual']);
    if (has('submit')) it.push(['kp-submit', 'Submit for approval']);
    if (has('withdraw')) it.push(['kp-withdraw', 'Withdraw to draft…']);
    if (has('approve')) it.push(['kp-approve', 'Approve']);
    if (has('reject')) it.push(['kp-reject', 'Reject…', 'danger']);
    if (has('retire')) it.push(['kp-retire', 'Retire…', 'danger']);
    if (has('reinstate')) it.push(['kp-reinstate', 'Reinstate']);
    if (has('edit') && ['draft', 'rejected'].includes(r.status)) it.push(['kp-delete', 'Delete…', 'danger']);
    return it;
  };
  PL.actions['kp-menu'] = (el) => {
    const open = document.getElementById('gkm-menu'); const same = open && open.dataset.id === el.dataset.id; closeMenu(); if (same) return;
    const r = G.row(el.dataset.id); if (!r) return;
    const root = document.querySelector('.performance-v22-root') || document.body; const b = el.getBoundingClientRect();
    const m = document.createElement('div'); m.id = 'gkm-menu'; m.className = 'gkm-menu'; m.dataset.id = r.id; m.setAttribute('role', 'menu');
    m.innerHTML = G.menuItems(r).map(([act, label, tone]) => `<button type="button" role="menuitem" class="${tone || ''}" data-pl="${act}" data-id="${h(r.id)}">${h(label)}</button>`).join('');
    root.appendChild(m);
    const w = m.offsetWidth; const mh = m.offsetHeight;
    m.style.left = `${Math.max(8, Math.min(window.innerWidth - w - 8, b.right - w))}px`;
    m.style.top = `${b.bottom + mh + 8 > window.innerHeight ? Math.max(8, b.top - mh - 4) : b.bottom + 4}px`;
    const first = m.querySelector('button'); if (first) first.focus();
  };
  window.addEventListener('click', (ev) => { const m = document.getElementById('gkm-menu'); if (m && !m.contains(ev.target) && !(ev.target.closest && ev.target.closest('.gkm-dots'))) closeMenu(); }, true);
  document.addEventListener('keydown', (ev) => {
    const m = document.getElementById('gkm-menu'); if (!m) return;
    if (ev.key === 'Escape') { const mid = m.dataset.id; closeMenu(); const t = [...document.querySelectorAll('[data-pl="kp-menu"]')].find((x) => x.dataset.id === mid); if (t) t.focus(); return; }
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); const bs = [...m.querySelectorAll('button')]; const i = bs.indexOf(document.activeElement); bs[(i + (ev.key === 'ArrowDown' ? 1 : -1) + bs.length) % bs.length].focus(); }
  }, true);
  window.addEventListener('scroll', closeMenu, true); window.addEventListener('resize', closeMenu);
  // every menu action closes the menu first
  window.addEventListener('click', (ev) => { if (ev.target && ev.target.closest && ev.target.closest('#gkm-menu [data-pl]')) closeMenu(); }, true);

  /* ---------------------------------------------------------------------------------------------- address bar for the open dialogs */
  G.sig = () => { const k = PL.gkUrl.param('kpi'); const s = PL.gkUrl.param('series'); return k ? `k:${k}` : s ? `s:${s}:${PL.gkUrl.param('sq')}` : ''; };
  const onList = () => PL.gkRoute().view === 'list' && PL.gkTab() === 'management';
  G.urlModal = (patch) => { if (onList()) { PL.gkUrl.set(Object.assign({ kpi: '', series: '', sq: '' }, patch)); G.opened = G.sig(); } };
  if (!window.__GKM_CLOSE__) {
    window.__GKM_CLOSE__ = true; const base = closeOverlays;
    closeOverlays = function () { const r = base.apply(this, arguments); try { if (onList() && G.sig()) { PL.gkUrl.set({ kpi: '', series: '', sq: '' }); G.opened = ''; } } catch (_) { /* n/a */ } return r; };
  }
  /* a shared link or a refresh with ?kpi= / ?series= opens that dialog again (once per address) */
  PL.gkManagementWire = () => {
    const sig = G.sig(); if (sig === G.opened) return; G.opened = sig; if (!sig) return;
    if (document.querySelector('#modalLayer .gkm-modal')) return;
    const k = PL.gkUrl.param('kpi'); const s = PL.gkUrl.param('series');
    setTimeout(() => { if (k) G.detail(k); else if (s) G.series(s, PL.gkUrl.param('sq')); }, 0);
  };

  /* ---------------------------------------------------------------------------------------------- KPI detail dialog */
  const foot = (extra) => `<button class="btn" data-action="close-overlays" type="button">Close</button>${extra || ''}`;
  const unitText = (k, v) => (v == null || v === '' ? '—' : `${k.unitPosition === 'prefix' ? (k.unitSymbol || '') : ''}${PL.num(v, 2)}${k.unitPosition !== 'prefix' && k.unitSymbol ? ' ' + k.unitSymbol : ''}`);
  G.kpi = async (id, force) => { if (!force && G.det[id] && G.det[id].allowedActions) return G.det[id]; const k = await PL.get(`/performance/kpi-registry/${encodeURIComponent(id)}`); G.det[id] = k; return k; };
  const rec = (l, v) => `<span>${h(l)}</span><strong>${v}</strong>`;
  const metric = (l, v, sub) => `<div class="gkm-metric"><span>${h(l)}</span><strong>${v}</strong><small>${h(sub || '')}</small></div>`;
  G.detailBody = (k, hist, goals) => {
    const md = k.performanceMetadata || {}; const own = k.owner;
    const att = k.averageProgress; const tone = att == null ? '' : att >= (k.amberThreshold == null ? 90 : k.amberThreshold) ? 'on-track' : att >= (k.redThreshold == null ? 70 : k.redThreshold) ? 'at-risk' : 'off-track';
    const person = (id, label) => (id ? `${h(((PL.staff().find((u) => u.id === id)) || {}).name || '—')}` : '') || label;
    const rows = [['Category', h((k.category && k.category.name) || '—')], ['Department', h(k.department || '—')], ['Data source', h(k.dataSource || k.sourceSystem || '—')], ['Calculation', h(k.calculation || '—')], ['Update method', h(k.updateMethod ? PL.KP_METHOD[k.updateMethod] || PL.label(k.updateMethod) : '—')], ['Direction', h(k.targetTypeLabel || (k.targetType === 'MIN' ? 'Lower is better' : 'Higher is better'))], ['Measurement period', h(k.measurementPeriod || '—')], ['Unit', h(k.unit ? `${PL.label(k.unit)}${k.unitSymbol ? ' (' + k.unitSymbol + ')' : ''}` : '—')], ['On-track from', k.amberThreshold == null ? 'Default 90%' : h(PL.pct(k.amberThreshold))], ['Off-track below', k.redThreshold == null ? 'Default 70%' : h(PL.pct(k.redThreshold))], ['Evidence rule', h(k.evidenceRule || '—')], ['Zero-target method', h(k.zeroTargetMethod ? PL.label(k.zeroTargetMethod) : '—')], ['Posts to ledger', h(PL.kpGl(k) || 'No')], ['Data steward', md.dataStewardId ? h(person(md.dataStewardId)) : '—'], ['Approver', md.approverId ? h(person(md.approverId)) : '—'], ['Created by', h(k.createdByName || '—')], ['Approved', k.approvedAt ? `${h(PL.gkDate(k.approvedAt))}${k.approvedByName ? ' by ' + h(k.approvedByName) : ''}` : '—']];
    const histHtml = hist === undefined ? `<div class="gkm-hist-row">${PL.gkSkel(80, 10)}</div>` : hist && hist.length ? hist.slice(0, 6).map((x) => `<div class="gkm-hist-row"><span>${h(PL.gkDate(x.at))}</span><p>${h(x.detail || PL.label(x.event))}</p><em>${h(x.byName || '')}</em></div>`).join('') : '<p class="muted gkm-none">No recorded changes yet.</p>';
    const goalsHtml = goals === undefined ? `<div class="gkm-hist-row">${PL.gkSkel(80, 10)}</div>` : goals && goals.length ? goals.slice(0, 6).map((g) => `<div class="gkm-goal"><div><strong>${h(g.title)}</strong><span>${h(PL.label(g.type || g.level || ''))}${g.assignedTo ? ' · ' + h(PL.person(g.assignedTo)) : ''}</span></div><b>${h(PL.gkPct(g.progressPercentage))}</b></div>`).join('') + (goals.length > 6 ? `<p class="muted gkm-none">and ${goals.length - 6} more</p>` : '') : '<p class="muted gkm-none">No goal uses this KPI yet.</p>';
    return `<div class="gkm-modal" data-id="${h(k.id)}"><div class="gkm-hero"><div><span class="gkm-kicker">${h(k.code || '')}${k.category ? ' · ' + h(k.category.name) : ''}</span><h3>${h(k.name)}</h3><p>${h(k.description || 'No definition has been written yet.')}</p>${own ? `<div class="gkm-ownerrow">${PL.gkAvatar(own)}<div><strong>${h(own.name)}</strong><span>${h([own.jobTitle, 'accountable owner'].filter(Boolean).join(' · '))}</span></div></div>` : '<div class="gkm-ownerrow"><span class="badge at-risk">No owner</span></div>'}</div><div class="gkm-score"><b>${h(PL.gkPct(att))}</b><span>Attainment</span>${att == null ? '' : PL.gkBar(att)}<div>${statusBadge(k.status, k.statusLabel)}</div></div></div>
      <div class="gkm-metrics">${metric('Target', h(unitText(k, k.targetValue)), k.frequency ? PL.label(k.frequency) + ' measure' : 'No frequency set')}${metric('Linked goals', h(k.linkedGoals == null ? '—' : k.linkedGoals), `${k.activeGoals == null ? 0 : k.activeGoals} active`)}${metric('Red-zone goals', h(k.redGoals == null ? '—' : k.redGoals), tone ? PL.label(tone.replace('-', ' ')) : 'No results yet')}${metric('Last changed', h(PL.gkDate(k.updatedAt)), k.reviewNote ? 'See decision note' : 'Registry record')}</div>
      ${k.status === 'pending_approval' && !(k.allowedActions || []).includes('approve') ? `<div class="notice gkm-note"><div><strong>Awaiting approval</strong><p>You can view this KPI but not approve it. Only the approver named on it, or an administrator, can approve or return it.</p></div></div>` : ''}${k.reviewNote ? `<div class="notice gkm-note"><div><strong>Last decision note</strong><p>${h(k.reviewNote)}</p></div></div>` : ''}${(k.validation || []).map((v) => `<div class="notice gkm-note"><div><strong>Cannot be published</strong><p>${h(v)}</p></div></div>`).join('')}
      <div class="gkm-grid"><section class="gkm-panel"><header><h4>Definition &amp; control record</h4></header><div class="gkm-record">${rows.map(([l, v]) => rec(l, v)).join('')}</div></section><div class="gkm-col"><section class="gkm-panel"><header><h4>Record history</h4></header><div class="gkm-hist">${histHtml}</div></section><section class="gkm-panel"><header><h4>Goals using this KPI</h4></header><div class="gkm-hist">${goalsHtml}</div></section></div></div></div>`;
  };
  G.detailFoot = (k) => {
    const a = k.allowedActions || []; const has = (x) => a.includes(x); const b = (label, act, kind) => PL.btn(label, act, kind || '', '', `data-id="${h(k.id)}"`);
    const del = ['draft', 'rejected', 'retired'].includes(k.status) && !Number(k.linkedGoals) && has('edit') ? b('Delete', 'kp-delete', 'danger') : '';
    return foot(`${del}${has('series') ? b('Monthly series', 'kp-series') : ''}${has('edit') ? b('Edit', 'kp-edit') : ''}${has('reject') ? b('Reject', 'kp-reject') : ''}${has('retire') ? b('Retire', 'kp-retire', 'danger') : ''}${has('reinstate') ? b('Reinstate', 'kp-reinstate') : ''}${has('withdraw') ? b('Withdraw to draft', 'kp-withdraw') : ''}${has('submit') ? b('Submit for approval', 'kp-submit', 'primary') : ''}${has('approve') ? b('Approve', 'kp-approve', 'primary') : ''}`);
  };
  G.detail = async (id) => {
    PL.kpOpenId = id; G.opened = `k:${id}`;
    modal('KPI', 'Loading the KPI…', `<div class="gkm-modal" data-id="${h(id)}"><div class="pl-state pl-loading" role="status">Loading…</div></div>`, foot(), 'xl');
    G.urlModal({ kpi: id });
    let k;
    try { k = await G.kpi(id, true); } catch (e) { const m = document.querySelector('#modalLayer .gkm-modal'); if (m && m.dataset.id === id) m.innerHTML = `<div class="notice pl-error" role="alert"><div><strong>This KPI could not be loaded</strong><p>${h(PL.msg(e))}</p></div></div>`; return; }
    const live = () => { const m = document.querySelector('#modalLayer .gkm-modal'); return m && m.dataset.id === id; };
    if (!live()) return;
    const draw = (hist, goals) => { if (!live()) return; modal(`${k.code || 'KPI'} · ${k.name}`, (k.category && k.category.name) || 'KPI definition', G.detailBody(k, hist, goals), G.detailFoot(k), 'xl'); };
    draw(undefined, undefined);
    const hp = PL.get(`/performance/kpi-registry/${encodeURIComponent(id)}/history?limit=30`).then((r) => (r && r.rows) || []).catch(() => null);
    const gp = PL.get(`/performance/goals/by-kpi/${encodeURIComponent(id)}`).then((r) => (Array.isArray(r) ? r : (r && (r.goals || r.data)) || [])).catch(() => null);
    const [hist, goals] = await Promise.all([hp, gp]); draw(hist, goals);
  };
  PL.kpDetail = (id) => G.detail(id);
  PL.actions['kp-open'] = (el) => G.detail(el.dataset.id);

  /* ---------------------------------------------------------------------------------------------- New / Edit: the six-step page */
  PL.actions['kp-new'] = () => { try { closeOverlays(); } catch (_) { /* n/a */ } PL.gkOpenWizard('new'); };
  PL.actions['kp-edit'] = (el) => { try { closeOverlays(); } catch (_) { /* n/a */ } PL.gkOpenWizard('edit', el.dataset.id); };

  /* ---------------------------------------------------------------------------------------------- approval workflow */
  const mv = (o) => (el) => {
    const id = el.dataset.id; const fromModal = !!(el.closest && el.closest('#modalLayer'));
    const go = (k) => PL.confirm({ title: o.title, sub: `${k.code || ''} · ${k.name}`, danger: !!o.danger, confirmLabel: o.confirm || o.title, reason: o.reason, reasonRequired: !!o.required, doneTitle: o.done,
      after: () => { G.det[id] = null; G.after(); if (fromModal) G.detail(id); },
      onConfirm: async (v) => { await PL.post(`/performance/kpi-registry/${encodeURIComponent(id)}/${o.path}`, { note: (v.reason || '').trim() || null }); G.optimistic(id, o.path); PL.gkRepaint(); return `${k.code || k.name}: ${o.past}.`; } });
    const k = G.row(id); if (k) return go(k);
    return G.kpi(id).then(go);
  };
  PL.actions['kp-submit'] = mv({ title: 'Submit for approval', path: 'submit', reason: 'Note to the approver (optional)', done: 'Submitted for approval', past: 'submitted for approval' });
  PL.actions['kp-approve'] = mv({ title: 'Approve KPI', confirm: 'Approve', path: 'approve', reason: 'Approval note (optional)', done: 'KPI approved', past: 'approved' });
  PL.actions['kp-reject'] = mv({ title: 'Reject KPI', confirm: 'Reject', path: 'reject', reason: 'Why it is being rejected', required: true, danger: true, done: 'KPI rejected', past: 'rejected and returned to its owner' });
  PL.actions['kp-retire'] = mv({ title: 'Retire KPI', confirm: 'Retire', path: 'retire', reason: 'Why it is being retired', required: true, danger: true, done: 'KPI retired', past: 'retired' });
  PL.actions['kp-withdraw'] = mv({ title: 'Withdraw to draft', confirm: 'Withdraw', path: 'withdraw', reason: 'Note (optional)', done: 'KPI withdrawn', past: 'taken back to draft. You can edit it or delete it now' });
  PL.actions['kp-reinstate'] = mv({ title: 'Reinstate KPI', confirm: 'Reinstate', path: 'reinstate', reason: 'Note (optional)', done: 'KPI reinstated', past: 'reinstated' });
  PL.actions['kp-delete'] = (el) => {
    const id = el.dataset.id; const k = G.row(id); if (!k) return;
    PL.confirm({ title: 'Delete KPI', sub: `${k.code || ''} · ${k.name}`, danger: true, confirmLabel: 'Delete KPI', body: 'The KPI definition is removed from the registry. Only a draft, rejected or retired KPI with no linked goal can be deleted.', doneTitle: 'KPI deleted', after: () => { G.det[id] = null; G.after(); },
      onConfirm: async () => { await PL.http().del(`/performance/kpis/${encodeURIComponent(id)}`); PL.kpOpenId = null; return `${k.code || k.name} was deleted.`; } });
  };

  /* ---------------------------------------------------------------------------------------------- monthly series, record actual, close month */
  G.series = async (id, quarter) => {
    PL.kpOpenId = id;
    let k; let d;
    try { [k, d] = await Promise.all([G.row(id) && G.row(id).name ? Promise.resolve(G.row(id)) : G.kpi(id), PL.get(`/performance/kpi-registry/${encodeURIComponent(id)}/series${quarter ? '?quarter=' + encodeURIComponent(quarter) : ''}`)]); } catch (e) { toast('Could not load the series', PL.msg(e)); return; }
    G.sq = d.quarter; G.opened = `s:${id}:${d.quarter}`;
    const y = Number(d.quarter.slice(0, 4)); const q = Number(d.quarter.slice(-1));
    const prev = q === 1 ? `${y - 1}-Q4` : `${y}-Q${q - 1}`; const next = q === 4 ? `${y + 1}-Q1` : `${y}-Q${q + 1}`;
    const val = (x, u) => (x == null ? '—' : `${PL.num(x, 2)}${u ? ' ' + h(u) : ''}`);
    const may = (k.allowedActions || G.det[id] && G.det[id].allowedActions || []);
    const canActual = !may.length || may.includes('record_actual'); const canClose = !may.length || may.includes('close_period') || canActual;
    const rows = d.months.map((m) => `<tr><td>${h(m.period)}</td><td class="num">${val(m.target)}</td><td class="num">${val(m.actual, m.unit)}</td><td class="num">${m.achievement == null ? '—' : h(PL.pct(m.achievement, 1))}</td><td class="gkm-act">${m.locked ? PL.gkBadge('Closed', '') : m.actual != null && canClose ? PL.btn('Close month', 'kp-close-month', 'small', '', `data-id="${h(id)}" data-period="${h(m.period)}"`) : ''}</td></tr>`).join('');
    const body = `<div class="gkm-modal gkm-series" data-id="${h(id)}"><div class="gkm-qnav"><button type="button" class="btn small" data-pl="kp-series-q" data-id="${h(id)}" data-q="${h(prev)}">← ${h(prev)}</button><strong>${h(d.quarter)}</strong><button type="button" class="btn small" data-pl="kp-series-q" data-id="${h(id)}" data-q="${h(next)}">${h(next)} →</button></div><div class="table-wrap"><table class="gkm-stable"><thead><tr><th>Month</th><th class="num">Target</th><th class="num">Actual</th><th class="num">Achievement</th><th></th></tr></thead><tbody>${rows}<tr class="gkm-total"><th>Quarter</th><th class="num">${val(d.quarterTarget)}</th><th class="num">${val(d.quarterActual, d.unit)}</th><th class="num">${d.quarterAchievement == null ? '—' : h(PL.pct(d.quarterAchievement, 1))}</th><th></th></tr></tbody></table></div></div>`;
    modal(`${k.code || ''} · Monthly series`, `${k.name} · ${d.targetType === 'MIN' ? 'Lower is better' : 'Higher is better'} · ${d.unit || 'no unit'}`, body, foot(canActual ? PL.btn('Record actual', 'kp-actual', 'primary', '', `data-id="${h(id)}"`) : ''), 'xl');
    G.urlModal({ series: id, sq: d.quarter });
  };
  PL.actions['kp-series'] = (el) => G.series(el.dataset.id);
  PL.actions['kp-series-q'] = (el) => G.series(el.dataset.id, el.dataset.q);
  PL.actions['kp-actual'] = async (el) => {
    const id = el.dataset.id; const fromModal = !!(el.closest && el.closest('#modalLayer'));
    const k = (G.row(id) && G.row(id).unitSymbol !== undefined ? G.row(id) : null) || await G.kpi(id);
    const t = new Date(); const cur = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}`;
    PL.form({ title: 'Record actual', sub: `${k.code || ''} · ${k.name}`, initial: { period: G.sq && fromModal ? (G.sq.slice(0, 4) + '-' + String((Number(G.sq.slice(-1)) - 1) * 3 + 1).padStart(2, '0')) : cur },
      fields: [{ k: 'period', label: 'Month', type: 'month', required: true }, { k: 'value', label: `Actual${k.unitSymbol ? ' (' + k.unitSymbol + ')' : ''}`, type: 'number', step: 'any', required: true }, { k: 'note', label: 'Note', type: 'textarea', rows: 2, maxlength: 500, span2: true, placeholder: 'Where the figure comes from' }],
      submitLabel: 'Save actual', doneTitle: 'Actual recorded', validate: (v) => (!/^\d{4}-\d{2}$/.test(v.period) ? 'Choose the month this actual belongs to.' : !Number.isFinite(Number(v.value)) ? 'Enter the actual as a number.' : ''),
      after: () => { G.det[id] = null; G.after(); if (fromModal) G.series(id, G.sq); },
      onSubmit: async (v) => { await PL.post(`/performance/kpi-registry/${encodeURIComponent(id)}/actuals`, { period: v.period, value: Number(v.value), note: v.note || null }); return `${v.period}: ${v.value} recorded.`; } });
  };
  PL.actions['kp-close-month'] = (el) => {
    const id = el.dataset.id; const period = el.dataset.period;
    PL.form({ title: `Close ${period}`, sub: 'A closed month keeps its actual and unit as recorded.', danger: true, fields: [], submitLabel: 'Close month', doneTitle: 'Month closed',
      after: () => { G.after(); G.series(id, G.sq); },
      onSubmit: async () => { await PL.post(`/performance/kpi-registry/${encodeURIComponent(id)}/actuals/close`, { period }); return `${period} is closed.`; } });
  };

  /* ---------------------------------------------------------------------------------------------- export: the filtered registry, every page */
  PL.gkExport.register('management', async () => {
    const f = G.f(); const rows = []; let total = 0; let first = null;
    for (let page = 1; page <= 100; page++) {
      const r = await PL.get(`/performance/kpi-registry/management?${G.query(f, { pageSize: 200, page })}`); if (!first) first = r;
      const part = (r && r.rows) || []; total = Number(r && r.total) || 0; rows.push(...part); if (!part.length || rows.length >= total) break;
    }
    const flt = (first && first.filters) || {}; const nameOf = (list, v, key) => ((list || []).find((x) => String(x[key || 'id']) === String(v)) || {}).name || v;
    const meta = [['Records exported', `${rows.length}${total !== rows.length ? ` of ${total}` : ''}`]];
    const filt = [['Search', f.q], ['Category', f.cat && nameOf(flt.categories, f.cat)], ['Owner', f.owner && nameOf(flt.owners, f.owner)], ['Status', f.st && (((flt.statuses || []).find((s) => s.value === f.st) || {}).label || PL.label(f.st))], ['Source system', f.source && (((flt.sources || []).find((s) => String(s.value) === f.source) || {}).label || f.source)], ['Sorted by', f.sort && `${PL.label(f.sort)} (${f.dir === 'desc' ? 'descending' : 'ascending'})`]].filter((x) => x[1]);
    meta.push(...(filt.length ? filt : [['Filters', 'None']]));
    return { title: 'KPI Management', subtitle: `${rows.length} KPI${rows.length === 1 ? '' : 's'}${filt.length ? ' · filtered' : ''}`, fileSlug: filt.length ? 'filtered' : '',
      columns: ['Code', 'KPI name', 'Category', 'Owner', 'Department', 'Data source', 'Calculation', 'Frequency', 'Status'],
      rows: rows.map((r) => [r.code || '', r.name, (r.category && r.category.name) || '', (r.owner && r.owner.name) || '', r.department || '', r.dataSource || '', r.calculation || '', r.frequency ? PL.label(r.frequency) : '', r.statusLabel || PL.KP_STATUS[r.status] || r.status]),
      meta, empty: 'No KPI matches the filters on screen.', note: `The KPI registry exactly as filtered on screen (${filt.length ? filt.map((x) => x[0].toLowerCase() + ': ' + x[1]).join('; ') : 'no filter applied'}), all pages.` };
  });
})();
