/* Access: what the signed-in person may see and do, from the server (GET /performance/access/me — the same role grants and
 * data scope every endpoint enforces). The sidebar lists only the pages the role reaches; a page it does not reach says so
 * instead of loading; write controls appear only where the role can change records. The server decides all of it — this
 * keeps the screens from offering what would then be refused. Model: design-refs/performance-sweep/RBAC.md. */
PL.ACCESS_PAGES = {
  // page: [resource, minimum data scope] — null: any Performance user (their own inbox, their own timesheet)
  dashboard: ['dashboard'], approvals: null, timesheets: null,
  strategy: ['config'], themes: ['config', 'organization'], 
  // configuration readers above self scope, and department managers (the server gives them only their own unit)
  departments: () => PL.scope() === 'department' || (PL.can('config') && PL.scope() === 'organization'),
  scorecards: ['scorecards'], bscPillars: ['bsc', 'department'], // D35: configuration pages are not for self scope

  objectives: ['goals'], tasks: ['goals'],
  kpiManagement: ['kpi', 'department'], kpiAnalytics: ['kpi', 'department'],
  contracts: ['contracts'], reviews: ['reviews'], corrective: ['corrective'], risks: ['risks'],
  performanceReports: ['analytics'], reports: ['analytics'], adHocReports: ['analytics'], scheduledReports: ['analytics'], reportHistory: ['analytics'],
  vault: ['documents'], alerts: ['alerts'], integrations: ['integration', 'department'], access: ['access', 'department'], settings: ['settings', 'department'], calendar: ['reviews'],
  // pages whose server rule is not one resource: a function of the access record, mirroring the route guard
  myPerformance: null, // everyone's own scorecards and progress
  kpiEvaluation: () => PL.canAny(['goals', 'reviews', 'scorecards']), // requireAnyPermission on /performance/kpi-evaluation
  bscDashboard: () => PL.canAny(['scorecards', 'goals', 'reviews']), // requireAnyPermission on /performance/bsc-dashboard
  bscExceptions: () => PL.canAny(['scorecards', 'goals', 'reviews']), // same routes (UAT PM-06-009)
  calibration: () => PL.isOrgOrAdmin(), // PerformanceCalibrationService.requireHr
  assurance: () => PL.isOrgOrAdmin() || PL.scope() === 'department', // trends refuse self scope; department scope sees its own scorecard
  dataImport: () => PL.isOrgOrAdmin(), // performanceImportRoutes gate
  goLive: () => PL.isOrgOrAdmin(), // performanceGoLiveRoutes hr guard (reads are open, but the page exists to decide)
};
PL.SCOPE_RANK = { self: 0, department: 1, organization: 2 };
PL.accessEntry = () => PL.res('access:me', async () => {
  // the host installs its HTTP bridge after the runtime mounts; wait for it rather than fail the first read
  for (let i = 0; i < 100 && !PL.http(); i++) await new Promise((r) => setTimeout(r, 100));
  return PL.get('/performance/access/me');
});
PL.acc = () => { const e = PL.cache['access:me']; return e && e.state === 'ok' ? e.data : null; };
PL.can = (res, level = 'view') => { const a = PL.acc(); const r = a && a.resources && a.resources[res]; return !!(r && (level === 'manage' ? r.manage : r.view)); };
/** The role can change records of this resource (the server still checks each record is within the caller's scope). */
PL.may = (res) => PL.can(res, 'manage');
PL.scope = () => (PL.acc() && PL.acc().scope) || 'self';
/** Someone with no Performance role (and not an administrator): they work in Tasks & Projects only, so the loaders for the rest of the module do not call it. */
PL.noPerfAccess = () => { const a = PL.acc(); return !!a && a.any === false && !a.isAdmin && !a.systemAdmin; };
PL.isOrg = () => PL.scope() === 'organization';
/** Same list as the server's canEditOrgRatingScale: settings are written by HR, the CEO and administrators only. */
PL.canWriteSettings = () => { const a = PL.acc(); if (a && (a.isAdmin || a.systemAdmin)) return true; const r = String((PL.me() && PL.me().role) || '').trim().toLowerCase(); return ['admin', 'system administrator', 'hr manager', 'hr officer', 'ceo', 'chief executive officer', 'head of hr'].includes(r) || /(^|[^a-z0-9])hr([^a-z0-9]|$)/.test(r); };
PL.isOrgOrAdmin = () => PL.isOrg() || !!(PL.acc() && PL.acc().isAdmin);
PL.canAny = (list) => list.some((r) => PL.can(r));
PL.pageAllowed = (page) => {
  // Tasks & Projects is open to every signed-in person (the server scopes what they see to their own tasks and projects).
  if (page === 'tasks') return true;
  const a = PL.acc();
  if (!a) return true; // not known yet (or could not be read): the server still refuses what the role lacks
  const rule = PL.ACCESS_PAGES[page];
  if (rule === undefined) return true;
  if (rule === null) return !!a.any;
  if (typeof rule === 'function') return !!a.any && !!rule(a);
  if (!PL.can(rule[0])) return false;
  return !rule[1] || PL.SCOPE_RANK[PL.scope()] >= PL.SCOPE_RANK[rule[1]];
};
/** Markup for a page the role cannot open, or '' when it can (while access is loading, the loading state). */
PL.pageGate = (page) => {
  const e = PL.accessEntry();
  if (e.state === 'loading' && page === 'objectives' && /^\/performance\/objectives\/?$/.test(location.pathname)) {
    /* Goals & KPIs keeps its heading, tabs and card while access loads, so the page does not jump when the data arrives. */
    const sk = (w, hh) => `<span style="display:block;width:${w}%;height:${hh}px;margin:12px 0;border-radius:4px;background:#eef0f5"></span>`;
    return `<div class="page gk-page" aria-busy="true"><div class="page-head gk-head"><div><div class="eyebrow">Performance Management</div><h1>Objectives & Key Results</h1><p>Align goals, track key results, analyze KPI performance and govern the KPI registry.</p></div></div><section class="card gk-card"><div class="tabs gk-tabs" role="tablist"><button class="tab active" type="button">Objectives &amp; Key Results</button><button class="tab" type="button">KPI Analytics</button><button class="tab" type="button">KPI Management</button></div><div class="gk-body" role="status" aria-label="Loading">${sk(100, 36)}${sk(100, 44)}${sk(100, 44)}${sk(100, 44)}</div></section></div>`;
  }
  if (e.state === 'loading') return `<div class="page">${PL.gate(e, { loading: 'Loading…' })}</div>`;
  if (PL.pageAllowed(page)) return '';
  return `<div class="page pl-noaccess"><div class="notice pl-state pl-noaccess" role="alert"><div><strong>You do not have access to this page</strong><p>Your role does not include it. Ask an administrator if you need it.</p></div></div></div>`;
};
/** Tabs that need more than the page does (key:tab -> rule). A tab the role does not reach is not offered. */
PL.TAB_RULES = {
  'scorecards:org': () => PL.isOrg(),
  'scorecards:board': () => PL.isOrg(),
  'scorecards:ceo': () => PL.isOrg() || String(PL.acc().roleCode || '').toUpperCase() === 'CEO',
  'scorecards:dept': () => PL.scope() !== 'self',
  'reports:compliance': () => PL.isOrg(),
  'alerts:audit': () => PL.isOrg(),
  'reviews:reports': () => PL.scope() !== 'self',
  'objectives:analytics': () => PL.scope() !== 'self' && PL.can('kpi'),
  'objectives:management': () => PL.scope() !== 'self' && PL.can('kpi'),
  'tasks:teams': () => true, // employees see their own team's summary (the server limits what is returned)
  'preports:studio': () => PL.may('analytics'),
  'assurance:trends': () => PL.isOrgOrAdmin() || PL.scope() === 'department',
  'assurance:fresh': () => PL.isOrgOrAdmin() || PL.scope() === 'department',
  'assurance:jobs': () => PL.isOrgOrAdmin(),
};
PL.tabAllowed = (key, id) => { const f = PL.TAB_RULES[`${key}:${id}`]; return !f || !PL.acc() || !!f(); };

