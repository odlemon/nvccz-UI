/* Scorecards (S2) 2/5: Submit for approval (Owner -> HR/M&E -> Executive), the approver's view, publication history and corrections.
 * Replaces the old sc-finalize (lock) and sc-publish (publish to employee) flows: one governed path, the server decides every step. */
const SC2P = PL.sc2;
SC2P.STEP_LABEL = { OWNER: 'Owner', HR_ME: 'HR/M&E', EXECUTIVE: 'Executive' };
SC2P.STEP_STATE = { WAITING: 'Waiting', PENDING: 'Pending', APPROVED: 'Approved', REJECTED: 'Rejected', SKIPPED: 'Skipped' };
SC2P.FIELD = { ACTUAL: 'Actual value', TARGET: 'Target', EVIDENCE: 'Evidence', APPROVAL_STATE: 'Approval state', SCORE_OVERRIDE: 'Score override' };
SC2P.fmtVal = (v) => (v == null || v === '' ? '—' : (Number.isFinite(Number(v)) ? PL.num(v, 2) : String(v)));
SC2P.steps = (steps) => `<div class="sc2-steps">${(steps || []).map((s) => `<div class="sc2-step ${String(s.state || '').toLowerCase()}"><b>${h(s.no || '')}</b><div><strong>${h(s.label || SC2P.STEP_LABEL[s.key] || s.key)}</strong><span>${h(SC2P.STEP_STATE[s.state] || PL.label(s.state))}${s.decidedBy ? ` · ${h(SC2P.who(s.decidedBy))}` : ''}${s.decidedAt ? ` · ${h(PL.fmtDate(s.decidedAt))}` : ''}</span>${s.reason ? `<em>${h(s.reason)}</em>` : ''}</div></div>`).join('')}</div>`;

