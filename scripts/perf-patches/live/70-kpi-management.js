/* KPI Management: shared definitions and helpers for the KPI registry (/performance/kpi-registry).
 * The page itself (toolbar, registry table, side cards, detail and monthly-series dialogs) is live/86-gk-management.js and the six-step
 * Create / Edit KPI page is live/87-gk-kpi-wizard.js: both are tabs/routes of Goals & KPIs (live/81-gk-core.js). What stays here is what other
 * files read: the label tables, the registry loader and the value formatters. */
PL.KP_STATUS = { draft: 'Draft', pending_approval: 'Pending approval', approved: 'Approved', rejected: 'Rejected', retired: 'Retired' };
PL.KP_METHOD = { manual: 'Manual', workflow: 'Workflow', integrated: 'Integrated', csv_upload: 'CSV upload', calculated: 'Calculated from child KPIs' };
PL.KP_FREQ = ['daily', 'weekly', 'monthly', 'quarterly', 'semiannual', 'annually'].map((v) => ({ value: v, label: v === 'semiannual' ? 'Semi-annual' : PL.label(v) }));
PL.KP_UNITS = [{ value: 'percent', label: 'Percentage (%)' }, { value: 'currency', label: 'Currency ($)' }, { value: 'number', label: 'Count' }, { value: 'days', label: 'Days' }, { value: 'hours', label: 'Hours' }, { value: 'score', label: 'Score (pts)' }];
PL.kpLoad = () => PL.res('kpis', async () => { const r = await PL.get('/performance/kpi-registry'); return { kpis: (r && r.kpis) || [], pillars: (r && r.pillars) || [], glAccounts: (r && r.glAccounts) || [] }; });
/** Where a KPI's progress posts in Accounting: the chosen GL account and side, or nothing. */
PL.kpGl = (k) => (k.accountNumber ? `${k.accountNumber}${k.accountName ? ' ' + k.accountName : ''} (${k.journalEntryType === 'Debit' ? 'Dr' : k.journalEntryType === 'Credit' ? 'Cr' : '?'})` : '');
PL.kp = (id) => { const e = PL.cache.kpis; return e && e.data ? e.data.kpis.find((k) => k.id === id) : null; };
PL.kpTone = (s) => (s === 'approved' ? 'green' : s === 'pending_approval' ? 'amber' : s === 'rejected' ? 'red' : '');
PL.kpTarget = (k) => (k.targetValue == null ? '—' : `${k.unitPosition === 'prefix' ? (k.unitSymbol || '') : ''}${PL.num(k.targetValue, 2)}${k.unitPosition !== 'prefix' && k.unitSymbol ? ' ' + k.unitSymbol : ''}`);
/** Monthly milestones typed as "2027-01=80, 2027-02=100" become { "2027-01": 80, ... }. */
PL.kpMonths = (txt) => { const out = {}; String(txt || '').split(/[,;\n]+/).map((x) => x.trim()).filter(Boolean).forEach((x) => { const m = /^(\d{4}-\d{2})\s*[=:]\s*(-?[\d.]+)$/.exec(x); if (m) out[m[1]] = Number(m[2]); else out[x] = NaN; }); return out; };
PL.kpMonthsText = (o) => (o && typeof o === 'object' ? Object.entries(o).map(([k, v]) => `${k}=${v}`).join(', ') : '');

/* The old stand-alone page is a tab of Goals & KPIs now; anything that still calls the old entry points lands there. */
PL.kpBody = () => (typeof PL.gkManagement === 'function' ? PL.gkManagement() : '');
PL.actions['kp-export'] = () => { if (PL.gkExport && PL.gkExport.run) PL.gkExport.run('csv'); };