/**
 * Write controls, by action id -> the resource the role must be able to change. Removed from the screen when it cannot
 * (the server refuses them anyway). Self-service actions are not listed: a self-assessment, one's own tasks and
 * timesheet, signing a contract one is named on. A function decides per control.
 */
PL.WRITE_ACTIONS = {
  goals: ['fpa-tm-new', 'fpa-dm-new', 'fpa-tm-toggle', 'fpa-dm-toggle', 'fpa-tm-del', 'fpa-dm-del', 'fpa-tr-claim', 'fpa-tr-decide', 'ob-new', 'ob-rollup', 'ob-edit', 'ob-status', 'ob-delete', 'pj-new', 'pj-delete', 'pj-edit', 'pj-status', 'pj-add', 'pj-remove'],
  kpi: ['kp-actual', 'kp-close-month', 'kp-new', 'kp-delete', 'kp-edit', 'kp-submit', 'kp-withdraw', 'kp-approve', 'kp-reject', 'kp-retire', 'kp-reinstate'],
  config: ['org-edit', 'theme-new', 'theme-edit', 'theme-archive', 'theme-restore', 'theme-goals', 'dept-new', 'dept-edit', 'sg-cycle', 'sg-cycle-new', 'sg-doc', 'sg-ass-new', 'sg-ass-edit', 'sg-ass-del', 'sg-decision-new', 'sg-decide', 'sg-review-new', 'sg-review-held', 'sg-review-close', 'sg-review-cancel'],
  bsc: ['pl-propose', 'pl-edit', 'pl-approve', 'pl-reject', 'pl-withdraw'],
  scorecards: ['sc-generate', 'sc-finalize', 'sc-publish', 'sc-rate', 'sc-rate-clear', 'lw-set', 'sc-save-draft', 'sc-edit', 'sc-edit-score', 'sc-discard', 'sc-sync'],
  contracts: ['ct-new', 'ct-amend', 'ct-close', 'ct-reopen', 'ct-obj-add', 'ct-obj-del', 'ct-obj-edit', 'ct-obj-weight', 'ct-budget', 'ct-summary', 'ct-tpl', 'ct-publish'],
  reviews: ['rv-meeting', 'rv-save-draft', 'rv-submit-cal', 'rv-request-signoff', 'rv-finalize-lock', 'rv-suggest', 'rv-send-back', 'cc-start', 'rv-new', 'rv-manager', 'rv-complete', 'rv-finalize', 'rv-cycle-new', 'rv-cycle-edit', 'rv-cycle-close', 'rv-cycle-open'],
  corrective: ['ca-new', 'ca-edit', 'ca-delete', 'ca-progress', 'ca-start', 'ca-block', 'ca-resume', 'ca-close', 'ca-reopen'],
  risks: ['rk-new', 'rk-edit', 'rk-delete', 'rk-move', 'rk-review', 'rk-t-new', 'rk-t-start', 'rk-t-done', 'rk-t-cancel', 'rk-t-del'],
  alerts: ['al-new', 'al-ack', 'al-esc', 'al-res', 'al-del', 'al-eval', 'al-rule-new', 'al-rule-edit', 'al-rule-del', 'al-rule-toggle'],
  documents: ['vt-new', 'vt-upload', 'vt-edit', 'vt-version', 'vt-submit', 'vt-approve', 'vt-reject', 'vt-archive', 'vt-delete', 'vt-save', 'vt-edit-open'],
  analytics: ['rp-new', 'rp-edit', 'rp-generate', 'rp-publish', 'rp-quick', 'rp-reinstate', 'rp-retire', 'rp-rundue', 'rp-schedule', 'rp-schedule-new', 'rp-stop', 'rs-save', 'rs-preview', 'rp-preview', 'cc-all', 'cc-attest', 'cc-test', 'cc-pack', 'ihr-pack'],
  integration: ['in-new', 'in-edit', 'in-remove', 'in-refresh', 'in-refresh-one', 'in-approve', 'in-overrides', 'gl-retry', 'gl-retry-all', 'cn-new', 'cn-remove', 'cn-sync', 'cn-run-one', 'cn-approve', 'cn-ep-edit', 'cn-ep-test', 'cn-ep-remove', 'cn-retry', 'cn-run-due', 'cn-override', 'rs-request', 'rs-decide'],
  settings: ['st-save', 'st-reset', 'ctx-edit', 'pol-change', 'pol-cancel', 'rs-add', 'rs-edit', 'rs-del'],
  access: ['ac-assign', 'ac-edit', 'st-perms', 'st-dup', 'st-del', 'st-role-new'],
};
PL.WRITE_ACTION_RES = {};
Object.entries(PL.WRITE_ACTIONS).forEach(([res, ids]) => ids.forEach((id) => { PL.WRITE_ACTION_RES[id] = res; }));
/** Per-control exceptions: the person a goal is assigned to records its progress (a self-service check-in). */
PL.WRITE_ALLOW = {
  // contract objective rule: PUT /performance/goals/:id (goals.manage) inside a contract the role can change
  'ct-rule': () => PL.may('contracts') && PL.may('goals'),
  // an executive may cascade goals under the strategy (goals.cascade) without changing other people's goals (goals.manage)
  'ob-new': () => PL.may('goals') || !!(PL.acc() && PL.acc().cascadeGoals),
  // strategy plan writes are organisation-wide executives only (planWrite orgOnly), on top of config.manage
  'sgp-add': () => PL.may('config') && PL.isOrg(), 'sgp-publish': () => PL.may('config') && PL.isOrg(), 'sgp-amend': () => PL.may('config') && PL.isOrg(), 'sgp-edit': () => PL.may('config') && PL.isOrg(),
  // compliance control owner: complianceOrg (analytics.manage, organisation scope)
  // G1-24: only the organisation scope creates a department (the server refuses a department head)
  'dept-new': () => PL.may('config') && PL.isOrgOrAdmin(),
  // D32: strategy cycles, themes, reviews, decisions and assumptions are changed by organisation-wide roles only
  'sg-cycle': () => PL.may('config') && PL.isOrgOrAdmin(), 'sg-cycle-new': () => PL.may('config') && PL.isOrgOrAdmin(), 'theme-new': () => PL.may('config') && PL.isOrgOrAdmin(), 'theme-edit': () => PL.may('config') && PL.isOrgOrAdmin(), 'theme-archive': () => PL.may('config') && PL.isOrgOrAdmin(), 'theme-restore': () => PL.may('config') && PL.isOrgOrAdmin(), 'theme-goals': () => PL.may('config') && PL.isOrgOrAdmin(),
  'sg-doc': () => PL.may('config') && PL.isOrgOrAdmin(), 'sg-ass-new': () => PL.may('config') && PL.isOrgOrAdmin(), 'sg-ass-edit': () => PL.may('config') && PL.isOrgOrAdmin(), 'sg-ass-del': () => PL.may('config') && PL.isOrgOrAdmin(), 'sg-decision-new': () => PL.may('config') && PL.isOrgOrAdmin(), 'sg-decide': () => PL.may('config') && PL.isOrgOrAdmin(), 'sg-review-new': () => PL.may('config') && PL.isOrgOrAdmin(), 'sg-review-held': () => PL.may('config') && PL.isOrgOrAdmin(), 'sg-review-close': () => PL.may('config') && PL.isOrgOrAdmin(), 'sg-review-cancel': () => PL.may('config') && PL.isOrgOrAdmin(),
  'cc-owner': () => PL.may('analytics') && PL.isOrg(),
  // rating disputes and calibration: HR only on the server
  'rv-calibrate': () => PL.isOrgOrAdmin() && PL.may('reviews'), 'rv-decide': () => PL.isOrgOrAdmin() && PL.may('reviews'),
  'ob-checkin': (el) => { if (PL.may('goals') || el.dataset.can === '1') return true; const g = PL.ob && PL.ob(el.dataset.id); return !!g && !!PL.me().id && (g.assignedToId === PL.me().id || (g.assignedTo && g.assignedTo.id === PL.me().id)); },
  'rv-cycle-new': () => PL.may('reviews') && PL.isOrg(), 'rv-cycle-edit': () => PL.may('reviews') && PL.isOrg(), 'rv-cycle-close': () => PL.may('reviews') && PL.isOrg(), 'rv-cycle-open': () => PL.may('reviews') && PL.isOrg(),
  'cc-all': () => PL.may('analytics') && PL.isOrg(), 'cc-attest': () => PL.may('analytics') && PL.isOrg(), 'cc-test': () => PL.may('analytics') && PL.isOrg(),
  // every settings write is limited to HR, the CEO and system administrators on the server (performanceSettingsRoutes router guard),
  // even though department-manager roles still carry the general settings.manage grant in role data (G2)
  'st-save': () => PL.may('settings') && PL.canWriteSettings(), 'st-reset': () => PL.may('settings') && PL.canWriteSettings(),
  'ctx-edit': () => PL.may('settings') && PL.canWriteSettings(), 'pol-change': () => PL.may('settings') && PL.canWriteSettings(), 'pol-cancel': () => PL.may('settings') && PL.canWriteSettings(),
  'rs-add': () => PL.may('settings') && PL.canWriteSettings(), 'rs-edit': () => PL.may('settings') && PL.canWriteSettings(), 'rs-del': () => PL.may('settings') && PL.canWriteSettings(),
  // server: integration.manage / settings.manage behind the assurance freshness controls
  'as-sync': () => PL.may('integration'),
  // source mappings are system-administrator only on the server (systemAdminOnly), whatever integration grant a role holds
  'in-new': () => PL.may('integration') && !!PL.acc().systemAdmin, 'in-edit': () => PL.may('integration') && !!PL.acc().systemAdmin, 'in-remove': () => PL.may('integration') && !!PL.acc().systemAdmin,
  // N4: restore is shown only when the server's own canGovernValues (returned on the lineage as canRestore) allows this user
  'cn-restore': (el) => el.dataset.can === '1',
  // D-P10b: a department manager (KPI manage) overrides a source-fed KPI of their own department; the server enforces the scope
  'cn-override': () => PL.may('integration') || PL.may('kpi'),
  'cn-new': () => PL.may('integration') && (!!PL.acc().systemAdmin || /executive|ceo|chief/i.test(String(PL.acc().role || ''))), 'cn-ep-edit': () => PL.may('integration') && !!PL.acc().systemAdmin, 'cn-ep-test': () => PL.may('integration') && !!PL.acc().systemAdmin, 'cn-ep-remove': () => PL.may('integration') && !!PL.acc().systemAdmin, 'cn-remove': () => PL.may('integration') && !!PL.acc().systemAdmin, 'as-stale': () => PL.may('settings'), 'as-esc-days': () => PL.may('settings'),
};
/** Organisation scope with no manage grant and not a module admin (the board): reads everything, the server refuses every
 * Performance write except self-service (performanceModuleAccessGuard.denyReadOnlyOrganisationWrites). */