// ------------------------------------------------------------------------------------------------ Submit for approval
SC2P.checklist = (pf, m, changes) => {
  const bad = new Set(((pf && pf.violations) || []).map((v) => v.rule));
  const rules = (m && m.controls && m.controls.rules) || {};
  const row = (ok, txt) => `<div class="sc83-check${ok ? '' : ' sc2-viol'}"><i>${ok ? '✓' : '!'}</i>${h(txt)}</div>`;
  const noRationale = (changes || []).filter((c) => !String(c.rationale || '').trim()).length;
  const lines = [
    row(!bad.has('WEIGHTS_100'), 'Weight validation passed'),
    row(!bad.has('EVIDENCE_THRESHOLD'), 'Evidence threshold passed'),
    row(!bad.has('DUAL_APPROVAL'), 'Manual overrides have a second approver'),
    row(!bad.has('ACTION_PLAN'), 'At-risk perspectives have an action plan'),
    row(!bad.has('CYCLE_LOCK'), 'Cycle is open for governed updates'),
    row(noRationale === 0, noRationale ? `${noRationale} draft change${noRationale === 1 ? ' has' : 's have'} no rationale` : 'All selected changes have rationale'),
    row(true, 'Publication audit log enabled'),
  ];
  if (bad.has('CONTRACT_UNSIGNED')) lines.push(row(false, 'The contract behind this scorecard is not signed'));
  void rules; return `<div class="sc83-checklist" style="margin-top:12px">${lines.join('')}</div>`;
};
SC2P.submitBody = (m, pf, changes, note) => {
  const vs = (pf && pf.violations) || [];
  const dn = m && m.draftChanges ? m.draftChanges.count : (changes || []).length;
  const cov = m && m.evidence && m.evidence.coverage != null ? `${PL.num(m.evidence.coverage, 1)}%${m.evidence.threshold != null ? ` (minimum ${m.evidence.threshold}%)` : ''}` : '—';
  const role = (m && m.controls && m.controls.executiveRole) || 'Executive';
  const wf = `Owner → HR/M&E → ${role === 'CEO' ? 'Executive (CEO)' : role}`;
  return `${vs.length ? `<div class="sc2-block notice pl-error" role="alert"><div><strong>This scorecard cannot be submitted yet (${vs.length} control${vs.length === 1 ? '' : 's'} not met)</strong>${SC2.violations(vs)}</div></div>` : ''}<div class="sc83-modal-grid"><div class="sc83-field"><label>Workflow</label><input value="${h(wf)}" disabled></div><div class="sc83-field"><label>Effective cycle</label><input value="${h((m && m.period && m.period.label) || '')}" disabled></div><div class="sc83-field"><label>Draft changes</label><input value="${dn} controlled change${dn === 1 ? '' : 's'}" disabled></div><div class="sc83-field"><label>Evidence completeness</label><input value="${h(cov)}" disabled></div><div class="sc83-field full"><label>Submission note</label><textarea name="note" maxlength="1000" placeholder="Summarize key changes, risks and decisions required.">${h(note || '')}</textarea></div></div>${SC2P.checklist(pf, m, changes)}`;
};
SC2P.submitFoot = (blocked) => `<button type="button" data-pl="sc2-close">Cancel</button><button type="button" class="primary" data-pl="sc2-submit"${blocked ? ' disabled title="Fix the listed controls first"' : ''}>Submit for approval</button>`;
SC2P.loadCard = async (ctx) => {
  const q = SC2.cardQs(ctx);
  const [m, pf, ch] = await Promise.all([
    PL.get(`${SC2.base}/matrix${q}`),
    PL.get(`${SC2.base}/preflight${q}`).catch((e) => ({ ok: false, error: PL.msg(e), violations: [] })),
    PL.get(`${SC2.base}/changes${q}`).catch(() => ({ changes: [] })),
  ]);
  return { m, pf, changes: (ch && ch.changes) || [] };
};
const SC2_submitOpen = async () => {
  const ctx = SC2.ctx();
  if (!SC2.hasCard(ctx)) { toast('No scorecard selected', 'Choose a department or an employee first.'); return; }
  const el = SC2.open({ id: 'submit', title: 'Submit scorecard for approval', sub: '', body: `<div class="sc83-modal-grid">${SC2.skel(4, 56)}<div class="sc2-skel" style="grid-column:1/-1;height:96px"></div></div><div class="sc2-skel" style="height:120px;margin-top:12px"></div>`, foot: '<button type="button" data-pl="sc2-close">Cancel</button>' });
  el.__ctx = ctx;
  try {
    const { m, pf, changes } = await SC2P.loadCard(ctx);
    if (!el.isConnected) return;
    el.__m = m; ctx.period = ctx.period || (m.period && m.period.key) || ''; ctx.periodLabel = m.period && m.period.label;
    const sub = `${(m.entity && m.entity.name) || m.title || ''} · ${(m.period && m.period.label) || ''}`;
    const st = m.publication && m.publication.state;
    if (st === 'SUBMITTED') {
      SC2.fill(el, { sub, body: `<div class="sc2-block notice"><div><strong>Already submitted for approval</strong><p>This scorecard is in the approval workflow. It cannot be submitted again.</p></div></div>${SC2P.steps(m.publication.steps)}`, foot: `<button type="button" data-pl="sc2-close">Close</button>${m.permissions && m.permissions.canApprove ? `<button type="button" class="primary" data-pl="sc2-approval" data-record="${h(m.record && m.record.id)}">Review approval</button>` : ''}` });
      return;
    }
    if (st === 'PUBLISHED') {
      SC2.fill(el, { sub, body: `<div class="sc2-block notice"><div><strong>Published${m.publication.publishedVersion ? ` as version ${h(m.publication.publishedVersion)}` : ''}</strong><p>A published scorecard cannot be edited. Start a correction to change it: the earlier version stays on record.</p></div></div>${SC2P.steps(m.publication.steps)}`, foot: `<button type="button" data-pl="sc2-close">Close</button>${m.permissions && m.permissions.canSubmit ? '<button type="button" class="primary" data-pl="sc2-correction">Start a correction</button>' : ''}` });
      return;
    }
    const can = !m.permissions || m.permissions.canSubmit !== false;
    const blocked = !can || ((pf && pf.violations) || []).length > 0;
    const head = can ? '' : '<div class="sc2-block notice pl-error" role="alert"><div><strong>You cannot submit this scorecard</strong><p>Only its owner, the manager of the card, HR/M&amp;E and executives can submit it.</p></div></div>';
    SC2.fill(el, { sub, body: head + SC2P.submitBody(m, pf, changes, ''), foot: SC2P.submitFoot(blocked) });
    if (pf && pf.error) SC2.err(el, pf.error, 'The controls could not be checked');
  } catch (e) {
    if (el.isConnected) SC2.fill(el, { body: `<div class="notice pl-error" role="alert"><div><strong>The scorecard could not be read</strong><p>${h(PL.msg(e))}</p></div></div>` });
  }
};
PL.actions['sc-finalize'] = SC2_submitOpen;
PL.actions['sc-publish'] = SC2_submitOpen;
PL.actions['sc2-submit'] = (el) => SC2.busy(el, async () => {
  const ov = el.closest('.sc2-overlay'); const root = el.closest('.sc83-modal'); const ctx = ov.__ctx; const note = (root.querySelector('[name="note"]') || {}).value || '';
  SC2.clearErr(root);
  try { await PL.post(`${SC2.base}/submit`, { scorecardKey: ctx.scorecardKey, period: ctx.period || undefined, note: note.trim() || undefined }); } catch (e) {
    const vs = (e && e.response && e.response.violations) || [];
    if (e && e.status === 422 && vs.length) { const m = ov.__m; SC2.fill(ov, { body: SC2P.submitBody(m, { violations: vs }, [], note), foot: SC2P.submitFoot(true) }); return; }
    SC2.err(root, e, 'Not submitted'); return;
  }
  SC2.close(); toast('Submitted for approval', 'Approval workflow started: Owner → HR/M&E → Executive.');
  await SC2.changed();
});
PL.actions['sc2-correction'] = (el) => {
  const ov = el.closest('.sc2-overlay'); const ctx = ov.__ctx;
  SC2.fill(ov, { body: `<div class="sc83-modal-grid"><div class="sc83-field full"><label>Reason for the correction (required)</label><textarea name="reason" maxlength="1000" placeholder="What is wrong in the published scorecard and why it must change."></textarea></div></div>`, foot: '<button type="button" data-pl="sc2-close">Cancel</button><button type="button" class="primary" data-pl="sc2-correction-go">Start correction</button>' });
  void ctx;
};
PL.actions['sc2-correction-go'] = (el) => SC2.busy(el, async () => {
  const ov = el.closest('.sc2-overlay'); const root = el.closest('.sc83-modal'); const ctx = ov.__ctx; const reason = String((root.querySelector('[name="reason"]') || {}).value || '').trim();
  SC2.clearErr(root);
  if (reason.length < 5) { SC2.err(root, 'Give the reason for the correction (at least 5 characters).'); return; }
  try { await PL.post(`${SC2.base}/versions`, { scorecardKey: ctx.scorecardKey, period: ctx.period || undefined, reason }); } catch (e) { SC2.err(root, e, 'Correction not started'); return; }
  SC2.close(); toast('Correction started', 'The scorecard is a draft again. Earlier versions stay on record.');
  await SC2.changed();
});

