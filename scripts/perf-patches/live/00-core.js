/* ===================================================================================================================
 * PerfLive core (Performance sweep). Injected into the runtime scope by scripts/perf-patches/zz-live-layer.mjs.
 *
 * Pages registered here render from the API (never from fixtures): every surface has a loading, an empty and an error
 * state; every write shows it is working, reports the server's answer, and re-reads what the server now holds.
 * =================================================================================================================== */
const PL = (window.PerfLive = window.PerfLive || {});
PL.pages = {};
PL.wire = {};
PL.cache = {};
PL.ui = {};
PL.actions = {};

PL.esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[c]));
const h = PL.esc;
PL.http = () => window.__PERF_HTTP__;
PL.unwrap = (r) => (r && typeof r === 'object' && 'success' in r && 'data' in r ? r.data : r);
PL.msg = (e) => { const m = String((e && (e.message || e.error)) || e || 'Something went wrong').replace(/\s+/g, ' ').slice(0, 260); return /network error occurred|failed to fetch|networkerror|load failed/i.test(m) ? 'Could not reach the server. Check your connection and try again.' : m; };
PL.get = async (p) => PL.unwrap(await PL.http().get(p));
PL.post = async (p, b) => PL.unwrap(await PL.http().post(p, b));
PL.put = async (p, b) => PL.unwrap(await PL.http().put(p, b));
PL.patch = async (p, b) => PL.unwrap(await PL.http().patch(p, b));
PL.del = async (p, b) => PL.unwrap(await PL.http().del(p, b));
PL.me = () => (window.__PERF_ME__ ? window.__PERF_ME__() : { id: null, name: '', role: '' });
PL.fmtDay = (v) => { if (!v) return '—'; const d = new Date(v); return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }); };
PL.fmtDate = (v) => { if (!v) return '—'; const d = new Date(v); return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }); };
PL.fmtDateTime = (v) => { if (!v) return '—'; const d = new Date(v); return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); };
PL.isoDay = (v) => { if (!v) return ''; const d = new Date(v); return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10); };
PL.num = (v, d = 0) => (v == null || v === '' || !Number.isFinite(Number(v)) ? '—' : Number(v).toLocaleString('en-GB', { maximumFractionDigits: d, minimumFractionDigits: d }));
PL.pct = (v, d = 0) => (v == null || v === '' || !Number.isFinite(Number(v)) ? '—' : `${Number(v).toLocaleString('en-GB', { maximumFractionDigits: d })}%`);
PL.label = (v) => { const s = String(v == null ? '' : v).replace(/_/g, ' ').trim().toLowerCase(); return s ? s.charAt(0).toUpperCase() + s.slice(1) : '—'; };
PL.person = (u) => (u ? ([u.firstName, u.lastName].filter(Boolean).join(' ') || u.name || u.email || '—') : '—');

// ------------------------------------------------------------------------------------------------ data with states
/** A cached load: `PL.res(key, fetcher)` returns { state: 'loading'|'ok'|'error', data, error }. Loads once; `PL.reload(key)` forces it. */
PL.res = (key, fetcher) => {
  let e = PL.cache[key];
  if (!e) {
    e = PL.cache[key] = { state: 'loading', data: null, error: null, fetcher };
    PL.run(key);
  }
  if (fetcher) e.fetcher = fetcher;
  if (PL.touched) PL.touched.add(key);
  return e;
};
PL.run = (key) => {
  const e = PL.cache[key];
  if (!e || !e.fetcher) return;
  e.state = 'loading'; e.error = null;
  return (e.pending = Promise.resolve().then(() => e.fetcher()).then((d) => { e.data = d; e.state = 'ok'; }).catch((err) => { e.error = PL.msg(err); e.state = 'error'; }).finally(() => { if (!e.silent) PL.redraw(); }));
};
PL.reload = (key) => { if (key) PL.run(key); else Object.keys(PL.cache).forEach((k) => PL.run(k)); };
PL.invalidate = (...keys) => keys.forEach((k) => { delete PL.cache[k]; });
PL.redraw = () => { if (typeof render === 'function' && PL.pages[state.page]) render(); };
/** After a write: re-read what the server holds (module scopes and this layer's caches). */
/* This layer's caches (the page's own lists) are re-read first and awaited, so the list updates right after the toast.
 * The module-wide refresh (window.__PERF_REFRESH__, every scope) then runs in the background and redraws when done. */