PL.orgReadOnly = () => { const a = PL.acc(); if (!a || a.isAdmin || a.scope !== 'organization') return false; return !Object.values(a.resources || {}).some((r) => r && r.manage); };
// writes that organisation scope alone would otherwise unlock on the server, removed for a read-only organisation role
['imp-preview', 'imp-revalidate', 'imp-legacy', 'imp-commit', 'gl-new', 'gl-edit', 'gl-approve', 'gl-exception', 'gl-signoff', 'cal-rule',
  'as-dept-note', 'as-dept-sign', 'as-run-esc', 'as-ret-approve', 'as-ret-archive', 'rv-src-exception',
  'ke-new', 'ke-line', 'ke-actual', 'ke-evidence', 'ke-propose', 'ke-validate', 'ke-rate', 'ke-submit', 'ke-lock'].forEach((id) => {
  const prev = PL.WRITE_ALLOW[id];
  PL.WRITE_ALLOW[id] = (el) => !PL.orgReadOnly() && (!prev || prev(el));
});
/** True when the control's write is one this role cannot make: the click handler refuses it, so a stale or programmatic click opens no dialog. */
PL.writeBlocked = (el) => {
  if (!PL.acc() || !el || !el.dataset) return false;
  const id = el.dataset.pl; const allow = PL.WRITE_ALLOW[id]; const res = PL.WRITE_ACTION_RES[id];
  if (!allow && !res) return false;
  return allow ? !allow(el) : !PL.may(res);
};
PL.hideWrites = (root = document) => {
  if (!PL.acc()) return;
  root.querySelectorAll('[data-pl]').forEach((el) => {
    const id = el.dataset.pl;
    const allow = PL.WRITE_ALLOW[id];
    const res = PL.WRITE_ACTION_RES[id];
    if (!allow && !res) return;
    if (allow ? !allow(el) : !PL.may(res)) el.remove();
  });
};