// ------------------------------------------------------------------------------------------------ the approver's view
SC2P.changesTable = (rows) => rows.length ? `<div class="sc82-table-wrap"><table class="sc82-table sc2-table"><thead><tr><th>KPI</th><th>Field</th><th>Before</th><th>After</th><th>Rationale</th><th>By</th></tr></thead><tbody>${rows.map((c) => `<tr style="cursor:default"><td><strong>${h(c.goalName || '—')}</strong></td><td>${h(SC2P.FIELD[c.field] || PL.label(c.field))}</td><td>${h(SC2P.fmtVal(c.oldValue))}</td><td><strong>${h(SC2P.fmtVal(c.newValue))}</strong></td><td>${h(c.rationale || '—')}</td><td>${h(SC2P.who(c.createdBy) || '—')}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted" style="margin:0">No KPI value changes were drafted. The scorecard is submitted as it stands.</p>';
SC2P.scoreBox = (s) => {
  const b = (s && s.before) || {}; const a = (s && s.after) || {};
  const d = b.pct != null && a.pct != null ? a.pct - b.pct : null;
  return `<div class="sc2-score"><div><span>Before</span><strong>${h(b.pct == null ? '—' : PL.num(b.pct, 1) + '%')}</strong><small>${h(b.rating == null ? '' : 'Rating ' + PL.num(b.rating, 2))}</small></div><b>→</b><div><span>After</span><strong>${h(a.pct == null ? '—' : PL.num(a.pct, 1) + '%')}</strong><small>${h(a.rating == null ? '' : 'Rating ' + PL.num(a.rating, 2))}</small></div><div class="sc2-delta ${d == null ? '' : d >= 0 ? 'up' : 'down'}"><span>Change</span><strong>${d == null ? '—' : (d >= 0 ? '+' : '') + PL.num(d, 1) + ' pts'}</strong></div></div>`;
};
SC2P.history = (rows) => rows.length ? `<div class="sc83-activity">${rows.map((r) => `<div class="sc83-activity-row"><span>${h(PL.fmtDateTime(r.at))}</span><span><strong>${h(r.event || '')}</strong>${r.detail ? `<br>${h(r.detail)}` : ''}</span><span>${h(r.actor && r.actor.name ? r.actor.name : (typeof r.actor === 'string' ? r.actor : 'System'))}</span></div>`).join('')}</div>` : '<p class="muted" style="margin:0">No history yet.</p>';
PL.actions['sc2-approval'] = async (el) => {
  const recordId = el.dataset.record; if (!recordId) { toast('Nothing to review', 'This scorecard has no submission yet.'); return; }
  const o = SC2.open({ id: 'approval', xl: true, title: 'Approve scorecard', sub: '', body: `<div class="sc2-skel" style="height:64px"></div><div class="sc83-modal-grid" style="margin-top:12px"><div class="sc2-skel" style="height:190px"></div><div class="sc2-skel" style="height:190px"></div></div><div class="sc2-skel" style="height:120px;margin-top:12px"></div>`, foot: '<button type="button" data-pl="sc2-close">Close</button>' });
  try {
    const d = await PL.get(`${SC2.base}/approvals/${encodeURIComponent(recordId)}`);
    if (!o.isConnected) return;
    o.__rec = recordId; o.__d = d;
    const cd = d.canDecide || {}; const vs = d.violations || [];
    const body = `${SC2P.steps(d.steps)}<div class="sc83-modal-grid" style="margin-top:12px"><section class="sc82-card"><div class="sc82-card-head"><div><h3>What changed</h3><p>Draft changes frozen at submission.</p></div></div><div class="sc82-card-body">${SC2P.changesTable(d.changes || [])}</div></section><section class="sc82-card"><div class="sc82-card-head"><div><h3>Score before and after</h3><p>Weighted score with these changes applied.</p></div></div><div class="sc82-card-body">${SC2P.scoreBox(d.score)}<h4 class="sc2-h4">Publication checks</h4>${vs.length ? SC2.violations(vs) : '<div class="sc83-checklist"><div class="sc83-check"><i>✓</i>All publication controls pass.</div></div>'}</div></section></div><section class="sc82-card" style="margin-top:12px"><div class="sc82-card-head"><h3>History</h3></div><div class="sc82-card-body">${SC2P.history(d.history || [])}</div></section>${cd.ok ? `<div class="sc83-field" style="margin-top:12px"><label>Decision note (required to reject)</label><textarea name="reason" maxlength="1000" placeholder="Why you approve or reject this scorecard."></textarea></div>` : `<div class="sc2-block notice" style="margin-top:12px"><div><strong>${h(cd.reason || 'It is not your turn to decide on this scorecard.')}</strong></div></div>`}`;
    const foot = cd.ok ? `<button type="button" data-pl="sc2-close">Close</button><button type="button" class="danger" data-pl="sc2-decide" data-decision="REJECT" data-approval="${h(cd.approvalId)}">Reject</button><button type="button" class="primary" data-pl="sc2-decide" data-decision="APPROVE" data-approval="${h(cd.approvalId)}">Approve</button>` : '<button type="button" data-pl="sc2-close">Close</button>';
    SC2.fill(o, { sub: `${d.title || ''} · ${d.period || ''}`, body, foot });
  } catch (e) { if (o.isConnected) SC2.fill(o, { body: `<div class="notice pl-error" role="alert"><div><strong>The approval could not be read</strong><p>${h(PL.msg(e))}</p></div></div>` }); }
};
PL.actions['sc2-decide'] = (el) => SC2.busy(el, async () => {
  const root = el.closest('.sc83-modal'); const decision = el.dataset.decision; const reason = String((root.querySelector('[name="reason"]') || {}).value || '').trim();
  SC2.clearErr(root);
  if (decision === 'REJECT' && !reason) { SC2.err(root, 'Give a reason before rejecting: the submitter sees it.', 'Reason required'); const t = root.querySelector('[name="reason"]'); if (t) t.focus(); return; }
  let r;
  try { r = await PL.post(`${SC2.base}/approvals/${encodeURIComponent(el.dataset.approval)}/decision`, { decision, reason: reason || undefined }); } catch (e) { SC2.err(root, e, decision === 'APPROVE' ? 'Not approved' : 'Not rejected'); return; }
  const pub = r && r.publication; SC2.close();
  if (decision === 'REJECT') toast('Scorecard rejected', 'It is back to draft with your reason.');
  else toast(pub && pub.state === 'PUBLISHED' ? 'Scorecard published' : 'Approved', pub && pub.state === 'PUBLISHED' ? `Published as version ${pub.publishedVersion || 1}. The people concerned were notified.` : 'The next approver was notified.');
  await SC2.changed();
});