PL.refreshAll = async () => {
  // The page's own caches: the keys its renderer asks for (a dry render records them).
  let mine = [];
  try { PL.touched = new Set(); const pg = PL.pages[state.page]; if (pg) pg(); mine = [...PL.touched].filter((k) => PL.cache[k] && !/^(shell:|access:)/.test(k)); } catch (_) { mine = []; } finally { PL.touched = null; }
  const keys = Object.keys(PL.cache);
  const others = Promise.all(keys.filter((k) => !mine.includes(k)).map((k) => PL.run(k)));
  const global = window.__PERF_REFRESH__ ? Promise.resolve().then(() => window.__PERF_REFRESH__()).catch(() => { /* the page's own data still reloads */ }) : Promise.resolve();
  PL.globalRefresh = global.then(() => PL.redraw());
  // A layer page waits for its own data only; a runtime page (no layer caches) renders from the module scopes, so it waits for those.
  if (mine.length) await Promise.all(mine.map((k) => PL.run(k)));
  else await Promise.all([others, global]);
};
/* patched:goals-synced-layer-reload */
/** Server-pushed refresh (performance:goals_synced): quietly re-read every cached layer load (objectives, ...) and redraw once, with no loading flash. */
window.__PERF_RELOAD_LAYER__ = async () => {
  await Promise.all(Object.keys(PL.cache).map((k) => {
    const e = PL.cache[k];
    if (!e || !e.fetcher) return null;
    return Promise.resolve().then(() => e.fetcher()).then((d) => { e.data = d; e.state = 'ok'; e.error = null; }).catch(() => { /* keep the data already on screen */ });
  }));
  PL.redraw();
};
/** The states every data-loading surface has. Returns markup when the entry is not ready, or '' when it is. */
PL.gate = (entry, opts = {}) => {
  if (!entry || entry.state === 'loading') return `<div class="pl-state pl-loading" role="status">${h(opts.loading || 'Loading…')}</div>`;
  if (entry.state === 'error' && /insufficient permissions|forbidden|not authorized|access denied/i.test(entry.error || '')) return `<div class="notice pl-state pl-noaccess" role="alert"><div><strong>You do not have access to this page</strong><p>Your role does not include it. Ask an administrator if you need it.</p></div></div>`;
  if (entry.state === 'error') return `<div class="notice pl-state pl-error" role="alert"><div><strong>${h(opts.errorTitle || 'This could not be loaded')}</strong><p>${h(entry.error)}</p></div></div><div style="margin:10px 0"><button class="btn primary" data-pl="retry" data-key="${h(opts.key || '')}">Try again</button></div>`;
  return '';
};
PL.actions.retry = (el) => { const k = el.dataset.key; Object.keys(PL.cache).filter((x) => x !== k && PL.cache[x].state === 'error').forEach((x) => PL.run(x)); if (k) PL.run(k); else PL.reload(); };

// ------------------------------------------------------------------------------------------------ markup helpers
PL.icon = (n) => (typeof icon === 'function' ? icon(n) : '');
PL.btn = (label, act, kind = '', ico = '', attrs = '') => `<button class="btn ${kind}" data-pl="${h(act)}" ${attrs}>${ico ? PL.icon(ico) : ''}${h(label)}</button>`;
PL.head = (eyebrow, title, desc, actions = '') => `<div class="page-head"><div><div class="eyebrow">${h(eyebrow)}</div><h1>${h(title)}</h1>${desc ? `<p>${h(desc)}</p>` : ''}</div><div class="actions">${actions}</div></div>`;
/* status dot follows the tile's tone (it was always the stylesheet green, even for Off Track) */
PL.TILE_TONE = { green: '#16a34a', amber: '#d97706', red: '#dc2626' };
PL.tile = (label, value, sub, tone = '', attrs = '') => `<div class="kpi v11-kpi v3-interactive sig-kpi" ${attrs}><span class="v11-kpi-label">${h(label)}</span><div class="v11-kpi-main"><strong>${h(value)}</strong><i${PL.TILE_TONE[tone] ? ` style="background:${PL.TILE_TONE[tone]};box-shadow:0 0 0 4px ${PL.TILE_TONE[tone]}22"` : ''}></i></div><span class="v11-kpi-sub">${h(sub || '')}</span></div>`;
PL.tiles = (list, cols) => `<div class="kpis" style="grid-template-columns:repeat(${cols || Math.min(list.length, 6)},minmax(130px,1fr))">${list.map((t) => PL.tile(t[0], t[1], t[2], t[3] || '', t[4] || '')).join('')}</div>`;
PL.section = (title, sub, body, chip = '') => `<section class="enterprise-section"><div class="enterprise-section-head"><div><h3>${h(title)}</h3>${sub ? `<span>${h(sub)}</span>` : ''}</div>${chip}</div><div class="enterprise-section-body">${body}</div></section>`;
PL.badge = (text, tone = '') => `<span class="badge ${h(tone)}">${h(text)}</span>`;
PL.tone = (v) => { const s = String(v || '').toLowerCase(); if (/(complete|done|closed|approved|active|resolved|on.?track|ahead|published|met|signed)/.test(s)) return 'green'; if (/(overdue|critical|off.?track|behind|rejected|failed|breach|escalated|high)/.test(s)) return 'red'; if (/(pending|review|draft|watch|at.?risk|progress|open|medium|submitted|await)/.test(s)) return 'amber'; return ''; };
PL.empty = (msg) => `<div class="pl-empty">${h(msg)}</div>`;
PL.bar = (pctValue, tone = '') => { const v = Math.max(0, Math.min(100, Number(pctValue) || 0)); return `<div class="progress ${h(tone)}"><i style="width:${v}%"></i></div>`; };

// ------------------------------------------------------------------------------------------------ list engine: search, filters, sort, paging, export
/**
 * spec = { key, rows, cols:[{k,label,get?,fmt?,html?,align?,sort?}], search:(row)=>string, filters:[{k,label,get,options?}],
 *          sorts:[{k,label,get,dir}], empty, exportName, pageSize, rowAttrs?(row) }
 * The filter state lives in PL.ui[key] and survives redraws; a change redraws only after the input settles.
 */