/** The sidebar: only the pages this role reaches (the runtime marked the others "restricted"; they are removed). */
PL.pruneNav = () => {
  if (!PL.acc()) return;
  // The runtime's own sidebar click still asks its demo-role check (canPage -> pagePerm -> rolePerms[state.role]); a real
  // role whose code the client tier map does not know got "Access restricted" on Corrective, Vault, Reports, Alerts...
  // Grant that legacy check exactly the pages the server's access record allows.
  try {
    if (typeof rolePerms === 'object' && typeof pagePerm === 'object' && state.role) {
      const set = rolePerms[state.role] || (rolePerms[state.role] = new Set());
      Object.entries(pagePerm).forEach(([p, perm]) => { if (perm && PL.pageAllowed(p)) set.add(perm); });
    }
  } catch (_) { /* the live click path does not depend on it */ }
  const nav = document.querySelector('#nav'); if (!nav) return;
  nav.querySelectorAll('.nav-item[data-page]').forEach((b) => { if (PL.pageAllowed(b.dataset.page)) { b.classList.remove('locked'); b.title = b.title.replace(/ - restricted$/, ''); const al = b.getAttribute('aria-label'); if (al) b.setAttribute('aria-label', al.replace(/ - restricted$/, '')); } else b.remove(); });
  // a group heading with nothing under it goes too
  [...nav.children].forEach((el) => { if (!el.classList.contains('nav-group')) return; let n = el.nextElementSibling; if (!n || n.classList.contains('nav-group')) el.remove(); });
};
PL.accessEntry();