// ------------------------------------------------------------------------------------------------ history and versions
PL.actions['sc-history'] = async () => {
  const ctx = SC2.ctx(); if (!SC2.hasCard(ctx)) return;
  const o = SC2.open({ id: 'history', xl: true, title: 'Publication history', sub: '', body: SC2.skel(3, 70), foot: '<button type="button" data-pl="sc2-close">Close</button>' });
  o.__ctx = ctx;
  try {
    const q = SC2.cardQs(ctx);
    const m = await PL.get(`${SC2.base}/matrix${q}`); const vers = await PL.get(`${SC2.base}/versions${q}`);
    let hist = []; if (m.record && m.record.id && m.publication.state !== 'NOT_STARTED' && m.publication.state !== 'DRAFT') { try { hist = (await PL.get(`${SC2.base}/approvals/${encodeURIComponent(m.record.id)}`)).history || []; } catch (_) { hist = []; } }
    if (!o.isConnected) return; ctx.period = ctx.period || m.period.key;
    const vt = (vers || []).length ? `<div class="sc82-table-wrap"><table class="sc82-table"><thead><tr><th>Version</th><th>Kind</th><th>Reason</th><th>Published by</th><th>Published</th><th>Integrity</th></tr></thead><tbody>${vers.map((v) => `<tr style="cursor:default"><td><strong>v${h(v.versionNo)}</strong></td><td>${h(PL.label(v.kind))}</td><td>${h(v.reason || '—')}</td><td>${h(SC2P.who(v.publishedBy))}</td><td>${h(PL.fmtDate(v.publishedAt))}</td><td><span title="${h(v.sha256 || '')}">${v.verified ? 'Verified' : 'Check failed'} · ${h(String(v.sha256 || '').slice(0, 8))}</span></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted" style="margin:0">Nothing has been published for this period yet.</p>';
    SC2.fill(o, { sub: `${(m.entity && m.entity.name) || m.title} · ${m.period.label}`, body: `<div style="margin-bottom:12px">${SC2.stateChip(m.publication.state)}</div>${SC2P.steps(m.publication.steps)}<section class="sc82-card" style="margin-top:12px"><div class="sc82-card-head"><h3>Published versions</h3></div><div class="sc82-card-body">${vt}</div></section><section class="sc82-card" style="margin-top:12px"><div class="sc82-card-head"><h3>Approval history</h3></div><div class="sc82-card-body">${SC2P.history(hist)}</div></section>` });
  } catch (e) { if (o.isConnected) SC2.fill(o, { body: `<div class="notice pl-error" role="alert"><div><strong>The history could not be read</strong><p>${h(PL.msg(e))}</p></div></div>` }); }
};