PL.list = (spec) => {
  const u = (PL.ui[spec.key] = PL.ui[spec.key] || { q: '', f: {}, sort: (spec.sorts && spec.sorts[0] && spec.sorts[0].k) || '', dir: 'desc', page: 1, size: spec.pageSize || 25 });
  const all = spec.rows || [];
  const filtered = PL.listFiltered(spec, u);
  const pages = Math.max(1, Math.ceil(filtered.length / u.size));
  u.page = Math.min(Math.max(1, u.page), pages);
  const slice = filtered.slice((u.page - 1) * u.size, u.page * u.size);
  const opt = (v, t, cur) => `<option value="${h(v)}"${String(cur) === String(v) ? ' selected' : ''}>${h(t)}</option>`;
  const active = !!(u.q || Object.values(u.f).some(Boolean));
  const filterCtl = (spec.filters || []).map((f) => {
    const opts = f.options || [...new Set(all.map((r) => f.get(r)).filter((x) => x != null && x !== ''))].sort();
    return `<select data-plf="f:${h(f.k)}" aria-label="${h(f.label)}"><option value="">${h(f.label)}: all</option>${opts.map((o) => opt(typeof o === 'object' ? o.value : o, typeof o === 'object' ? o.label : o, u.f[f.k])).join('')}</select>`;
  }).join('');
  const sortCtl = spec.sorts && spec.sorts.length ? `<select data-plf="sort" aria-label="Sort">${spec.sorts.map((s) => opt(s.k, `Sort: ${s.label}`, u.sort)).join('')}</select>` : '';
  const head = spec.cols.map((c) => `<th${c.align ? ` style="text-align:${c.align}"` : ''}>${h(c.label)}</th>`).join('');
  const body = slice.length ? slice.map((r) => `<tr ${spec.rowAttrs ? spec.rowAttrs(r) : ''}>${spec.cols.map((c) => { const raw = c.get ? c.get(r) : r[c.k]; const cell = c.html ? c.html(r, raw) : h(c.fmt ? c.fmt(raw, r) : (raw == null || raw === '' ? '—' : raw)); return `<td${c.align ? ` style="text-align:${c.align}"` : ''}${c.nowrap ? ' style="white-space:nowrap"' : ''}>${cell}</td>`; }).join('')}</tr>`).join('')
    : `<tr><td colspan="${spec.cols.length}" class="pl-empty-cell">${h(all.length ? 'No records match these filters.' : (spec.empty || 'Nothing here yet.'))}</td></tr>`;
  const sizes = [10, 25, 50, 100].map((n) => opt(n, `${n} per page`, u.size)).join('');
  const from = filtered.length ? (u.page - 1) * u.size + 1 : 0;
  const to = Math.min(filtered.length, u.page * u.size);
  return `<div class="filterbar pl-filterbar" data-pl-list="${h(spec.key)}"><input type="search" data-plf="q" placeholder="${h(spec.placeholder || 'Search…')}" value="${h(u.q)}" aria-label="Search" style="min-width:220px">${filterCtl}${sortCtl}
      <button class="btn" data-pl="list-clear" data-key="${h(spec.key)}"${active ? '' : ' disabled'}>Clear filters</button>
      ${spec.exportName ? `<button class="btn" data-pl="list-export" data-key="${h(spec.key)}">${PL.icon('download')}Export CSV</button>` : ''}
      <span class="muted pl-count">${filtered.length === all.length ? `${all.length} record${all.length === 1 ? '' : 's'}` : `${filtered.length} of ${all.length}`}</span></div>
    <div class="table-wrap"><table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>
    <div class="table-tools pl-pager" style="justify-content:space-between"><span class="muted">Showing ${from}–${to} of ${filtered.length} · Page ${u.page} of ${pages}</span>
      <div class="actions"><select data-plf="size" aria-label="Rows per page">${sizes}</select>
        <button class="btn small" data-pl="list-page" data-key="${h(spec.key)}" data-to="prev"${u.page <= 1 ? ' disabled' : ''}>Previous</button>
        <button class="btn small" data-pl="list-page" data-key="${h(spec.key)}" data-to="next"${u.page >= pages ? ' disabled' : ''}>Next</button></div></div>`;
};
PL.listFiltered = (spec, u) => {
  const q = String(u.q || '').trim().toLowerCase();
  let rows = (spec.rows || []).filter((r) => {
    if (q && !String(spec.search ? spec.search(r) : JSON.stringify(r)).toLowerCase().includes(q)) return false;
    for (const f of spec.filters || []) if (u.f[f.k] && String(f.get(r)) !== String(u.f[f.k])) return false;
    return true;
  });
  const s = (spec.sorts || []).find((x) => x.k === u.sort);
  if (s) rows = rows.slice().sort((a, b) => { const x = s.get(a), y = s.get(b); const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x == null ? '' : x).localeCompare(String(y == null ? '' : y), undefined, { numeric: true }); return (s.dir === 'asc' ? 1 : -1) * c; });
  return rows;
};
PL.specs = {};
PL.listHtml = (spec) => { PL.specs[spec.key] = spec; return PL.list(spec); };
PL.csv = (name, cols, rows) => {
  const esc = (v) => { const s = String(v == null ? '' : v).replace(/\s+/g, ' ').trim(); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const lines = [cols.map((c) => esc(c.label)).join(','), ...rows.map((r) => cols.map((c) => esc(c.csv ? c.csv(r) : (c.get ? c.get(r) : r[c.k]))).join(','))];
  const blob = new Blob(['﻿' + lines.join('\r\n') + '\r\n'], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${name}-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  return rows.length;
};
PL.actions['list-clear'] = (el) => { const u = PL.ui[el.dataset.key]; if (u) { u.q = ''; u.f = {}; u.page = 1; PL.redraw(); } };
PL.actions['list-page'] = (el) => { const u = PL.ui[el.dataset.key]; if (u) { u.page += el.dataset.to === 'next' ? 1 : -1; PL.redraw(); } };
PL.actions['list-export'] = (el) => { const spec = PL.specs[el.dataset.key]; const u = PL.ui[el.dataset.key]; if (!spec) return; const n = PL.csv(spec.exportName, spec.cols.filter((c) => !c.noExport), PL.listFiltered(spec, u)); toast('List exported', `${n} record${n === 1 ? '' : 's'}`); };

// ------------------------------------------------------------------------------------------------ forms and dialogs
/**
 * PL.form({ title, sub, fields, submitLabel, initial, wide, onSubmit(values) -> Promise, danger })
 * fields: [{ k, label, type: text|textarea|number|date|select|checkbox|user|email, options:[{value,label}|string], required, hint, span2, min, max, step, maxlength, placeholder }]
 */
PL.fieldHtml = (f, val) => {
  const v = val == null ? '' : val;
  const req = f.required ? ' required' : '';
  const label = `<label for="plf-${h(f.k)}">${h(f.label)}${f.required ? ' <span class="pl-req" aria-hidden="true">*</span>' : ''}</label>`;
  const hint = f.hint ? `<small class="muted">${h(f.hint)}</small>` : '';
  let ctl;
  if (f.type === 'textarea') ctl = `<textarea id="plf-${h(f.k)}" name="${h(f.k)}" rows="${f.rows || 3}"${req}${f.maxlength ? ` maxlength="${f.maxlength}"` : ''} placeholder="${h(f.placeholder || '')}">${h(v)}</textarea>`;
  else if (f.type === 'select') ctl = `<select id="plf-${h(f.k)}" name="${h(f.k)}"${req}>${f.blank !== false ? `<option value="">${h(f.blankLabel || (f.required ? 'Choose…' : '— none —'))}</option>` : ''}${(f.options || []).map((o) => { const ov = typeof o === 'object' ? o.value : o; const ol = typeof o === 'object' ? o.label : o; return `<option value="${h(ov)}"${String(ov) === String(v) ? ' selected' : ''}>${h(ol)}</option>`; }).join('')}</select>`;
  else if (f.type === 'checkbox') return `<div class="field${f.span2 ? ' full' : ''}"><label class="pl-check"><input type="checkbox" name="${h(f.k)}"${v ? ' checked' : ''}> ${h(f.label)}</label>${hint}</div>`;
  else if (f.type === 'user') ctl = PL.userField(f.k, v, f.required);
  else if (f.type === 'file') ctl = `<input id="plf-${h(f.k)}" name="${h(f.k)}" type="file"${f.accept ? ` accept="${h(f.accept)}"` : ''}>`;
  else ctl = `<input id="plf-${h(f.k)}" name="${h(f.k)}" type="${h(f.type || 'text')}" value="${h(v)}"${req}${f.min != null ? ` min="${f.min}"` : ''}${f.max != null ? ` max="${f.max}"` : ''}${f.step != null ? ` step="${f.step}"` : ''}${f.maxlength ? ` maxlength="${f.maxlength}"` : ''} placeholder="${h(f.placeholder || '')}">`;
  return `<div class="field${f.span2 ? ' full' : ''}">${label}${ctl}${hint}</div>`;
};
PL.form = (o) => {
  const initial = o.initial || {};
  const foot = `<button class="btn" data-action="close-overlays" type="button">Cancel</button><button class="btn ${o.danger ? 'danger' : 'primary'}" data-pl="form-submit" type="button">${h(o.submitLabel || 'Save')}</button>`;
  const body = `<form id="plForm" class="form-grid" novalidate>${(o.fields || []).map((f) => PL.fieldHtml(f, initial[f.k])).join('')}${o.extra || ''}</form><div id="plFormError" class="notice pl-error" role="alert" hidden><div><strong></strong><p></p></div></div>`;
  modal(o.title, o.sub || '', body, foot, o.wide ? 'xl' : '');
  PL.formSpec = o;
  PL.wireUserFields();
  const first = document.querySelector('#plForm input:not([type=hidden]), #plForm select, #plForm textarea'); if (first) first.focus();
};
PL.values = (form, fields) => {
  const out = {};
  for (const f of fields) {
    const el = form.elements[f.k];
    if (!el) continue;
    out[f.k] = f.type === 'file' ? ((el.files && el.files[0]) || null) : f.type === 'checkbox' ? el.checked : (typeof el.value === 'string' ? el.value.trim() : el.value);
  }
  return out;
};
PL.actions['form-submit'] = async (el) => {
  const o = PL.formSpec; const form = document.getElementById('plForm');
  if (!o || !form || el.classList.contains('pl-busy') || el.disabled) return;
  const err = document.getElementById('plFormError'); if (err) { err.hidden = true; const es = err.querySelector('strong'); if (es) es.textContent = ''; const ep = err.querySelector('p'); if (ep) ep.textContent = ''; }
  // required fields, checked by us so the messages are ours (a required user field has a hidden input)
  for (const f of o.fields || []) {
    const c = form.elements[f.k];
    if (f.required && c && f.type === 'file' && !(c.files && c.files.length)) { PL.formError(`${f.label} is required.`); return; }
    if (f.required && c && f.type !== 'file' && !String(c.value || '').trim()) { PL.formError(`${f.label} is required.`); const vis = form.querySelector(`[data-user-for="${f.k}"]`) || c; try { vis.focus(); } catch (_) { /* hidden */ } return; }
  }
  if (typeof form.checkValidity === 'function' && !form.checkValidity()) { const bad = form.querySelector(':invalid'); const lab = bad && form.querySelector(`label[for="${bad.id}"]`); PL.formError(`${lab ? lab.textContent.replace('*', '').trim() : 'A field'}: ${(bad && bad.validationMessage) || 'is not valid'}`); if (bad) try { bad.focus(); } catch (_) { /* n/a */ } return; }
  const values = PL.values(form, o.fields || []);
  const bad = o.validate && o.validate(values);
  if (bad) { PL.formError(bad); return; }
  el.classList.add('pl-busy'); el.disabled = true;
  try {
    const result = await o.onSubmit(values);
    if (o.keepOpen) {
      // add-another forms: the dialog stays, the form clears and the running list shows what was added
      toast(o.doneTitle || 'Saved', (typeof result === 'string' && result) || o.doneMessage || 'The server holds the change.');
      if (o.onAdded) { try { o.onAdded(form, values, result); } catch (_) { /* cosmetic */ } }
      PL.sgDirty = false; PL.sgDiscardArmed = false;
      try { await PL.refreshAll(); } catch (_) { /* repairs on the next load */ }
      return;
    }
    closeOverlays();
    toast(o.doneTitle || 'Saved', (typeof result === 'string' && result) || o.doneMessage || 'The server holds the change.');
    try { await PL.refreshAll(); if (o.after) o.after(result); } catch (_) { /* the write succeeded; a stale view repairs on the next load */ }
  } catch (e) {
    PL.formError(PL.msg(e));
  } finally { el.classList.remove('pl-busy'); el.disabled = false; }
};
PL.formError = (message) => { const err = document.getElementById('plFormError'); if (!err) { toast('Not saved', message); return; } err.hidden = false; err.querySelector('strong').textContent = 'Not saved'; err.querySelector('p').textContent = message; err.scrollIntoView({ block: 'nearest' }); };
/** A confirmation with a reason, for the actions that cannot be undone. */
PL.confirm = (o) => PL.form({ title: o.title, sub: o.sub || '', danger: !!o.danger, submitLabel: o.confirmLabel || 'Confirm', doneTitle: o.doneTitle, doneMessage: o.doneMessage, after: o.after,
  fields: o.reason ? [{ k: 'reason', label: o.reason === true ? 'Reason' : o.reason, type: 'textarea', required: o.reasonRequired !== false, span2: true, maxlength: 1000 }] : [], extra: o.body ? `<div class="notice full" style="grid-column:1/-1"><div><strong>${h(o.danger ? 'This cannot be undone' : 'Please confirm')}</strong><p>${h(o.body)}</p></div></div>` : '', onSubmit: o.onConfirm });

// A person picker: a search box over the staff list (the directory is large), holding the chosen person's id.
PL.staff = () => {
  const u = typeof __perfScope === 'function' ? __perfScope('users') : null;
  const EXT = /^(investee|applicant|limited partner)$/i; /* external accounts are never offered as an owner, approver or assignee */
  if (Array.isArray(u) && u.length) return u.filter((x) => !EXT.test(String(x.role || '')));
  const e = PL.res('staff', async () => { const r = await PL.http().get('/users?view=list'); const list = Array.isArray(r) ? r : (r && (r.data || r.users)) || []; return list.map((x) => ({ photoUrl: x.photoUrl || null, id: x.id, name: [x.firstName, x.lastName].filter(Boolean).join(' ') || x.email, email: x.email || null, department: x.userDepartment || (x.department && x.department.name) || null, role: x.departmentRole || null, roleName: (x.role && x.role.name) || (typeof x.role === 'string' ? x.role : '') || null })).filter((x) => !EXT.test(String(x.roleName || ''))); });
  e.silent = true;
  return e.state === 'ok' ? e.data : [];
};
PL.staffReady = () => { const u = typeof __perfScope === 'function' ? __perfScope('users') : null; if (Array.isArray(u) && u.length) return Promise.resolve(); PL.staff(); return (PL.cache.staff && PL.cache.staff.pending) || Promise.resolve(); };
PL.userName = (id) => { const u = PL.staff().find((x) => x.id === id); return u ? (u.name || PL.person(u)) : ''; };
PL.userField = (name, value, required) => `<input type="hidden" name="${h(name)}" value="${h(value || '')}"><div class="pl-userpick"><input type="search" data-user-for="${h(name)}" autocomplete="off" placeholder="Search people by name, department or email" value="${h(value ? PL.userName(value) : '')}"${required ? ' aria-required="true"' : ''}><div class="pl-userlist" hidden></div></div>`;
PL.wireUserFields = () => {
  document.querySelectorAll('.pl-userpick').forEach((box) => {
    const input = box.querySelector('input[type=search]'); const list = box.querySelector('.pl-userlist'); const hidden = box.previousElementSibling;
    const show = () => {
      const q = input.value.trim().toLowerCase();
      const pool = PL.formSpec && PL.formSpec.userPool; const hits = PL.staff().filter((u) => (!pool || pool.includes(u.id)) && (!q || `${u.name || ''} ${u.email || ''} ${u.department || ''}`.toLowerCase().includes(q))).slice(0, 12);
      if (!hits.length && PL.cache.staff && PL.cache.staff.state === 'loading') { list.innerHTML = '<div class="pl-empty">Loading people…</div>'; list.hidden = false; PL.staffReady().then(() => { if (document.activeElement === input) show(); }); return; }
      list.innerHTML = hits.length ? hits.map((u) => `<button type="button" data-uid="${h(u.id)}"><strong>${h(u.name || PL.person(u))}</strong><span>${h([u.role, u.department].filter(Boolean).join(' · '))}</span></button>`).join('') : '<div class="pl-empty">No one matches.</div>';
      list.hidden = false;
    };
    input.addEventListener('input', () => { hidden.value = ''; show(); });
    input.addEventListener('focus', show);
    list.addEventListener('click', (e) => { const b = e.target.closest('button[data-uid]'); if (!b) return; e.preventDefault(); hidden.value = b.dataset.uid; input.value = PL.userName(b.dataset.uid); list.hidden = true; });
  });
};

// ------------------------------------------------------------------------------------------------ events
/* PerfLive is ONE object on window, but this layer runs again on every mount of the Performance host and each earlier copy keeps its window listeners.
 * Every copy's dispatcher found the same PL.actions, so a toggle ran once per copy (two copies: it did nothing: TP2-D09). Only the newest copy answers. */
const __plGen = (window.__PL_GEN__ = (window.__PL_GEN__ || 0) + 1);
window.addEventListener('click', (ev) => {
  if (window.__PL_GEN__ !== __plGen) return;
  const t = ev.target && ev.target.closest && ev.target.closest('[data-pl]');
  if (!t) return;
  const fn = PL.actions[t.dataset.pl];
  if (!fn) return;
  ev.preventDefault(); ev.stopPropagation();
  if (PL.writeBlocked && PL.writeBlocked(t)) { t.remove(); toast('Not available', 'Your role cannot change this.'); return; }
  let r;
  try { r = fn(t, ev); } catch (e) {
    // A form opener reads its page's cached data synchronously; clicked while that data is being re-read (after a save or
    // a tab switch) it found null and threw before sending anything. Wait for the read, then open it once more.
    if (e instanceof TypeError) {
      setTimeout(() => { try { Promise.resolve(fn(t, ev)).catch((e2) => toast('Something went wrong', PL.msg(e2))); } catch (_) { toast('Still loading', 'This page is still reading its data. Try again in a moment.'); } }, 1200);
      return;
    }
    toast('Something went wrong', PL.msg(e)); return;
  }
  Promise.resolve(r).catch((e) => toast('Something went wrong', PL.msg(e)));
}, true);
let plTimer = null;
const plField = (t) => { const spec = t.dataset.plf; const box = t.closest('[data-pl-list]'); if (!box) return false; const u = PL.ui[box.dataset.plList]; if (!u) return false; if (spec === 'q') u.q = t.value; else if (spec === 'sort') { u.sort = t.value; const s = (PL.specs[box.dataset.plList].sorts || []).find((x) => x.k === t.value); if (s) u.dir = s.dir || 'desc'; } else if (spec === 'size') u.size = Number(t.value) || 25; else if (spec.startsWith('f:')) u.f[spec.slice(2)] = t.value; u.page = 1; return true; };
const plRedrawKeepingFocus = (t) => {
  const key = t.dataset.plf; const pos = t.selectionStart;
  PL.redraw();
  const el = document.querySelector(`[data-plf="${key}"]`); if (el && key === 'q') { el.focus(); try { el.setSelectionRange(pos, pos); } catch (_) { /* not a text control */ } }
};
document.addEventListener('input', (ev) => { const t = ev.target; if (!t || !t.dataset || t.dataset.plf !== 'q') return; if (!plField(t)) return; clearTimeout(plTimer); plTimer = setTimeout(() => plRedrawKeepingFocus(t), 200); }, true);
document.addEventListener('change', (ev) => { const t = ev.target; if (!t || !t.dataset || !t.dataset.plf || t.dataset.plf === 'q') return; if (plField(t)) PL.redraw(); }, true);

// ------------------------------------------------------------------------------------------------ the render layer
const __plPrevRender = render;
render = function () {
  const page = state.page;
  if (PL.pages[page]) {
    if (typeof renderNav === 'function') renderNav();
    const w = document.querySelector('#workspace');
    if (!w) return;
    let html;
    // a page this role does not reach says so instead of loading (live/02-access.js)
    try { html = (PL.pageGate && PL.pageGate(page)) || PL.pages[page](); } catch (e) { html = `<div class="page"><div class="notice pl-error"><div><strong>This page could not be drawn</strong><p>${h(PL.msg(e))}</p></div></div></div>`; if (window.console) console.error('[perf-live]', page, e); }
    // an identical draw is skipped: replacing the same markup would only make the page flash
    if (w.__plHtml !== html || w.__plPage !== page) { w.innerHTML = html; w.__plHtml = html; w.__plPage = page; }
    if (PL.wire[page] && !(PL.pageAllowed && !PL.pageAllowed(page))) { try { PL.wire[page](w); } catch (e) { if (window.console) console.error('[perf-live wire]', page, e); } }
    PL.shell();
    return;
  }
  const out = __plPrevRender.apply(this, arguments);
  requestAnimationFrame(PL.shell);
  return out;
};
window.render = render;

/** The module's own top bar carried typed-in figures and a demo person; show the signed-in person and real counts, or nothing. */
PL.shell = () => {
  try {
    const me = PL.me();
    const app = document.querySelector('#app'); if (!app) return;
    if (me.name) {
      const initials = me.name.split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase();
      app.querySelectorAll('.user-button .avatar, .profile-menu-avatar').forEach((e) => { e.textContent = initials; });
      app.querySelectorAll('.user-copy strong, .profile-menu-copy strong').forEach((e) => { e.textContent = me.name; });
      const role = app.querySelector('#userRoleCopy'); if (role) role.textContent = me.role || '';
    }
    // the approval inbox count sits on its sidebar entry (the module's own top bar, which carried an Approvals pill, is gone)
    const nav = app.querySelector('#nav [data-page="approvals"]');
    if (nav && typeof PL.pendingApprovals === 'function') { const n = PL.pendingApprovals(); let c = nav.querySelector('.nav-count'); if (n) { if (!c) { c = document.createElement('span'); c.className = 'nav-count'; nav.appendChild(c); } c.textContent = String(n); nav.title = `Approvals: ${n} item${n === 1 ? '' : 's'} waiting on you`; } else if (c) c.remove(); }
    const bell = app.querySelector('.notification-count'); if (bell) bell.hidden = true; // the host's own bell carries the real count
    if (PL.pruneNav) PL.pruneNav();
  } catch (_) { /* cosmetic */ }
};
/** The runtime's own decorators (V7 page meta, decision strip and command strip; V9 depth bar, card tools and ribbons;
 * V10 hero and "System & governance context" banner; the role-based stock profile photo) run from its render chain a few
 * frames after a legacy render — including the one its bootstrap does before this layer loads — and land on whatever
 * page is on screen by then, which is a live page. They carry typed-in figures ("78%", "Decision readiness 91%",
 * "Data freshness 8 min"), so they are stripped from live pages the moment they appear (a microtask, before paint). */
PL.LEGACY_DECOR = '.v10-hero,.v10-system-meta,.sig-depthbar,.sig-card-tool,.sig-insight-ribbon,.enterprise-page-meta-v7,.enterprise-decision-strip-v7,.enterprise-command-strip-v7';
PL.stripLegacy = () => {
  if (typeof state !== 'object' || !state || !PL.pages[state.page]) return;
  const w = document.querySelector('#workspace'); if (!w) return;
  w.querySelectorAll(PL.LEGACY_DECOR).forEach((n) => n.remove());
  // every modal and drawer got an object bar with a typed-in 'Data state: Current - 8 min', 'Scoped access', 'Matanho Capital'
  document.querySelectorAll('.modal-objectbar-v7,.drawer-objectbar-v7').forEach((n) => n.remove());
  if (document.querySelector('#app .user-button .avatar img.v5-headshot')) PL.shell();
  // write controls the role cannot use, including those in drawers and dialogs opened after the page drew
  if (PL.hideWrites) PL.hideWrites(document.querySelector('.performance-v22-root') || document);
};
// Ctrl/Cmd+K opened the runtime's own search, whose results are typed-in demo records. The app-level header's search
// box is the real one, so the shortcut goes there instead.
window.addEventListener('keydown', (ev) => {
  if (!(ev.ctrlKey || ev.metaKey) || String(ev.key).toLowerCase() !== 'k') return;
  const box = [...document.querySelectorAll('input[type="text"],input[type="search"],input:not([type])')].find((i) => !i.closest('.performance-v22-root') && /search/i.test(i.placeholder || '') && i.offsetParent !== null);
  ev.preventDefault(); ev.stopImmediatePropagation();
  if (box) { box.focus(); box.select && box.select(); }
}, true);
(() => {
  let queued = false;
  const mo = new MutationObserver(() => { if (queued) return; queued = true; Promise.resolve().then(() => { queued = false; PL.stripLegacy(); }); });
  mo.observe(document.querySelector('.performance-v22-root') || document.body, { childList: true, subtree: true });
})();

// ------------------------------------------------------------------------------------------------ tabs (switch in place, never navigate)
PL.tabState = {};
// a tab the role does not reach (live/02-access.js) is not offered, and a remembered one falls back to the page's default
PL.tab = (key, dflt) => { const t = PL.tabState[key] || dflt; return PL.tabAllowed && !PL.tabAllowed(key, t) ? dflt : t; };
PL.tabs = (key, dflt, list) => { list = PL.tabAllowed ? list.filter((t) => PL.tabAllowed(key, t[0])) : list; const cur = PL.tab(key, dflt); return `<div class="tabs" role="tablist" style="background:#fff;border:1px solid var(--line);border-radius:14px 14px 0 0;margin-bottom:12px">${list.map((t) => `<button class="tab${cur === t[0] ? ' active' : ''}" role="tab" aria-selected="${cur === t[0]}" data-pl="tab" data-key="${h(key)}" data-id="${h(t[0])}">${h(t[1])}</button>`).join('')}</div>`; };
PL.actions.tab = (el) => { PL.tabState[el.dataset.key] = el.dataset.id; PL.redraw(); };

// person pickers close when the user clicks elsewhere or presses Escape
document.addEventListener('click', (e) => { document.querySelectorAll('.pl-userpick').forEach((b) => { if (!b.contains(e.target)) { const l = b.querySelector('.pl-userlist'); if (l) l.hidden = true; } }); }, true);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') document.querySelectorAll('.pl-userlist').forEach((l) => { l.hidden = true; }); }, true);

// ------------------------------------------------------------------------------------------------ in-module links keep the address bar in step
PL.go = (page) => { if (!page) return; try { if (typeof closeOverlays === 'function') closeOverlays(); } catch (_) { /* n/a */ } state.page = page; if (typeof window.__PERFORMANCE_V22_NAV__ === 'function') { try { window.__PERFORMANCE_V22_NAV__(page); } catch (_) { /* the host may already be there */ } } render(); };
window.addEventListener('click', (ev) => {
  const el = ev.target && ev.target.closest && ev.target.closest('[data-page]');
  if (!el || el.closest('.sidebar, nav, #nav') || el.hasAttribute('data-action')) return;
  if (!el.closest('#workspace, .modal')) return;
  ev.preventDefault(); ev.stopPropagation(); PL.go(el.getAttribute('data-page'));
}, true);

/* The runtime's own top bar (search with typed-in demo results, "Demo role" switcher, fixed entity and FY lists, fake
 * bell count) has no place here: the host's shared header is the real one. CSS hides it; this makes it inert too, so it
 * cannot be focused, read by assistive tech, or used even if the stylesheet fails to load. Every event aimed at it is
 * swallowed before the runtime's own listeners (window capture runs first). */
PL.TOPBAR = '.performance-v22-root .topbar, #app > .topbar';
PL.lockTopbar = () => {
  document.querySelectorAll(PL.TOPBAR).forEach((bar) => {
    if (bar.dataset.plLocked === '1' && bar.hidden) return;
    bar.hidden = true; bar.setAttribute('inert', ''); bar.setAttribute('aria-hidden', 'true'); bar.style.setProperty('display', 'none', 'important');
    bar.querySelectorAll('button, select, input, a, [tabindex]').forEach((c) => { c.setAttribute('tabindex', '-1'); if ('disabled' in c) c.disabled = true; });
    bar.dataset.plLocked = '1';
  });
};
['click', 'mousedown', 'pointerdown', 'change', 'input', 'keydown', 'focusin', 'submit'].forEach((type) => window.addEventListener(type, (ev) => {
  const t = ev.target; if (!t || !t.closest || !t.closest(PL.TOPBAR)) return;
  ev.preventDefault(); ev.stopImmediatePropagation();
  if (type === 'focusin' && t.blur) t.blur();
}, true));
{ const plShellBase = PL.shell; PL.shell = (...args) => { const r = plShellBase(...args); try { PL.lockTopbar(); } catch (_) { /* cosmetic */ } return r; }; }
PL.lockTopbar();

/* W2: a plain table row used to fall through to the runtime's generic "Record detail" drawer, which showed the row text
 * again plus placeholder confidence/evidence tiles and a made-up trajectory chart. A row now opens its own record: the
 * row's View / Open / Preview / Details button when it has one; otherwise the click is a deliberate no-op. */
window.addEventListener('click', (ev) => {
  const t = ev.target; if (!t || !t.closest) return;
  const row = t.closest('#workspace tbody tr, .modal tbody tr'); if (!row) return;
  if (t.closest('label.pl-check')) { ev.stopImmediatePropagation(); return; } // a switch inside a row: its change event still fires, the row's generic drawer must not
  if (t.closest('[data-pl],[data-action],[data-page],button,a,input,select,textarea,label,[contenteditable="true"]')) return;
  if (row.hasAttribute('data-pl') || row.hasAttribute('data-action') || row.hasAttribute('data-page')) return;
  ev.stopImmediatePropagation(); ev.preventDefault();
  const open = [...row.querySelectorAll('button[data-pl]:not([disabled])')].find((b) => /^(view|open|preview|details?|review)\b/i.test(b.textContent.trim()));
  if (open) open.click();
}, true);

// ------------------------------------------------------------------------------------------------ rating scale (one shared read)
/* The rating scale is data (Settings > Rating scale, effective-dated). Every rating label, option list and range shown by this layer
 * reads it from GET /performance/settings/rating-scale through this one cache. Nothing here hard-codes a number of levels; while the
 * scale is loading (or the call failed) the helpers return empty values and callers show nothing rather than a guessed scale. */
PL.scaleLoad = () => PL.res('rating-scale', () => PL.get('/performance/settings/rating-scale'));
PL.scaleLevelsOf = (scale) => (scale && Array.isArray(scale.levels) ? scale.levels.slice().sort((a, b) => Number(a.value) - Number(b.value)) : []);
PL.scaleLevels = () => { const e = PL.scaleLoad(); return e.state === 'ok' ? PL.scaleLevelsOf(e.data) : []; };
PL.scaleLevel = (v, scale) => (scale ? PL.scaleLevelsOf(scale) : PL.scaleLevels()).find((l) => Number(l.value) === Number(v)) || null;
PL.scaleText = (v, scale) => { const l = PL.scaleLevel(v, scale); return l ? l.description : (v == null ? '' : String(v)); };
PL.scaleRange = (scale) => { const l = scale ? PL.scaleLevelsOf(scale) : PL.scaleLevels(); return l.length ? `${l[0].value}–${l[l.length - 1].value}` : ''; };
PL.scaleName = (scale) => { const l = scale ? PL.scaleLevelsOf(scale) : PL.scaleLevels(); return l.length ? `${l[0].value}-${l[l.length - 1].value} Scale` : ''; };
PL.scaleBands = { above_beyond: 'Above target, beyond variance', above_within: 'Above target, within variance', met: 'Met target', below_within: 'Below target, within variance', below_beyond: 'Below target, beyond variance', nothing: 'Nothing accomplished' };
/* Option lists for the review, KPI-evaluation and dispute forms (read on every use, so they follow the scale in force). */
Object.defineProperty(PL, 'RV_RATING', { configurable: true, get: () => PL.scaleLevels().map((l) => ({ value: String(l.value), label: `${l.value} · ${l.description}` })) });
Object.defineProperty(PL, 'KE_RATINGS', { configurable: true, get: () => PL.scaleLevels().map((l) => [Number(l.value), l.description]) });