// ------------------------------------------------------------------------------------------------ workflow strip on the Scorecards page
/* Shown only when there is something to say: submitted, published, a correction under way, or the last submission was rejected. */
SC2P.stripHtml = (m) => {
  const p = m && m.publication; if (!p) return '';
  const rejected = p.lastDecisionReason && (p.state === 'DRAFT' || p.state === 'NOT_STARTED');
  if (!['SUBMITTED', 'PUBLISHED', 'CORRECTION'].includes(p.state) && !rejected) return '';
  const pend = (p.steps || []).find((s) => s.state === 'PENDING');
  const msg = p.state === 'SUBMITTED' ? `Waiting for ${pend ? (pend.label || SC2P.STEP_LABEL[pend.key]) : 'approval'}` : p.state === 'PUBLISHED' ? `Version ${p.publishedVersion || ''} is live and cannot be edited` : p.state === 'CORRECTION' ? 'A correction is being prepared; earlier versions stay on record' : `Last submission rejected: ${p.lastDecisionReason}`;
  const mini = (p.steps || []).map((s) => `<span class="sc2-pip ${String(s.state || '').toLowerCase()}" title="${h((s.label || s.key) + ': ' + (SC2P.STEP_STATE[s.state] || s.state))}">${h(s.label || SC2P.STEP_LABEL[s.key] || s.key)}</span>`).join('');
  const rec = m.record && m.record.id;
  return `<div class="sc2-strip" id="sc2-strip" role="status">${SC2.stateChip(rejected ? 'DRAFT' : p.state)}<span class="sc2-strip-msg">${h(msg)}</span><span class="sc2-pips">${mini}</span><span class="sc2-strip-actions">${p.state === 'SUBMITTED' && rec && m.permissions && m.permissions.canApprove ? `<button class="sc83-tool primary" type="button" data-pl="sc2-approval" data-record="${h(rec)}">Review approval</button>` : ''}<button class="sc83-tool" type="button" data-pl="sc-history">History</button></span></div>`;
};
SC2P.mountStrip = (w) => {
  const root = w || document.querySelector('#workspace'); if (!root) return;
  const page = root.querySelector('.page'); if (!page) return;
  const ctx = SC2.ctx(); const old = root.querySelector('#sc2-strip');
  if (SC2.kpiActive && SC2.kpiActive()) { if (old) old.remove(); return; }
  if (!SC2.hasCard(ctx)) { if (old) old.remove(); return; }
  let m = SC2.pageMatrix(ctx);
  if (!m) {
    const key = `sc2:pub:${ctx.scorecardKey}:${ctx.period}`;
    const e = PL.res(key, () => PL.scReadMatrix(SC2.cardQs(ctx).replace(/^\?/, ''))); e.silent = true;
    if (e.state !== 'ok') { if (old) old.remove(); return; }
    m = e.data;
  }
  const html = SC2P.stripHtml(m);
  if (!html) { if (old) old.remove(); return; }
  const anchor = page.querySelector('.sc83-statusline') || page.querySelector('.sc83-functionbar') || page.querySelector('.page-head');
  if (!anchor) return;
  const host = anchor.closest('.page > *') || anchor; // the page's direct child that holds the anchor
  const tmp = document.createElement('div'); tmp.innerHTML = html; const node = tmp.firstElementChild;
  if (old) { if (old.outerHTML === node.outerHTML && old.previousElementSibling === host) return; old.remove(); }
  host.insertAdjacentElement('afterend', node);
};
{
  const prev = PL.wire.scorecards;
  PL.wire.scorecards = function (w) { if (typeof prev === 'function') prev.apply(this, arguments); try { SC2P.mountStrip(w); } catch (e) { if (window.console) console.error('[sc2 strip]', e); } };
  // the page redraws without rewriting identical markup, so the strip also follows the data it waits for
  window.addEventListener('perf:scorecard-changed', () => { const w = document.querySelector('#workspace'); if (w && state.page === 'scorecards') SC2P.mountStrip(w); });
}
