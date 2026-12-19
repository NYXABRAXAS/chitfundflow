/* pm-pages.js — page controllers for the Prize Money (Policy 2027) module.
   Each HTML page sets <body data-page="..."> and this file renders it. */
(function () {
  var E = PolicyEngine, P = PM_POLICY, U = PMUI, esc = U.esc, inr = E.inr;
  var PAGE = document.body.getAttribute('data-page');
  var TITLES = {
    dashboard: 'Prize Money Dashboards', applications: 'Prize Money Applications', approvals: 'My Approval Queue', deviations: 'Deviation Register',
    calculators: 'Policy Calculators', forms: 'Forms & Document Generation', legal: 'Property Legal Verification', custody: 'Safe Custody Registers',
    expenses: 'Expense & Interest Waiver Approvals', config: 'Policy Configuration', gap: 'Policy Mapping & Gap Analysis', tests: 'Functional Test Suite'
  };
  var ctx = U.shell(TITLES[PAGE] || 'Prize Money', null);
  var ROLE = ctx.session.role, main = ctx.main;
  function kpi(l, v, cls) { return '<div class="stat-card"><div class="text-xs text-slate-500">' + esc(l) + '</div><div class="text-2xl font-bold ' + (cls || 'text-slate-800') + '">' + esc(v) + '</div></div>'; }
  function ref(t) { return '<span class="rule-ref">' + esc(t) + '</span>'; }
  function link(a) { return '<a class="text-blue-700 font-semibold hover:underline" href="pm-application.html?id=' + esc(a.id) + '">' + esc(a.id) + '</a>'; }
  function lakh(n) { return '₹' + (E.num(n) / 100000).toFixed(2) + ' L'; }
  function inRange(iso, from, to) { var d = (iso || '').slice(0, 10); return (!from || d >= from) && (!to || d <= to); }
  function uniq(arr) { return arr.filter(function (x, i) { return x && arr.indexOf(x) === i; }).sort(); }
  function opts(list, sel, all) { return (all ? '<option value="">' + esc(all) + '</option>' : '') + list.map(function (o) { return '<option' + (o === sel ? ' selected' : '') + '>' + esc(o) + '</option>'; }).join(''); }
  function bar(label, n, max, cls) { return '<div class="flex items-center gap-2 text-xs mb-1"><div class="w-32 shrink-0 truncate text-slate-600" title="' + esc(label) + '">' + esc(label) + '</div><div class="flex-1 min-w-[48px] bg-slate-100 rounded h-3"><div class="h-3 rounded ' + (cls || 'bg-blue-500') + '" style="width:' + (max ? Math.round(n / max * 100) : 0) + '%"></div></div><div class="w-8 shrink-0 text-right font-semibold">' + n + '</div></div>'; }
  function count(list, fn) { var m = {}; list.forEach(function (x) { var k = fn(x); if (k == null) return; (Array.isArray(k) ? k : [k]).forEach(function (kk) { m[kk] = (m[kk] || 0) + 1; }); }); return m; }
  function bars(m, cls) { var keys = Object.keys(m).sort(function (a, b) { return m[b] - m[a]; }); var max = Math.max.apply(null, keys.map(function (k) { return m[k]; }).concat([1])); return keys.map(function (k) { return bar(k, m[k], max, cls); }).join('') || '<div class="text-xs text-slate-400">No data</div>'; }
  function appCols(extra) {
    return [
      { key: 'id', label: 'Application', html: link, text: function (a) { return a.id; } },
      { key: 'name', label: 'Customer', text: function (a) { return a.customer.name; } },
      { key: 'branch', label: 'Branch', text: function (a) { return a.branch; } },
      { key: 'fl', label: 'Future Liability', text: function (a) { return inr(E.futureLiability(a)); }, sortVal: function (a) { return E.futureLiability(a); }, exportVal: function (a) { return E.futureLiability(a); } },
      { key: 'sec', label: 'Security', text: function (a) { return (a.securities || []).map(function (s) { return s.type; }).join(', '); } },
      { key: 'foir', label: 'FOIR', text: function (a) { var f = E.subscriberFoir(a); return f.pct == null ? '—' : f.pct + '% (' + f.band + ')'; }, sortVal: function (a) { return E.subscriberFoir(a).pct || 0; } },
      { key: 'status', label: 'Status', html: function (a) { return U.chip(a.approval.status); }, text: function (a) { return a.approval.status; } },
      { key: 'stage', label: 'Current stage', text: function (a) { return PMStore.stageLabel(a); } },
      { key: 'date', label: 'Applied', text: function (a) { return a.applicationDate; } }
    ].concat(extra || []);
  }

  var R = {};

  /* =================================================================== DASHBOARDS */
  R.dashboard = function () {
    var all = PMStore.all();
    var F = { branch: '', region: '', zone: '', status: '', from: '', to: '', q: '' }, TAB = location.hash.slice(1) || 'management';
    function filtered() {
      return all.filter(function (a) {
        if (F.branch && a.branch !== F.branch) return false; if (F.region && a.region !== F.region) return false; if (F.zone && a.zone !== F.zone) return false;
        if (F.status && a.approval.status !== F.status) return false; if (!inRange(a.applicationDate, F.from, F.to)) return false;
        if (F.q) { var s = F.q.toLowerCase(); if ((a.id + ' ' + a.customer.name + ' ' + a.chit.groupNo).toLowerCase().indexOf(s) === -1) return false; }
        return true;
      });
    }
    main.innerHTML = '<div class="card mb-4"><div class="grid grid-cols-2 md:grid-cols-7 gap-3 items-end">' +
      '<div><label class="form-label">Branch</label><select class="form-select" data-f="branch">' + opts(uniq(all.map(function (a) { return a.branch; })), '', 'All branches') + '</select></div>' +
      '<div><label class="form-label">Region</label><select class="form-select" data-f="region">' + opts(uniq(all.map(function (a) { return a.region; })), '', 'All regions') + '</select></div>' +
      '<div><label class="form-label">Zone</label><select class="form-select" data-f="zone">' + opts(uniq(all.map(function (a) { return a.zone; })), '', 'All zones') + '</select></div>' +
      '<div><label class="form-label">Status</label><select class="form-select" data-f="status">' + opts(['DRAFT', 'IN_APPROVAL', 'RETURNED', 'APPROVED', 'DISBURSED', 'REJECTED'], '', 'All statuses') + '</select></div>' +
      '<div><label class="form-label">From</label><input type="date" class="form-input" data-f="from"></div><div><label class="form-label">To</label><input type="date" class="form-input" data-f="to"></div>' +
      '<div><label class="form-label">Search</label><input class="form-input" data-f="q" placeholder="ID / name / chit"></div></div></div>' +
      '<div class="pm-tabs">' + [['management', 'Management'], ['credit', 'Credit'], ['branch', 'Branch'], ['deviation', 'Deviation']].map(function (t) { return '<button data-t="' + t[0] + '">' + t[1] + ' Dashboard</button>'; }).join('') + '</div><div class="card rounded-t-none" id="dash"></div>';
    main.querySelectorAll('[data-f]').forEach(function (el) { el.addEventListener(el.tagName === 'INPUT' && el.type !== 'date' ? 'input' : 'change', function () { F[el.getAttribute('data-f')] = el.value; draw(); }); });
    main.querySelectorAll('.pm-tabs button').forEach(function (b) { b.onclick = function () { TAB = b.getAttribute('data-t'); history.replaceState(null, '', '#' + TAB); draw(); }; });
    function draw() {
      main.querySelectorAll('.pm-tabs button').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-t') === TAB); });
      var list = filtered(), el = document.getElementById('dash');
      var flags = list.map(function (a) { return { a: a, f: E.pendingFlags(a) }; });
      var st = count(list, function (a) { return a.approval.status; });
      var tot = list.reduce(function (s, a) { return s + E.futureLiability(a); }, 0);
      var disb = list.filter(function (a) { return a.approval.status === 'DISBURSED'; });
      var devApps = list.filter(function (a) { return (a.deviations || []).some(function (d) { return d.active !== false; }); });
      if (TAB === 'management') {
        el.innerHTML = '<div class="grid grid-cols-2 md:grid-cols-6 gap-3 mb-5">' + kpi('Applications', list.length) + kpi('Total FL', lakh(tot)) + kpi('In approval', st.IN_APPROVAL || 0, 'text-blue-700') + kpi('Approved – pending disb.', st.APPROVED || 0, 'text-emerald-700') + kpi('Disbursed', disb.length, 'text-teal-700') + kpi('Rejected', st.REJECTED || 0, 'text-red-700') + '</div>' +
          '<div class="grid md:grid-cols-3 gap-5 mb-5"><div><div class="font-semibold text-sm mb-2">By status</div>' + bars(st) + '</div><div><div class="font-semibold text-sm mb-2">By security type</div>' + bars(count(list, function (a) { return (a.securities || []).map(function (s) { return s.type; }); }), 'bg-emerald-500') + '</div>' +
          '<div><div class="font-semibold text-sm mb-2">By DOA approver level (draft)</div>' + bars(count(list, function (a) { return E.routing(a).approverLevel; }), 'bg-orange-500') + '</div></div>' +
          '<div class="grid md:grid-cols-2 gap-5 mb-5"><div><div class="font-semibold text-sm mb-2">By zone</div>' + bars(count(list, function (a) { return a.zone; }), 'bg-indigo-500') + '</div><div><div class="font-semibold text-sm mb-2">Pending stage analysis</div>' +
          bars(count(flags, function (x) { var f = x.f, k = []; if (x.a.approval.status === 'DISBURSED' || x.a.approval.status === 'REJECTED') return null; if (f.kyc) k.push('KYC pending'); if (f.income) k.push('Income verification pending'); if (f.security) k.push('Security verification pending'); if (f.guarantor) k.push('Guarantor verification pending'); if (f.legal) k.push('Legal verification pending'); if (f.deviation) k.push('Deviation approval pending'); if (f.approval) k.push('DOA approval pending'); if (f.shortfall) k.push('Security shortfall'); if (x.a.approval.status === 'APPROVED') k.push('Disbursement pending'); return k; }), 'bg-amber-500') + '</div></div>' +
          '<div id="t1"></div>';
        U.table(document.getElementById('t1'), { rows: function () { return list; }, cols: appCols([{ key: 'zone', label: 'Zone', text: function (a) { return a.zone; } }, { key: 'lvl', label: 'Approver (draft)', text: function (a) { return E.routing(a).approverLevel; } }]), exportName: 'PM_Management', pageSize: 10 });
      } else if (TAB === 'credit') {
        var bandM = count(list, function (a) { return E.subscriberFoir(a).band || 'Not computed'; });
        el.innerHTML = '<div class="grid grid-cols-2 md:grid-cols-6 gap-3 mb-5">' + kpi('FOIR Band A', bandM.A || 0, 'text-green-700') + kpi('FOIR Band B', bandM.B || 0, 'text-amber-600') + kpi('FOIR Band C', bandM.C || 0, 'text-red-700') + kpi('PS blocked (>250%)', list.filter(function (a) { return E.subscriberFoir(a).psBlocked; }).length, 'text-red-700') +
          kpi('Security shortfall', flags.filter(function (x) { return x.f.shortfall; }).length, 'text-red-700') + kpi('Negative-score rejections', list.filter(function (a) { return E.negativeScoring(a).reject; }).length, 'text-red-700') + '</div>' +
          '<div class="grid md:grid-cols-3 gap-5 mb-5"><div><div class="font-semibold text-sm mb-2">Coverage status</div>' + bars(count(list, function (a) { return E.coverage(a).status; })) + '</div><div><div class="font-semibold text-sm mb-2">DOA security category</div>' + bars(count(list, function (a) { return E.coverage(a).category; }), 'bg-purple-500') + '</div>' +
          '<div><div class="font-semibold text-sm mb-2">Surety assessment</div>' + bars(count(list.filter(function (a) { return E.hasType(a, 'SURETY'); }), function (a) { return E.suretyAssess(a).result; }), 'bg-rose-500') + '</div></div><div id="t1"></div>';
        U.table(document.getElementById('t1'), { rows: function () { return list; }, cols: appCols([{ key: 'cov', label: 'Coverage', text: function (a) { var c = E.coverage(a); return c.status + ' ' + c.pct + '%'; } }, { key: 'cat', label: 'Category', text: function (a) { return E.coverage(a).category; } }, { key: 'neg', label: 'Negative scoring', text: function (a) { var n = E.negativeScoring(a); return n.reject ? 'REJECT' : n.additional ? '+' + n.additional + ' surety' : 'Clear'; } }]), exportName: 'PM_Credit' });
      } else if (TAB === 'branch') {
        var byB = {}; list.forEach(function (a) { var b = byB[a.branch] = byB[a.branch] || { branch: a.branch, cat: a.branchCategory, region: a.region, zone: a.zone, n: 0, fl: 0, pend: 0, disb: 0, rej: 0, dev: 0, kyc: 0 }; b.n++; b.fl += E.futureLiability(a); if (['DRAFT', 'IN_APPROVAL', 'RETURNED', 'APPROVED'].indexOf(a.approval.status) !== -1) b.pend++; if (a.approval.status === 'DISBURSED') b.disb++; if (a.approval.status === 'REJECTED') b.rej++; if ((a.deviations || []).some(function (d) { return d.active !== false; })) b.dev++; if (E.pendingFlags(a).kyc) b.kyc++; });
        var rows = Object.keys(byB).map(function (k) { return byB[k]; });
        el.innerHTML = '<div class="grid md:grid-cols-2 gap-5 mb-5"><div><div class="font-semibold text-sm mb-2">Applications by branch</div>' + bars(count(list, function (a) { return a.branch; })) + '</div><div><div class="font-semibold text-sm mb-2">Pending with role</div>' + bars(count(list, function (a) { var r = PMStore.pendingRole(a); return r ? Permissions.roleLabel(r) : null; }), 'bg-amber-500') + '</div></div><div id="t1"></div>';
        U.table(document.getElementById('t1'), { rows: function () { return rows; }, exportName: 'PM_Branch', cols: [{ key: 'branch', label: 'Branch' }, { key: 'cat', label: 'Category' }, { key: 'region', label: 'Region' }, { key: 'zone', label: 'Zone' }, { key: 'n', label: 'Applications' }, { key: 'fl', label: 'Total FL', text: function (r) { return inr(r.fl); }, sortVal: function (r) { return r.fl; }, exportVal: function (r) { return r.fl; } }, { key: 'pend', label: 'Open' }, { key: 'disb', label: 'Disbursed' }, { key: 'rej', label: 'Rejected' }, { key: 'dev', label: 'With deviations' }, { key: 'kyc', label: 'KYC pending' }] });
      } else {
        var devs = []; list.forEach(function (a) { (a.deviations || []).filter(function (d) { return d.active !== false; }).forEach(function (d) { devs.push({ a: a, d: d }); }); });
        el.innerHTML = U.draftBanner('Deviation authorities are from the PROPOSED DOA matrix.') + '<div class="grid grid-cols-2 md:grid-cols-5 gap-3 mb-5">' + kpi('Applications with deviations', devApps.length) + kpi('Total deviations', devs.length) + kpi('Pending', devs.filter(function (x) { return x.d.status === 'PENDING'; }).length, 'text-amber-600') + kpi('Approved', devs.filter(function (x) { return x.d.status === 'APPROVED'; }).length, 'text-green-700') + kpi('Not permitted / undefined', devs.filter(function (x) { return /NOT_/.test(x.d.authority); }).length, 'text-red-700') + '</div>' +
          '<div class="grid md:grid-cols-3 gap-5 mb-5"><div><div class="font-semibold text-sm mb-2">By deviation code</div>' + bars(count(devs, function (x) { return x.d.code; }), 'bg-orange-500') + '</div><div><div class="font-semibold text-sm mb-2">By category</div>' + bars(count(devs, function (x) { return x.d.category; }), 'bg-purple-500') + '</div><div><div class="font-semibold text-sm mb-2">By authority</div>' + bars(count(devs, function (x) { return x.d.authority; }), 'bg-rose-500') + '</div></div><div id="t1"></div>';
        U.table(document.getElementById('t1'), devTable(function () { return devs; }, 'PM_Deviations'));
      }
    }
    draw();
  };
  function devTable(rowsFn, name) {
    return { rows: rowsFn, exportName: name, cols: [
      { key: 'app', label: 'Application', html: function (x) { return link(x.a); }, text: function (x) { return x.a.id; } }, { key: 'cust', label: 'Customer', text: function (x) { return x.a.customer.name; } }, { key: 'branch', label: 'Branch', text: function (x) { return x.a.branch; } },
      { key: 'code', label: 'Code', text: function (x) { return x.d.code; } }, { key: 'item', label: 'Deviation', text: function (x) { return x.d.item; } }, { key: 'actual', label: 'Actual condition', text: function (x) { return x.d.actual; } },
      { key: 'auth', label: 'Authority (draft)', text: function (x) { return x.d.authority; } }, { key: 'st', label: 'Status', html: function (x) { return U.chip(x.d.status); }, text: function (x) { return x.d.status; } },
      { key: 'just', label: 'Justification', text: function (x) { return x.d.justification ? 'Recorded' : 'Missing'; } }] };
  }

  /* =================================================================== APPLICATIONS */
  R.applications = function () {
    var F = '';
    main.innerHTML = '<div class="card"><div class="flex flex-wrap items-center gap-2 mb-3"><div class="font-semibold text-slate-700">All Prize Money applications</div>' + U.chip('DEMO DATA', 'chip-orange') + '<div class="flex-1"></div><select class="form-select w-auto" id="st">' + opts(['DRAFT', 'IN_APPROVAL', 'RETURNED', 'APPROVED', 'DISBURSED', 'REJECTED'], '', 'All statuses') + '</select>' +
      (ROLE === 'BI' ? '<a class="btn-primary btn-sm" href="pm-application.html?new=1">+ New application</a>' : '<span class="text-xs text-slate-400">Switch to Branch Initiator to create</span>') + '<button class="btn-outline btn-sm" id="reseed">↺ Reset demo data</button></div><div id="t"></div></div>';
    var t = U.table(document.getElementById('t'), { rows: function () { return PMStore.all().filter(function (a) { return !F || a.approval.status === F; }); }, cols: appCols([{ key: 'sc', label: 'Demo scenario', text: function (a) { return a.scenario || ''; } }]), exportName: 'PM_Applications', pageSize: 12, onRow: function (id) { location.href = 'pm-application.html?id=' + id; }, rowId: function (a) { return a.id; } });
    document.getElementById('st').onchange = function (e) { F = e.target.value; t.render(); };
    document.getElementById('reseed').onclick = function () { if (!confirm('Reset all Prize Money DEMO applications, expenses and custody to the original 22 scenarios? Local changes will be lost.')) return; PMStore.reseed(); location.reload(); };
  };

  /* =================================================================== APPROVAL QUEUE */
  R.approvals = function () {
    var lvl = E.roleLevel(ROLE);
    function mine() { return PMStore.all().filter(function (a) { return PMStore.pendingRole(a) === ROLE || (a.approval.status === 'IN_APPROVAL' && lvl && (function () { var s = E.routing(a).chain[a.approval.stepIdx]; return s && s.step === 'APPROVE' && E.levelIdx(lvl) >= E.levelIdx(s.level); })()); }); }
    function devQ() { var out = []; PMStore.all().forEach(function (a) { if (a.approval.status !== 'IN_APPROVAL') return; (a.deviations || []).forEach(function (d) { if (d.active !== false && d.status === 'PENDING' && E.canApproveDeviation(ROLE, d)) out.push({ a: a, d: d }); }); }); return out; }
    main.innerHTML = U.draftBanner() + '<div class="card mb-4"><div class="font-semibold text-slate-700 mb-1">Applications pending with ' + esc(Permissions.roleLabel(ROLE)) + (lvl ? ' (DOA ' + lvl + ')' : '') + '</div><div class="text-xs text-slate-500 mb-3">Higher DOA levels may also act on approvals below their level. Use the header menu to switch demo role.</div><div id="q"></div></div>' +
      '<div class="card"><div class="font-semibold text-slate-700 mb-3">Deviations within my authority (in-approval cases)</div><div id="d"></div></div>';
    U.table(document.getElementById('q'), { rows: mine, cols: appCols([{ key: 'act', label: '', html: function (a) { return '<a class="btn-primary btn-sm" href="pm-application.html?id=' + a.id + '#approval">Open ›</a>'; }, text: function () { return ''; } }]), exportName: 'PM_My_Queue' });
    U.table(document.getElementById('d'), devTable(devQ, 'PM_My_Deviations'));
  };

  /* =================================================================== DEVIATIONS */
  R.deviations = function () {
    var all = []; PMStore.all().forEach(function (a) { (a.deviations || []).filter(function (d) { return d.active !== false; }).forEach(function (d) { all.push({ a: a, d: d }); }); });
    main.innerHTML = U.draftBanner() + '<div class="card mb-4"><div class="font-semibold text-slate-700 mb-3">Deviation register (auto-detected from policy rules)</div><div id="r"></div></div>' +
      '<div class="card"><div class="font-semibold text-slate-700 mb-3">DOA §2 Deviation Approval Matrix (as extracted – draft)</div><div id="m"></div></div>';
    U.table(document.getElementById('r'), devTable(function () { return all; }, 'PM_Deviation_Register'));
    U.table(document.getElementById('m'), { rows: function () { return P.deviationMatrix.concat(P.undefinedAuthorityDeviations || []); }, exportName: 'DOA_Deviation_Matrix', pageSize: 40, cols: [{ key: 'code', label: 'Code' }, { key: 'category', label: 'Category' }, { key: 'item', label: 'Deviation item' }, { key: 'prerequisites', label: 'Prerequisites' }, { key: 'authority', label: 'Authority' }, { key: 'ref', label: 'Source' }, { key: 'status', label: 'Status', html: function (x) { return U.chip(x.status || 'PENDING_CLARIFICATION'); }, text: function (x) { return x.status; } }] });
  };

  /* =================================================================== CALCULATORS */
  R.calculators = function () {
    var F = { existingEmi: 8000, existingChit: 5000, income: 60000, variableIncome: 0, proposedInstalment: 25000, spouseIncluded: false, spouseIncome: 0, spouseObligations: 0 };
    var S = { type: 'GOLD', fl: 600000, s: { grossWeight: 50, stoneWeight: 1, purity: 22, rate: E.rv('POL-GOLD-RATE'), signatureTallied: true, weightsCrossChecked: true } };
    var M = { cat: 3, band: 'A', fl: 800000 };
    main.innerHTML = '<div class="grid lg:grid-cols-2 gap-4"><div class="card" id="foir"></div><div class="card" id="matrix"></div></div><div class="card mt-4" id="sec"></div>';
    function numIn(k, l, obj) { return '<div><label class="form-label">' + esc(l) + '</label><input class="form-input" type="number" data-k="' + k + '" value="' + esc(obj[k]) + '"></div>'; }
    function drawFoir() {
      var f = E.foir(F);
      var el = document.getElementById('foir');
      el.innerHTML = '<div class="font-semibold text-slate-700 mb-1">FOIR calculator ' + ref('POL §8.1 p.13') + '</div><div class="grid grid-cols-2 gap-3 mt-3">' + numIn('income', 'Verified monthly income (₹)', F) + numIn('variableIncome', 'Variable income included above (excluded)', F) + numIn('existingEmi', 'Existing EMI (₹)', F) + numIn('existingChit', 'Existing chit obligations (₹)', F) + numIn('proposedInstalment', 'Proposed chit instalment (₹)', F) +
        '<label class="flex items-center gap-2 text-xs mt-5"><input type="checkbox" data-k="spouseIncluded"' + (F.spouseIncluded ? ' checked' : '') + '> Include spouse income</label>' + numIn('spouseIncome', 'Spouse income (₹)', F) + numIn('spouseObligations', 'Spouse obligations (₹)', F) + '</div>' +
        '<div class="mt-4 flex items-center gap-3"><div class="text-4xl font-black">' + (f.pct == null ? '—' : f.pct + '%') + '</div>' + U.bandChip(f.band) + (f.psBlocked ? U.chip('> 250%: Personal Surety NOT permitted', 'chip-red') : '') + '</div><div class="formula mt-2">' + esc(f.formula) + '</div>';
      el.querySelectorAll('[data-k]').forEach(function (i) { i.onchange = function () { F[i.getAttribute('data-k')] = i.type === 'checkbox' ? i.checked : parseFloat(i.value) || 0; drawFoir(); }; });
    }
    function drawMatrix() {
      var el = document.getElementById('matrix'), slab = E.flSlab(M.fl), c = P.suretyMatrix[M.cat][M.band][slab.idx];
      el.innerHTML = '<div class="font-semibold text-slate-700 mb-1">Surety Ready Reckoner lookup ' + ref('POL §8.1 p.13') + '</div><div class="grid grid-cols-3 gap-3 mt-3"><div><label class="form-label">Surety category</label><select class="form-select" data-m="cat">' + [1, 2, 3].map(function (n) { return '<option value="' + n + '"' + (M.cat === n ? ' selected' : '') + '>Category ' + n + '</option>'; }).join('') + '</select></div>' +
        '<div><label class="form-label">Subscriber FOIR band</label><select class="form-select" data-m="band">' + opts(['A', 'B', 'C'], M.band) + '</select></div><div><label class="form-label">Future Liability (₹)</label><input class="form-input" type="number" data-m="fl" value="' + M.fl + '"></div></div>' +
        '<div class="text-[11px] text-slate-500 mt-2">' + esc(P.suretyMatrix[M.cat].label) + '</div>' +
        '<div class="grid grid-cols-2 md:grid-cols-4 gap-3 mt-4">' + kpi('Min. guarantors', c.g) + kpi('Min. properties', c.p == null ? 'NM' : c.p) + kpi('Min. A/B-band guarantors', c.ab == null ? 'NM' : c.ab) + kpi('Govt-surety property relaxation', M.cat !== 3 || !c.relax ? '—' : 'up to ' + c.relax) + '</div>' +
        '<div class="text-xs mt-3">FL slab: <b>' + esc(slab.label) + '</b>. NM = Not Mandatory. Negative scoring adds sureties over these minimums (POL §5.2). Eligibility of each guarantor (notes ii–xiv) is applied in the application workspace.</div>' +
        '<details class="mt-3"><summary class="text-xs text-blue-700 cursor-pointer">Show full matrix for this category</summary><table class="los-table mt-2"><thead><tr><th>Band</th>' + P.flSlabs.map(function (s) { return '<th>' + esc(s.label) + '</th>'; }).join('') + '</tr></thead><tbody>' +
        ['A', 'B', 'C'].map(function (b) { return '<tr><td>' + b + '</td>' + P.flSlabs.map(function (s, i) { var x = P.suretyMatrix[M.cat][b][i]; return '<td>G ' + x.g + ' · P ' + (x.p == null ? 'NM' : x.p) + ' · AB ' + (x.ab == null ? 'NM' : x.ab) + (x.relax ? ' · R ' + x.relax : '') + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></details>';
      el.querySelectorAll('[data-m]').forEach(function (i) { i.onchange = function () { var k = i.getAttribute('data-m'); M[k] = k === 'band' ? i.value : parseFloat(i.value) || 0; drawMatrix(); }; });
    }
    var SF = {
      GOLD: [['grossWeight', 'Gross weight (g)'], ['stoneWeight', 'Stone weight (g)'], ['purity', 'Purity (carat)'], ['rate', 'Approved rate ₹/g']], LI: [['surrenderValue', 'Surrender value (₹)'], ['sumAssured', 'Sum assured (₹, ignored)']],
      BG: [['faceValue', 'Face value (₹)']], FD: [['principal', 'Principal (₹)'], ['maturityValue', 'Maturity value (₹, ignored)']], CHIT: [['chitValue', 'Pledged chit value (₹)'], ['amountPaid', 'Amount paid (₹)'], ['dividendIncluded', 'Dividend included (₹)']],
      NCD: [['quantity', 'Quantity'], ['faceValue', 'Face value per NCD (₹)']], MORTGAGE: [['fsv', 'Forced Sale Value (₹)'], ['existingEncumbrance', 'Existing encumbrance (₹)'], ['marketValue', 'Market value (₹)'], ['distanceKm', 'Distance (km)']]
    };
    function drawSec() {
      var el = document.getElementById('sec');
      var fake = { chit: { chitValue: S.fl * 2, periodMonths: 40, monthlyInstalment: 0, remainingInstalments: 0, futureLiability: S.fl, auctionDate: new Date().toISOString().slice(0, 10) }, subscriber: { netMonthly: 60000 }, guarantors: [], securities: [], customer: {} };
      var sec = Object.assign({ type: S.type, status: 'VERIFIED', holding: 'Self', surrenderConfirmed: true, policyType: 'Endowment / Traditional', bankType: 'Scheduled Bank (non co-operative)', beneficiary: 'Muthoot Pappachan Chits (India) Pvt. Ltd.', chitState: 'Active Non-Prized', mpgIssuer: true }, S.s); // calculator assumes verifications done
      if (S.type === 'MORTGAGE') sec.propertyCategory = sec.propertyCategory || 'Residential building';
      fake.securities = [sec];
      var v = E.securityValue(sec, fake);
      el.innerHTML = '<div class="font-semibold text-slate-700 mb-1">Security value calculator ' + ref('POL §5.1, §5.4') + '</div><div class="grid grid-cols-2 md:grid-cols-6 gap-3 mt-3"><div><label class="form-label">Security type</label><select class="form-select" id="stype">' + Object.keys(SF).map(function (k) { var t = P.securityTypes.find(function (x) { return x.code === k; }); return '<option value="' + k + '"' + (S.type === k ? ' selected' : '') + '>' + esc(t ? t.name : k) + '</option>'; }).join('') + '</select></div>' +
        '<div><label class="form-label">Future Liability (₹)</label><input class="form-input" type="number" id="sfl" value="' + S.fl + '"></div>' + SF[S.type].map(function (f) { return '<div><label class="form-label">' + esc(f[1]) + '</label><input class="form-input" type="number" data-s="' + f[0] + '" value="' + esc(S.s[f[0]] == null ? '' : S.s[f[0]]) + '"></div>'; }).join('') + '</div>' +
        '<div class="grid md:grid-cols-3 gap-3 mt-4">' + kpi('Eligible value', inr(v.eligible), 'text-emerald-700') + kpi('Coverage of FL', S.fl ? Math.round(v.eligible / S.fl * 100) + '%' : '—') + kpi('Gap vs FL', inr(Math.max(0, S.fl - v.eligible))) + '</div><div class="formula mt-3">' + esc(v.formula) + '</div><div class="text-[11px] text-slate-500 mt-1">' + ref(v.ref) + '</div>' +
        '<div class="mt-2">' + v.checks.map(function (c) { return '<div class="text-xs ' + (c.ok ? 'chk-ok' : c.severity === 'block' ? 'chk-bad' : 'chk-warn') + '">' + (c.ok ? '✔ ' : '• ') + esc(c.text) + '</div>'; }).join('') + '</div>';
      document.getElementById('stype').onchange = function (e) { S.type = e.target.value; S.s = { purity: 22, rate: E.rv('POL-GOLD-RATE') }; drawSec(); };
      document.getElementById('sfl').onchange = function (e) { S.fl = parseFloat(e.target.value) || 0; drawSec(); };
      el.querySelectorAll('[data-s]').forEach(function (i) { i.onchange = function () { S.s[i.getAttribute('data-s')] = parseFloat(i.value) || 0; drawSec(); }; });
    }
    drawFoir(); drawMatrix(); drawSec();
  };

  /* =================================================================== FORMS */
  R.forms = function () {
    var id = U.qs('id'), code = U.qs('form'), A = id ? PMStore.get(id) : null;
    if (!code) {
      main.innerHTML = '<div class="card"><div class="font-semibold text-slate-700 mb-1">Supporting forms catalogue (20 forms – ZIP)</div><div class="text-xs text-slate-500 mb-3">Official template wording is reproduced unaltered from the supplied PDFs. Open a form from an application\'s Documents tab to auto-populate particulars.</div><div id="t"></div></div>';
      U.table(document.getElementById('t'), { rows: function () { return P.forms; }, pageSize: 25, exportName: 'PM_Forms', cols: [{ key: 'code', label: 'Code' }, { key: 'title', label: 'Title' }, { key: 'kind', label: 'Type' }, { key: 'st', label: 'Template', html: function (f) { return f.sourceDefect ? U.chip('SOURCE DEFECT – not generated', 'chip-red') : PM_FORM_TEXT[f.code] ? U.chip('AVAILABLE', 'chip-green') : U.chip('NOT SUPPLIED', 'chip-purple'); }, text: function (f) { return f.sourceDefect ? 'Defect' : 'Available'; } }, { key: 'o', label: '', html: function (f) { return f.sourceDefect || !PM_FORM_TEXT[f.code] ? '' : '<a class="btn-outline btn-sm" href="pm-forms.html?form=' + f.code + '">Preview</a>'; }, text: function () { return ''; } }] });
      return;
    }
    var f = P.forms.find(function (x) { return x.code === code; });
    if (!f) { main.innerHTML = '<div class="card">Unknown form.</div>'; return; }
    if (f.sourceDefect) { main.innerHTML = '<div class="card border-red-300 bg-red-50"><div class="font-bold text-red-700 mb-2">⚠ ' + esc(f.code) + ' cannot be generated</div><div class="text-sm">' + esc(f.sourceDefect) + '</div><div class="mt-3"><a class="btn-outline btn-sm" href="pm-legal.html' + (id ? '?id=' + esc(id) : '') + '">Open Legal Verification checklist (system checklist, not the official template)</a></div></div>'; return; }
    var txt = PM_FORM_TEXT[code];
    var part = '';
    if (A) {
      var vo = E.voucher(A), cov = E.coverage(A);
      var rows = [['Application ID', A.id], ['Subscriber name', A.customer.name], ['Customer ID', A.customer.id], ['Address', A.customer.address], ['Mobile', A.customer.mobile], ['PAN', A.customer.pan], ['Branch', A.branch + ' (' + A.branchCode + ')'], ['Chit group / ticket', A.chit.groupNo + ' / ' + A.chit.ticketNo], ['Chit value', inr(A.chit.chitValue)], ['Auction date', A.chit.auctionDate],
        ['Prize money', inr(A.chit.prizeMoney)], ['Future Liability', inr(cov.fl)], ['Remaining instalments', A.chit.remainingInstalments + ' × ' + inr(A.chit.monthlyInstalment)], ['Securities', (A.securities || []).map(function (s) { return s.type + (s.label ? ' – ' + s.label : ''); }).join('; ')],
        ['Guarantors', (A.guarantors || []).map(function (g) { return g.name; }).join(', ') || '—']];
      if (code === 'PMMD-08') rows = rows.concat([['Prize money due', inr(vo.prizeDue)], ['Net prize money payable', inr(vo.net)], ['Final amount to be transferred', inr(vo.final)], ['Voucher date', (A.voucher || {}).voucherDate || '—'], ['Remittance date', (A.voucher || {}).remittanceDate || '—'], ['UTR', (A.voucher || {}).utr || '—']]);
      part = '<div class="card mb-4 print-avoid"><div class="font-semibold text-slate-700 mb-2">Schedule of particulars (auto-populated from ' + esc(A.id) + ' – DEMO DATA)</div><table class="los-table"><tbody>' + rows.map(function (r) { return '<tr><td class="w-56 text-slate-500">' + esc(r[0]) + '</td><td class="font-semibold">' + esc(r[1]) + '</td></tr>'; }).join('') + '</tbody></table>' +
        '<div class="text-[11px] text-slate-500 mt-2">The particulars above are to be transcribed into the blanks of the official template below. The template wording itself is not altered.</div></div>';
    }
    main.innerHTML = '<div class="flex flex-wrap gap-2 mb-3 no-print">' + (A ? '<a class="btn-outline btn-sm" href="pm-application.html?id=' + esc(A.id) + '#documents">‹ Back to application</a>' : '<a class="btn-outline btn-sm" href="pm-forms.html">‹ Catalogue</a>') + '<button class="btn-primary btn-sm" onclick="window.print()">🖨 Print / Save as PDF</button>' +
      (A && PMStore.roleCanEdit(A, ROLE) || (A && ROLE === 'BI') ? '<button class="btn-success btn-sm" id="gen">Record as generated</button>' : '') + '</div>' + part +
      '<div class="card"><div class="flex items-center gap-2 mb-2"><div class="font-bold text-slate-800">' + esc(f.code) + ' — ' + esc(f.title) + '</div>' + U.chip('OFFICIAL TEMPLATE TEXT – UNALTERED', 'chip-blue') + '</div><pre class="form-text">' + esc(txt || 'Template text not available.') + '</pre></div>';
    var g = document.getElementById('gen'); if (g) g.onclick = function () { A.forms[code] = Object.assign(A.forms[code] || {}, { generated: true, generatedAt: new Date().toISOString() }); PMStore.log(A, ROLE, 'FORM_GENERATED', code); PMStore.save(A); U.toast(code + ' recorded as generated'); };
  };

  /* =================================================================== LEGAL VERIFICATION */
  var LEGAL_ITEMS = [
    ['titleChain', 'Title documents & chain of title for the required period examined', 'POL §5.4(7)(vi); PMMD-02 §E3'],
    ['ecObtained', 'Encumbrance Certificate obtained and verified (no undisclosed charge)', 'POL §5.4(7)(vi)'],
    ['revenueRecords', 'Revenue records (patta / chitta / mutation / tax receipts) tally with title', 'PMMD-02 §E3'],
    ['possession', 'Possession and identity of property confirmed with survey details', 'POL §5.4(7)(v)'],
    ['approvals', 'Building / layout approvals verified (where applicable)', 'POL §5.4(7)(i)'],
    ['cersai', 'CERSAI search / registration completed', 'PMMD-02 §E3'],
    ['externalOpinion', 'External legal opinion: clear, marketable and mortgageable title', 'POL §5.4(7)(viii)'],
    ['valuation', 'Valuation (market value & FSV) on record', 'POL §5.4(7)(iii)'],
    ['originalsVerified', 'Originals verified against copies before deposit', 'POL §5.4(7)(xxiii)']
  ];
  R.legal = function () {
    var id = U.qs('id'), sid = U.qs('sec');
    var notice = '<div class="mb-4 p-3 rounded-lg border border-red-300 bg-red-50 text-xs text-red-800"><b>PMMP-03 template defect (AMB-01):</b> the supplied "PMMP-03 Property Legal Verification & Clearance Report.pdf" actually contains the PMMP-02 template. This screen is a <b>system checklist</b> built from POL §5.4(7) and PMMD-02 §E3 — it is NOT the official PMMP-03 form, which must be supplied by the company.</div>';
    if (!id) {
      var rows = []; PMStore.all().forEach(function (a) { (a.securities || []).filter(function (s) { return s.type === 'MORTGAGE'; }).forEach(function (s) { rows.push({ a: a, s: s }); }); });
      main.innerHTML = notice + '<div class="card"><div class="font-semibold text-slate-700 mb-3">Mortgage properties awaiting / under legal verification</div><div id="t"></div></div>';
      U.table(document.getElementById('t'), { rows: function () { return rows; }, exportName: 'PM_Legal', cols: [{ key: 'a', label: 'Application', html: function (x) { return link(x.a); }, text: function (x) { return x.a.id; } }, { key: 'c', label: 'Owner', text: function (x) { return x.s.owner; } }, { key: 'p', label: 'Property', text: function (x) { return x.s.label; } }, { key: 'cat', label: 'Category', text: function (x) { return x.s.propertyCategory; } }, { key: 'fsv', label: 'FSV', text: function (x) { return inr(x.s.fsv); } }, { key: 'st', label: 'Legal status', html: function (x) { return U.chip((x.s.legal || {}).status || 'PENDING'); }, text: function (x) { return (x.s.legal || {}).status || 'PENDING'; } }, { key: 'o', label: '', html: function (x) { return '<a class="btn-outline btn-sm" href="pm-legal.html?id=' + x.a.id + '&sec=' + x.s.id + '">Open</a>'; }, text: function () { return ''; } }] });
      return;
    }
    var A = PMStore.get(id); var s = A && (A.securities || []).find(function (x) { return x.id === sid; }) || (A && (A.securities || []).find(function (x) { return x.type === 'MORTGAGE'; }));
    if (!s) { main.innerHTML = notice + '<div class="card">No mortgage security found on this application.</div>'; return; }
    var l = s.legal = s.legal || { status: 'PENDING' };
    var can = ROLE === 'LEGAL' && ['DRAFT', 'IN_APPROVAL', 'RETURNED'].indexOf(A.approval.status) !== -1;
    function draw() {
      var done = LEGAL_ITEMS.filter(function (i) { return l[i[0]]; }).length;
      main.innerHTML = notice + '<div class="card"><div class="flex flex-wrap items-center gap-2 mb-3"><a class="btn-outline btn-sm" href="pm-application.html?id=' + A.id + '#mortgage">‹ ' + esc(A.id) + '</a><div class="font-semibold">' + esc(s.label || 'Property') + '</div>' + U.chip(l.status) + '<span class="text-xs text-slate-500">' + done + ' / ' + LEGAL_ITEMS.length + ' checks</span></div>' +
        '<dl class="kv mb-4"><dt>Owner</dt><dd>' + esc(s.owner) + '</dd><dt>Survey / village / district</dt><dd>' + esc([s.surveyNo, s.village, s.district].filter(Boolean).join(', ')) + '</dd><dt>Category</dt><dd>' + esc(s.propertyCategory) + '</dd><dt>Market value / FSV</dt><dd>' + inr(s.marketValue) + ' / ' + inr(s.fsv) + '</dd></dl>' +
        '<table class="los-table"><thead><tr><th></th><th>Checkpoint</th><th>Reference</th></tr></thead><tbody>' + LEGAL_ITEMS.map(function (i) { return '<tr><td><input type="checkbox" data-l="' + i[0] + '"' + (l[i[0]] ? ' checked' : '') + (can ? '' : ' disabled') + '></td><td>' + esc(i[1]) + '</td><td>' + ref(i[2]) + '</td></tr>'; }).join('') + '</tbody></table>' +
        '<div class="grid md:grid-cols-2 gap-3 mt-3"><div><label class="form-label">Legal officer</label><input class="form-input" id="lo" value="' + esc(l.officer || '') + '"' + (can ? '' : ' disabled') + '></div><div><label class="form-label">Observations / queries</label><input class="form-input" id="lr" value="' + esc(l.remarks || '') + '"' + (can ? '' : ' disabled') + '></div></div>' +
        (can ? '<div class="flex gap-2 mt-3"><button class="btn-warning btn-sm" data-s="QUERY">Raise query</button><button class="btn-outline btn-sm" data-s="IN_PROGRESS">Save – in progress</button><button class="btn-success btn-sm" data-s="CLEARED">Clear title</button><button class="btn-danger btn-sm" data-s="NOT_CLEARED">Not cleared</button></div>' : '<div class="text-xs text-slate-500 mt-3">Only the Legal Officer can update this checklist (switch role to Legal Officer). Application must be open (not approved / disbursed).</div>') + '</div>';
      main.querySelectorAll('[data-l]').forEach(function (c) { c.onchange = function () { l[c.getAttribute('data-l')] = c.checked; }; });
      main.querySelectorAll('[data-s]').forEach(function (b) { b.onclick = function () {
        var st = b.getAttribute('data-s'); l.officer = document.getElementById('lo').value; l.remarks = document.getElementById('lr').value;
        if (st === 'CLEARED') { var miss = LEGAL_ITEMS.filter(function (i) { return !l[i[0]]; }); if (miss.length) { U.result({ ok: false, error: 'Title cannot be cleared — open checkpoints:\n• ' + miss.map(function (i) { return i[1]; }).join('\n• ') }); return; } if (!l.officer) { U.result({ ok: false, error: 'Legal officer name is required' }); return; } l.clearedAt = new Date().toISOString().slice(0, 10); }
        if ((st === 'QUERY' || st === 'NOT_CLEARED') && !l.remarks) { U.result({ ok: false, error: 'Observations are mandatory for a query / non-clearance' }); return; }
        l.status = st; PMStore.log(A, ROLE, 'LEGAL_' + st, (s.label || '') + ' ' + (l.remarks || '')); PMStore.save(A); A = PMStore.get(A.id); s = A.securities.find(function (x) { return x.id === s.id; }); l = s.legal; U.toast('Legal status: ' + st); draw();
      }; });
    }
    draw();
  };

  /* =================================================================== SAFE CUSTODY */
  R.custody = function () {
    var only = U.qs('id');
    var canOp = ROLE === 'CUST' || ROLE === 'L1_BM';
    function rows() { var out = []; PMStore.all().forEach(function (a) { if (only && a.id !== only) return; (a.custody || []).forEach(function (c, i) { out.push({ a: a, c: c, i: i }); }); }); return out; }
    function pendingInward() { var out = []; PMStore.all().forEach(function (a) { if (only && a.id !== only) return; if (a.approval.status === 'REJECTED') return; (a.securities || []).filter(function (s) { return ['GOLD', 'LI', 'BG', 'FD', 'CHIT', 'MORTGAGE'].indexOf(s.type) !== -1 && s.status !== 'REJECTED'; }).forEach(function (s) { if (!(a.custody || []).some(function (c) { return c.securityId === s.id && c.status !== 'RELEASED'; })) out.push({ a: a, s: s }); }); }); return out; }
    main.innerHTML = '<div class="card mb-4"><div class="flex items-center gap-2"><div class="font-semibold text-slate-700">Safe custody of original security documents ' + ref('POL §6') + '</div>' + (only ? '<a class="btn-outline btn-sm" href="pm-custody.html">Show all</a>' : '') + '</div><div class="text-xs text-slate-500 mt-1">Dual custody (two different officers) is mandatory for inward, outward and release. Release requires full liability closure and approval by a different officer than the requester. Actions: Safe Custody Officer or Branch Manager.</div></div>' +
      '<div class="card mb-4"><div class="font-semibold text-sm mb-2">Inward pending (securities without custody record)</div><div id="pi"></div></div><div class="card mb-4"><div class="font-semibold text-sm mb-2">Custody register</div><div id="reg"></div></div><div class="card"><div class="font-semibold text-sm mb-2">Movement history</div><div id="mv"></div></div>';
    function saveA(a, msg) { PMStore.save(a); U.toast(msg); R.custody(); }
    function names(title, cb) {
      U.modal('<div class="font-semibold mb-3">' + esc(title) + '</div><div class="grid grid-cols-2 gap-3"><div><label class="form-label">Officer 1 (name / emp ID)</label><input class="form-input" id="o1"></div><div><label class="form-label">Officer 2 (name / emp ID)</label><input class="form-input" id="o2"></div><div class="col-span-2"><label class="form-label">Remarks</label><input class="form-input" id="o3"></div></div><div class="flex justify-end gap-2 mt-4"><button class="btn-outline btn-sm" onclick="PMUI.closeModal()">Cancel</button><button class="btn-primary btn-sm" id="ok">Confirm</button></div>');
      document.getElementById('ok').onclick = function () { var a = document.getElementById('o1').value.trim(), b = document.getElementById('o2').value.trim(); if (!a || !b) { U.toast('Both custodians are required (dual custody)', 'error'); return; } if (a.toLowerCase() === b.toLowerCase()) { U.toast('Dual custody needs two different officers', 'error'); return; } U.closeModal(); cb(a, b, document.getElementById('o3').value); };
    }
    U.table(document.getElementById('pi'), { rows: pendingInward, cols: [{ key: 'a', label: 'Application', html: function (x) { return link(x.a); }, text: function (x) { return x.a.id; } }, { key: 't', label: 'Security', text: function (x) { return x.s.type + ' – ' + (x.s.label || ''); } }, { key: 'st', label: 'App status', text: function (x) { return x.a.approval.status; } }, { key: 'o', label: '', html: function (x) { return canOp ? '<button class="btn-primary btn-sm" data-in="' + x.a.id + '|' + x.s.id + '">Record inward</button>' : ''; }, text: function () { return ''; } }] });
    var mv = []; rows().forEach(function (r) { (r.c.movements || []).forEach(function (m) { mv.push({ a: r.a, c: r.c, m: m }); }); });
    U.table(document.getElementById('reg'), { rows: rows, exportName: 'PM_Custody_Register', cols: [{ key: 'ix', label: 'Index no.', text: function (x) { return x.c.indexNo; } }, { key: 'a', label: 'Application', html: function (x) { return link(x.a); }, text: function (x) { return x.a.id; } }, { key: 'd', label: 'Document', text: function (x) { return x.c.docType; } }, { key: 'l', label: 'Location', text: function (x) { return x.c.location; } }, { key: 'cu', label: 'Custodians', text: function (x) { return x.c.receivedBy + ' / ' + x.c.verifiedBy; } }, { key: 'pv', label: 'Last physical verification', text: function (x) { return x.c.lastPhysicalVerification || '—'; } }, { key: 'st', label: 'Status', html: function (x) { return U.chip(x.c.status) + (x.c.releaseRequested ? ' ' + U.chip('RELEASE REQUESTED', 'chip-orange') : ''); }, text: function (x) { return x.c.status; } },
      { key: 'o', label: 'Actions', html: function (x) { if (!canOp || x.c.status === 'RELEASED') return ''; var k = x.a.id + '|' + x.i; return (x.c.status === 'IN_CUSTODY' ? '<button class="btn-outline btn-sm" data-out="' + k + '">Outward (temp)</button> <button class="btn-outline btn-sm" data-pv="' + k + '">Physical verification</button> ' + (x.c.releaseRequested ? '<button class="btn-success btn-sm" data-rel="' + k + '">Approve release</button>' : '<button class="btn-warning btn-sm" data-rr="' + k + '">Request release</button>') : '<button class="btn-primary btn-sm" data-ret="' + k + '">Return inward</button>'); }, text: function () { return ''; } }] });
    U.table(document.getElementById('mv'), { rows: function () { return mv; }, exportName: 'PM_Custody_Movements', cols: [{ key: 'at', label: 'When', text: function (x) { return (x.m.at || '').slice(0, 16).replace('T', ' '); } }, { key: 'ix', label: 'Index no.', text: function (x) { return x.c.indexNo; } }, { key: 'ty', label: 'Movement', text: function (x) { return x.m.type; } }, { key: 'by', label: 'By', text: function (x) { return x.m.by; } }, { key: 'r', label: 'Remarks', text: function (x) { return x.m.remarks; } }] });
    function find(k) { var p = k.split('|'); var a = PMStore.get(p[0]); return { a: a, c: a.custody[+p[1]] }; }
    main.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.hasAttribute('data-in')) { var p = b.getAttribute('data-in').split('|'); var a = PMStore.get(p[0]); var s = a.securities.find(function (x) { return x.id === p[1]; }); names('Inward – ' + s.type + ' (' + a.id + ')', function (o1, o2, r) { a.custody = a.custody || []; var n = a.custody.length + 1; a.custody.push({ id: a.id + '-D' + n, securityId: s.id, docType: s.type + ' original documents – ' + (s.label || ''), indexNo: 'SC/' + a.branchCode + '/' + a.id.slice(-4) + '/' + n, location: 'Strong room ' + a.branchCode, receivedBy: o1, verifiedBy: o2, dual: true, inwardAt: new Date().toISOString(), status: 'IN_CUSTODY', movements: [{ type: 'INWARD', at: new Date().toISOString(), by: o1 + ' / ' + o2, remarks: r || 'Received under dual custody' }], digitalCopy: true }); PMStore.log(a, ROLE, 'CUSTODY_INWARD', s.type); saveA(a, 'Inward recorded'); }); }
      if (b.hasAttribute('data-out')) { var x = find(b.getAttribute('data-out')); names('Temporary outward – ' + x.c.indexNo, function (o1, o2, r) { if (!r) { U.toast('Purpose of outward movement is required', 'error'); return; } x.c.status = 'OUT_TEMP'; x.c.movements.push({ type: 'OUTWARD (temporary)', at: new Date().toISOString(), by: o1 + ' / ' + o2, remarks: r }); PMStore.log(x.a, ROLE, 'CUSTODY_OUTWARD', x.c.indexNo + ': ' + r); saveA(x.a, 'Outward recorded'); }); }
      if (b.hasAttribute('data-ret')) { var y = find(b.getAttribute('data-ret')); names('Return inward – ' + y.c.indexNo, function (o1, o2, r) { y.c.status = 'IN_CUSTODY'; y.c.movements.push({ type: 'RETURNED INWARD', at: new Date().toISOString(), by: o1 + ' / ' + o2, remarks: r }); PMStore.log(y.a, ROLE, 'CUSTODY_RETURN', y.c.indexNo); saveA(y.a, 'Returned to custody'); }); }
      if (b.hasAttribute('data-pv')) { var z = find(b.getAttribute('data-pv')); names('Physical verification – ' + z.c.indexNo, function (o1, o2, r) { z.c.lastPhysicalVerification = new Date().toISOString().slice(0, 10); z.c.movements.push({ type: 'PHYSICAL VERIFICATION', at: new Date().toISOString(), by: o1 + ' / ' + o2, remarks: r || 'Tallied with register' }); PMStore.log(z.a, ROLE, 'CUSTODY_VERIFICATION', z.c.indexNo); saveA(z.a, 'Physical verification recorded'); }); }
      if (b.hasAttribute('data-rr')) { var w = find(b.getAttribute('data-rr')); var why = prompt('Release reason (e.g. chit closed – liability fully discharged):'); if (!why) return; w.c.releaseRequested = { by: ROLE, at: new Date().toISOString(), reason: why, liabilityClosed: confirm('Confirm: all future liability on this chit is fully discharged / closed?') }; w.c.movements.push({ type: 'RELEASE REQUESTED', at: new Date().toISOString(), by: Permissions.roleLabel(ROLE), remarks: why }); PMStore.log(w.a, ROLE, 'CUSTODY_RELEASE_REQUEST', w.c.indexNo); saveA(w.a, 'Release requested'); }
      if (b.hasAttribute('data-rel')) { var v = find(b.getAttribute('data-rel')); var rq = v.c.releaseRequested; if (rq.by === ROLE) { U.result({ ok: false, error: 'Maker-checker: the officer who requested release cannot approve it. Switch to the other custody role (Branch Manager / Safe Custody Officer).' }); return; } if (!rq.liabilityClosed) { U.result({ ok: false, error: 'Release not permitted: future liability not confirmed as fully discharged (POL §6).' }); return; } names('Release & hand-over – ' + v.c.indexNo, function (o1, o2, r) { v.c.status = 'RELEASED'; v.c.releasedAt = new Date().toISOString(); v.c.movements.push({ type: 'RELEASED', at: new Date().toISOString(), by: o1 + ' / ' + o2 + ' (approved by ' + Permissions.roleLabel(ROLE) + ')', remarks: r || rq.reason }); PMStore.log(v.a, ROLE, 'CUSTODY_RELEASED', v.c.indexNo); saveA(v.a, 'Released'); }); }
    });
  };

  /* =================================================================== EXPENSES */
  var EXP_KINDS = { SUB_WAIVER: 'Substitution enrolment interest waiver (EXP §1)', NP_WAIVER: 'Non-prized interest waiver (EXP §2)', PP_WAIVER: 'Prized-paid interest waiver (EXP §3)', AFTER_HOURS: 'After-hours credit – charge reversal', EXPENSE: 'Expense head approval (EXP §4)', BRANCH_MONTHLY: 'Branch monthly expenses (EXP §5)', DECEASED: 'Deceased subscriber claim (EXP §7)' };
  var EXP_FIELDS = {
    SUB_WAIVER: [['amount', 'Waiver amount (₹)'], ['interestDue', 'Interest due (₹)'], ['instalmentDue', 'Instalment due at enrolment (₹)'], ['daysSinceEnrolment', 'Days since enrolment (0 = at enrolment)']],
    NP_WAIVER: [['amount', 'Waiver amount (₹)'], ['priorWaivers', 'Prior waivers on this chit'], ['justification', 'Justification', 't']],
    PP_WAIVER: [['amount', 'Waiver amount (₹)'], ['totalInterest', 'Total interest (₹)'], ['overdue', 'Outstanding overdue (₹)'], ['priorWaivers', 'Prior waivers on this chit']],
    AFTER_HOURS: [['creditDate', 'Bank credit date', 'd'], ['dueDate', 'Due date', 'd'], ['bmVerified', 'BM verified credit date', 'c']],
    EXPENSE: [['headSl', 'Expense head', 'h'], ['amount', 'Amount (₹)'], ['agreementAmount', 'Agreement amount (agent commission)'], ['systemAmount', 'MChit system amount'], ['avgPrev3', '3-month average (electricity)'], ['priorSanction', 'Prior sanction obtained', 'c'], ['priorThisFY', 'Prior travel deviations this FY']],
    BRANCH_MONTHLY: [['branchCategory', 'Branch category', 's'], ['spend0', 'Printing & stationery'], ['spend1', 'Newspapers'], ['spend2', 'Other (tea / entertainment)'], ['pettyCash', 'Petty cash replenishment']],
    DECEASED: [['chitState', 'Chit state', 'p'], ['value', 'Value (₹)'], ['docsVerified', 'Documents verified', 'c'], ['bmVisit', 'BM physical enquiry done', 'c']]
  };
  R.expenses = function () {
    var X = P.expense;
    function list() { try { return JSON.parse(localStorage.getItem('pm_expenses')) || []; } catch (e) { return []; } }
    function store(l) { localStorage.setItem('pm_expenses', JSON.stringify(l)); }
    main.innerHTML = '<div class="mb-4 p-3 rounded-lg border border-orange-300 bg-orange-50 text-xs text-orange-900"><b>⚠ Expense Approval & Interest Waiver DOA — DRAFT, pending formal approval.</b> ' + esc(X.note) + ' This module is separate from the Prize Money credit DOA.</div>' +
      '<div class="card mb-4"><div class="flex items-center gap-2 mb-3"><div class="font-semibold text-slate-700">Requests</div><div class="flex-1"></div>' + (ROLE !== 'ADMIN' ? '<button class="btn-primary btn-sm" id="newE">+ New request</button>' : '') + '</div><div id="t"></div></div>' +
      '<div class="grid md:grid-cols-2 gap-4"><div class="card"><div class="font-semibold text-sm mb-2">Branch classification by ATO (EXP §6)</div><div class="flex gap-2 items-end"><div><label class="form-label">Average Turnover (₹ crore)</label><input class="form-input" type="number" id="ato" value="4"></div><div id="atoR" class="text-sm"></div></div><table class="los-table mt-3"><tbody>' + X.branchClass.map(function (b) { return '<tr><td>' + b.cat + '</td><td>' + esc(b.text) + '</td><td>Monthly ceiling ' + inr(X.branchMonthly.total[b.cat]) + '</td></tr>'; }).join('') + '</tbody></table></div>' +
      '<div class="card"><div class="font-semibold text-sm mb-2">Expense heads (EXP §4)</div><div class="max-h-72 overflow-y-auto"><table class="los-table"><thead><tr><th>#</th><th>Head</th><th>Limit</th><th>Authority</th></tr></thead><tbody>' + X.heads.map(function (h) { return '<tr><td>' + h.sl + '</td><td>' + esc(h.head) + '</td><td class="text-[11px]">' + esc(h.limit) + '</td><td>' + esc(h.authority) + '</td></tr>'; }).join('') + '</tbody></table></div></div></div>';
    function ato() { var r = ExpenseEngine.branchClass(document.getElementById('ato').value); document.getElementById('atoR').innerHTML = 'Category <b>' + r.cat + '</b>' + (r.warn ? '<div class="text-[11px] text-purple-700">' + esc(r.warn) + '</div>' : ''); }
    document.getElementById('ato').oninput = ato; ato();
    U.table(document.getElementById('t'), { rows: list, exportName: 'PM_Expenses', pageSize: 12, cols: [
      { key: 'id', label: 'Request' }, { key: 'kind', label: 'Type', text: function (r) { return EXP_KINDS[r.kind]; } }, { key: 'title', label: 'Description' }, { key: 'branch', label: 'Branch' },
      { key: 'amt', label: 'Amount', text: function (r) { return r.amount != null ? inr(r.amount) : r.value != null ? inr(r.value) : '—'; } },
      { key: 'auth', label: 'Authority (draft)', text: function (r) { return ExpenseEngine.evaluate(r).authority; } },
      { key: 'ok', label: 'Policy check', html: function (r) { var e = ExpenseEngine.evaluate(r); return e.permitted ? U.chip('WITHIN POLICY', 'chip-green') : '<span title="' + esc(e.reasons.join('\n')) + '">' + U.chip('EXCEPTION', 'chip-red') + '</span>'; }, text: function (r) { return ExpenseEngine.evaluate(r).permitted ? 'OK' : 'Exception'; } },
      { key: 'status', label: 'Status', html: function (r) { return U.chip(r.status); }, text: function (r) { return r.status; } },
      { key: 'o', label: '', html: function (r) { return '<button class="btn-outline btn-sm" data-view="' + r.id + '">View</button>'; }, text: function () { return ''; } }] });
    main.addEventListener('click', function (e) { var b = e.target.closest('[data-view]'); if (b) view(b.getAttribute('data-view')); });
    function view(id) {
      var l = list(), r = l.find(function (x) { return x.id === id; }), ev = ExpenseEngine.evaluate(r);
      var mayDecide = r.status === 'PENDING' && ev.role === ROLE && r.history[0].role !== ROLE;
      U.modal('<div class="font-semibold mb-1">' + esc(r.id) + ' — ' + esc(r.title) + '</div><div class="text-xs text-slate-500 mb-3">' + esc(EXP_KINDS[r.kind]) + ' · ' + esc(r.branch || '') + ' · ' + ref(ev.ref) + '</div>' +
        '<div class="text-sm mb-2">Approving authority: <b>' + esc(ev.authority) + '</b>' + (ev.role ? ' (' + esc(Permissions.roleLabel(ev.role)) + ')' : ' — no system role mapped') + '</div>' + ev.reasons.map(function (x) { return '<div class="text-xs">• ' + esc(x) + '</div>'; }).join('') +
        (ev.permitted ? '' : '<div class="text-xs text-red-700 mt-2 font-semibold">Outside delegated policy — cannot be approved at this level.</div>') +
        '<div class="text-xs mt-3"><b>History:</b> ' + r.history.map(function (h) { return esc(h.action + ' by ' + Permissions.roleLabel(h.role) + ' ' + (h.at || '').slice(0, 10) + (h.remarks ? ' – ' + h.remarks : '')); }).join(' → ') + '</div>' +
        '<div class="flex justify-end gap-2 mt-4">' + (mayDecide ? (ev.permitted ? '<button class="btn-success btn-sm" id="ea">Approve</button>' : '') + '<button class="btn-danger btn-sm" id="er">Reject</button>' : '<span class="text-xs text-slate-500 mr-auto">' + (r.status !== 'PENDING' ? 'Decided.' : 'Only ' + esc(ev.role ? Permissions.roleLabel(ev.role) : ev.authority) + ' (not the requester) can decide.') + '</span>') + '<button class="btn-outline btn-sm" onclick="PMUI.closeModal()">Close</button></div>');
      function decide(st) { var rem = prompt('Remarks (mandatory):'); if (!rem) return; r.status = st; r.history.push({ action: st, role: ROLE, at: new Date().toISOString(), remarks: rem }); store(l); LOS_DB.appendAudit({ caseId: r.id, actorRole: ROLE, actorLabel: Permissions.roleLabel(ROLE), action: 'EXP:' + st, detail: rem }); U.closeModal(); U.toast('Request ' + st.toLowerCase()); R.expenses(); }
      var a = document.getElementById('ea'); if (a) a.onclick = function () { decide('APPROVED'); };
      var rj = document.getElementById('er'); if (rj) rj.onclick = function () { decide('REJECTED'); };
    }
    var nb = document.getElementById('newE');
    if (nb) nb.onclick = function () {
      var kind = 'NP_WAIVER';
      function form() {
        U.modal('<div class="font-semibold mb-3">New expense / waiver request</div><div class="grid grid-cols-2 gap-3"><div class="col-span-2"><label class="form-label">Type</label><select class="form-select" id="ek">' + Object.keys(EXP_KINDS).map(function (k) { return '<option value="' + k + '"' + (k === kind ? ' selected' : '') + '>' + esc(EXP_KINDS[k]) + '</option>'; }).join('') + '</select></div>' +
          '<div><label class="form-label">Description</label><input class="form-input" id="et"></div><div><label class="form-label">Branch</label><input class="form-input" id="eb" value="Chennai HO"></div>' +
          EXP_FIELDS[kind].map(function (f) {
            var t = f[2];
            if (t === 'c') return '<label class="flex items-center gap-2 text-xs mt-5"><input type="checkbox" data-e="' + f[0] + '"> ' + esc(f[1]) + '</label>';
            if (t === 'h') return '<div class="col-span-2"><label class="form-label">' + esc(f[1]) + '</label><select class="form-select" data-e="headSl">' + X.heads.map(function (h) { return '<option value="' + h.sl + '">' + h.sl + '. ' + esc(h.head) + '</option>'; }).join('') + '</select></div>';
            if (t === 's') return '<div><label class="form-label">' + esc(f[1]) + '</label><select class="form-select" data-e="' + f[0] + '">' + opts(['A', 'B', 'C', 'D', 'E'], 'C') + '</select></div>';
            if (t === 'p') return '<div><label class="form-label">' + esc(f[1]) + '</label><select class="form-select" data-e="' + f[0] + '">' + opts(['Non-Prized', 'Prized-Unpaid', 'Prized-Paid'], 'Non-Prized') + '</select></div>';
            return '<div><label class="form-label">' + esc(f[1]) + '</label><input class="form-input" type="' + (t === 'd' ? 'date' : t === 't' ? 'text' : 'number') + '" data-e="' + f[0] + '"></div>';
          }).join('') + '</div><div id="eprev" class="mt-3 text-xs"></div><div class="flex justify-end gap-2 mt-4"><button class="btn-outline btn-sm" onclick="PMUI.closeModal()">Cancel</button><button class="btn-primary btn-sm" id="esave">Raise request</button></div>');
        document.getElementById('ek').onchange = function (e) { kind = e.target.value; form(); };
        function collect() { var r = { kind: kind, title: document.getElementById('et').value, branch: document.getElementById('eb').value, requesterRole: ROLE }; document.querySelectorAll('[data-e]').forEach(function (i) { var k = i.getAttribute('data-e'); r[k] = i.type === 'checkbox' ? i.checked : (i.type === 'number' ? (i.value === '' ? null : parseFloat(i.value)) : i.value); }); if (kind === 'BRANCH_MONTHLY') r.spend = [r.spend0, r.spend1, r.spend2]; return r; }
        function prev() { var ev = ExpenseEngine.evaluate(collect()); document.getElementById('eprev').innerHTML = 'Routes to <b>' + esc(ev.authority || '—') + '</b> · ' + (ev.permitted ? '<span class="chk-ok">within policy</span>' : '<span class="chk-bad">exception: ' + esc(ev.reasons.filter(function () { return true; }).slice(-1)[0] || '') + '</span>'); }
        document.querySelectorAll('[data-e]').forEach(function (i) { i.oninput = prev; i.onchange = prev; }); prev();
        document.getElementById('esave').onclick = function () { var r = collect(); if (!r.title) { U.toast('Description is required', 'error'); return; } var l = list(); r.id = 'EXP-2027-' + String(l.length + 1).padStart(4, '0'); r.status = 'PENDING'; r.createdAt = new Date().toISOString(); r.history = [{ action: 'RAISED', role: ROLE, at: r.createdAt }]; l.unshift(r); store(l); var ev = ExpenseEngine.evaluate(r); if (ev.role) LOS_DB.appendNotification({ role: ev.role, message: 'Expense request ' + r.id + ' awaiting your approval', caseId: null }); U.closeModal(); U.toast('Request ' + r.id + ' raised → ' + (ev.authority || '')); R.expenses(); };
      }
      form();
    };
  };

  /* =================================================================== POLICY CONFIGURATION */
  R.config = function () {
    function rules() { try { var r = JSON.parse(localStorage.getItem('pm_rules')); if (r && r.length) return r; } catch (e) {} return JSON.parse(JSON.stringify(P.rules)); }
    function store(r) { localStorage.setItem('pm_rules', JSON.stringify(r)); }
    function hist() { try { return JSON.parse(localStorage.getItem('pm_rules_history')) || []; } catch (e) { return []; } }
    var admin = ROLE === 'ADMIN';
    var F = '';
    main.innerHTML = '<div class="card mb-4"><div class="flex flex-wrap items-center gap-2"><div class="font-semibold text-slate-700">Central policy rules (versioned)</div><div class="flex-1"></div><select class="form-select w-auto" id="fs">' + opts(['ACTIVE', 'DRAFT_PENDING_CONFIRMATION', 'PENDING_CLARIFICATION'], '', 'All statuses') + '</select>' + (admin ? '<button class="btn-outline btn-sm" id="rst">Restore extracted defaults</button>' : '') + '</div>' +
      '<div class="text-xs text-slate-500 mt-1">Every rule carries ID, source document, page/section, effective date, value, status, version and updated-by. Calculations read these values at run time. ' + (admin ? 'As System Admin you may edit values (a new version is created) or activate a DRAFT rule — activation requires a formal confirmation reference.' : 'Editing is restricted to System Admin.') + ' No proposed DOA rule becomes ACTIVE without confirmation.</div></div><div class="card mb-4" id="t"></div><div class="card"><div class="font-semibold text-sm mb-2">Change history</div><div id="h"></div></div>';
    var t = U.table(document.getElementById('t'), { rows: function () { return rules().filter(function (r) { return !F || r.status === F; }); }, exportName: 'PM_Policy_Rules', pageSize: 15, cols: [
      { key: 'id', label: 'Rule ID' }, { key: 'description', label: 'Description' }, { key: 'source', label: 'Source' }, { key: 'page', label: 'Page / §' }, { key: 'effectiveDate', label: 'Effective' },
      { key: 'value', label: 'Value', text: function (r) { return typeof r.value === 'object' ? JSON.stringify(r.value) : String(r.value); } }, { key: 'status', label: 'Status', html: function (r) { return U.chip(r.status); }, text: function (r) { return r.status; } },
      { key: 'version', label: 'Ver.' }, { key: 'updatedBy', label: 'Updated by', text: function (r) { return r.updatedBy + ' · ' + (r.updatedAt || '').slice(0, 10); } },
      { key: 'o', label: '', html: function (r) { return admin ? '<button class="btn-outline btn-sm" data-ed="' + esc(r.id) + '">Edit</button>' + (r.status === 'DRAFT_PENDING_CONFIRMATION' ? ' <button class="btn-success btn-sm" data-ac="' + esc(r.id) + '">Activate</button>' : '') : ''; }, text: function () { return ''; } }] });
    document.getElementById('fs').onchange = function (e) { F = e.target.value; t.render(); };
    U.table(document.getElementById('h'), { rows: hist, exportName: 'PM_Rule_History', cols: [{ key: 'at', label: 'When', text: function (x) { return (x.at || '').slice(0, 16).replace('T', ' '); } }, { key: 'id', label: 'Rule' }, { key: 'change', label: 'Change' }, { key: 'from', label: 'From', text: function (x) { return JSON.stringify(x.from); } }, { key: 'to', label: 'To', text: function (x) { return JSON.stringify(x.to); } }, { key: 'by', label: 'By' }, { key: 'reason', label: 'Reason / reference' }] });
    function logH(e) { var h = hist(); h.unshift(e); localStorage.setItem('pm_rules_history', JSON.stringify(h)); }
    var rs = document.getElementById('rst'); if (rs) rs.onclick = function () { if (!confirm('Restore all rules to the values extracted from the policy documents? History is kept.')) return; localStorage.removeItem('pm_rules'); logH({ at: new Date().toISOString(), id: '*', change: 'RESTORE DEFAULTS', from: '', to: '', by: Permissions.roleLabel(ROLE), reason: 'Restore' }); R.config(); };
    main.addEventListener('click', function (e) {
      var ed = e.target.closest('[data-ed]'), ac = e.target.closest('[data-ac]');
      if (ed) {
        var all = rules(), r = all.find(function (x) { return x.id === ed.getAttribute('data-ed'); });
        U.modal('<div class="font-semibold mb-2">Edit ' + esc(r.id) + '</div><div class="text-xs text-slate-500 mb-3">' + esc(r.description) + ' — ' + esc(r.source + ' ' + r.page) + '</div><label class="form-label">Value (JSON for objects)</label><textarea class="form-input" id="rv" rows="3">' + esc(typeof r.value === 'object' ? JSON.stringify(r.value) : r.value) + '</textarea><label class="form-label mt-2">Effective date</label><input type="date" class="form-input" id="rd" value="' + esc(r.effectiveDate) + '"><label class="form-label mt-2">Reason / circular reference (mandatory)</label><input class="form-input" id="rr"><div class="flex justify-end gap-2 mt-4"><button class="btn-outline btn-sm" onclick="PMUI.closeModal()">Cancel</button><button class="btn-primary btn-sm" id="rsave">Save as new version</button></div>');
        document.getElementById('rsave').onclick = function () {
          var raw = document.getElementById('rv').value, reason = document.getElementById('rr').value; if (!reason) { U.toast('Reason / reference is mandatory', 'error'); return; }
          var val; try { val = JSON.parse(raw); } catch (x) { val = raw; }
          logH({ at: new Date().toISOString(), id: r.id, change: 'VALUE v' + r.version + '→v' + (r.version + 1), from: r.value, to: val, by: Permissions.roleLabel(ROLE), reason: reason });
          r.value = val; r.effectiveDate = document.getElementById('rd').value; r.version++; r.updatedBy = Permissions.roleLabel(ROLE); r.updatedAt = new Date().toISOString();
          store(all); LOS_DB.appendAudit({ caseId: r.id, actorRole: ROLE, actorLabel: Permissions.roleLabel(ROLE), action: 'PM:RULE_UPDATED', detail: reason }); U.closeModal(); U.toast(r.id + ' updated to v' + r.version); R.config();
        };
      }
      if (ac) {
        var all2 = rules(), r2 = all2.find(function (x) { return x.id === ac.getAttribute('data-ac'); });
        var refNo = prompt('Activating ' + r2.id + ' makes it effective company policy.\nEnter the formal approval / Board / committee confirmation reference:');
        if (!refNo) { U.toast('Not activated — confirmation reference required', 'warn'); return; }
        logH({ at: new Date().toISOString(), id: r2.id, change: 'STATUS ' + r2.status + '→ACTIVE', from: r2.status, to: 'ACTIVE', by: Permissions.roleLabel(ROLE), reason: refNo });
        r2.status = 'ACTIVE'; r2.confirmationRef = refNo; r2.version++; r2.updatedBy = Permissions.roleLabel(ROLE); r2.updatedAt = new Date().toISOString(); store(all2); U.toast(r2.id + ' activated'); R.config();
      }
    });
  };

  /* =================================================================== GAP ANALYSIS */
  R.gap = function () {
    main.innerHTML = '<div class="card mb-4"><div class="font-semibold text-slate-700 mb-1">Policy mapping & gap analysis</div><div class="text-xs text-slate-500 mb-3">Existing system vs policy requirement, change made and test reference.</div><div id="g"></div></div>' +
      '<div class="card mb-4"><div class="font-semibold text-slate-700 mb-1">Ambiguities, conflicts & items pending company confirmation</div><div class="text-xs text-slate-500 mb-3">Conflicting rules are NOT silently resolved — the affected rule is held PENDING_CLARIFICATION.</div><div id="a"></div></div>' +
      '<div class="card"><div class="font-semibold text-slate-700 mb-3">Security-wise forms mapping (POL p.5–6)</div><div id="f"></div></div>';
    U.table(document.getElementById('g'), { rows: function () { return P.gapAnalysis; }, exportName: 'PM_Gap_Analysis', pageSize: 25, cols: [{ key: 'ref', label: 'Policy ref' }, { key: 'requirement', label: 'Requirement' }, { key: 'existing', label: 'Existing system' }, { key: 'gap', label: 'Gap' }, { key: 'change', label: 'Change made' }, { key: 'status', label: 'Status', html: function (r) { return U.chip(r.status, r.status === 'Completed' ? 'chip-green' : 'chip-purple'); }, text: function (r) { return r.status; } }, { key: 'testId', label: 'Test' }, { key: 'where', label: 'Screen', html: function (r) { return '<a class="text-blue-700" href="' + esc(r.where) + '">' + esc(r.where) + '</a>'; }, text: function (r) { return r.where; } }] });
    U.table(document.getElementById('a'), { rows: function () { return P.ambiguities; }, exportName: 'PM_Ambiguities', pageSize: 25, cols: [{ key: 'id', label: 'ID' }, { key: 'severity', label: 'Severity', html: function (r) { return U.chip(r.severity, r.severity === 'High' ? 'chip-red' : r.severity === 'Medium' ? 'chip-orange' : 'chip-slate'); }, text: function (r) { return r.severity; } }, { key: 'docs', label: 'Documents' }, { key: 'issue', label: 'Issue' }, { key: 'handling', label: 'System handling' }] });
    U.table(document.getElementById('f'), { rows: function () { return P.securityTypes; }, exportName: 'PM_Security_Forms', pageSize: 20, cols: [{ key: 'name', label: 'Security' }, { key: 'category', label: 'Category' }, { key: 'accepted', label: 'Accepted value' }, { key: 'forms', label: 'Security-specific forms', text: function (s) { return (s.forms || []).join(', ') || '—'; } }, { key: 'ref', label: 'Reference' }, { key: 'status', label: 'Status', html: function (s) { return U.chip(s.status); }, text: function (s) { return s.status; } }] });
  };

  /* =================================================================== FUNCTIONAL TESTS */
  R.tests = function () {
    main.innerHTML = '<div class="card mb-4"><div class="flex items-center gap-3"><div class="font-semibold text-slate-700">In-browser functional test suite</div><div class="flex-1"></div><button class="btn-primary btn-sm" id="run">▶ Run all tests</button></div><div class="text-xs text-slate-500 mt-1">Runs against a temporary copy of the DEMO data (your local changes are restored afterwards). Each test asserts a policy rule end-to-end through PolicyEngine / PMStore.</div><div id="sum" class="mt-3"></div></div><div class="card" id="res"></div>';
    document.getElementById('run').onclick = run;
    run();
    function run() {
      var backup = { apps: localStorage.getItem('pm_apps'), exp: localStorage.getItem('pm_expenses'), rules: localStorage.getItem('pm_rules'), v: localStorage.getItem('pm_schema_version') };
      localStorage.removeItem('pm_rules'); PMStore.reseed();
      var results = [];
      function T(id, name, fn) { try { var r = fn(); results.push({ id: id, name: name, ok: r === true, detail: r === true ? '' : String(r) }); } catch (e) { results.push({ id: id, name: name, ok: false, detail: 'Exception: ' + e.message }); } }
      function eq(a, b, m) { return a === b ? true : (m || '') + ' expected ' + JSON.stringify(b) + ' got ' + JSON.stringify(a); }
      function g(n) { return PMStore.get('PM-2027-' + String(n).padStart(4, '0')); }
      function clone(o) { return JSON.parse(JSON.stringify(o)); }
      var p = { existingEmi: 6000, existingChit: 4000, proposedInstalment: 20000, income: 50000 };
      T('T-01', 'Subscriber classification becomes Prized-Paid on disbursement', function () { return eq(g(20).subscriberStatus, 'Prized-Paid'); });
      T('T-02', 'GN-2 checklist incomplete blocks submission', function () { var a = clone(g(2)); a.kycDocs = []; return PMStore.submitBlockers(a).some(function (b) { return /GN-2/.test(b); }) || 'no KYC blocker'; });
      T('T-03', 'FOIR formula (EMI + chit + proposed) / income × 100', function () { return eq(E.foir(p).pct, 60); });
      T('T-04', 'FOIR band boundaries A ≤ 60, B ≤ 90, C > 90', function () { return eq([E.foirBand(60), E.foirBand(60.01), E.foirBand(90), E.foirBand(90.01)].join(), 'A,B,B,C'); });
      T('T-05', 'Variable income excluded; spouse income added when included', function () { return eq(E.foir({ existingEmi: 10000, income: 60000, variableIncome: 10000, spouseIncluded: true, spouseIncome: 50000 }).pct, 10); });
      T('T-06', 'FOIR > 250% → Personal Surety NOT_ELIGIBLE', function () { var s = E.suretyAssess(g(21)); return s.result === 'NOT_ELIGIBLE' && s.blocks.some(function (b) { return /250%/.test(b); }) || s.result; });
      T('T-07', 'Gold = (gross − stones) net weight × approved per-gram rate; < 22K not eligible', function () { var v = E.securityValue({ type: 'GOLD', grossWeight: 10, stoneWeight: 1, purity: 22, rate: 6800, signatureTallied: true, weightsCrossChecked: true }, g(1)); var low = E.securityValue({ type: 'GOLD', grossWeight: 10, stoneWeight: 1, purity: 18, rate: 6800 }, g(1)); return v.eligible === 9 * 6800 && low.eligible === 0 || v.eligible + '/' + low.eligible; });
      T('T-08', 'LI uses surrender value, not sum assured', function () { var v = E.securityValue({ type: 'LI', surrenderValue: 300000, sumAssured: 900000, policyType: 'Endowment / Traditional', surrenderConfirmed: true }, g(3)); return eq(v.eligible, 300000); });
      T('T-09', 'BG at 100% face value; co-operative bank blocked', function () { var v = E.securityValue({ type: 'BG', faceValue: 500000, bankType: 'Co-operative' }, g(4)); return v.eligible === 500000 && v.checks.some(function (c) { return !c.ok && c.severity === 'block'; }) || 'no block'; });
      T('T-10', 'FD uses principal not maturity value', function () { var v = E.securityValue({ type: 'FD', principal: 400000, maturityValue: 480000, bankType: 'Scheduled Bank (non co-operative)', lienConfirmed: true }, g(2)); return eq(v.eligible, 400000); });
      T('T-11', 'Chit passbook = paid (excl. dividend) − 5.9% of chit value', function () { var v = E.securityValue({ type: 'CHIT', chitValue: 500000, amountPaid: 200000, dividendIncluded: 20000, chitState: 'Active Non-Prized' }, g(5)); return eq(Math.round(v.eligible), Math.round(180000 - 0.059 * 500000)); });
      T('T-12', 'Shares = qty × 6-month avg × 50%', function () { var v = E.securityValue({ type: 'SHARES', scrips: [{ qty: 100, avg6m: 1000, index: 'NIFTY 100' }] }, g(7)); return eq(v.eligible, 50000); });
      T('T-13', 'Single scrip > 40% of FL raises DEMAT-2', function () { return (g(7).deviations || []).some(function (d) { return d.code === 'DEMAT-2' && d.active !== false; }) || 'DEMAT-2 missing'; });
      T('T-14', 'Mortgage FSV 130% → MORT-3 at L5', function () { var d = g(18).deviations.find(function (x) { return x.code === 'MORT-3'; }); return d && d.authority === 'L5' || 'MORT-3 not L5'; });
      T('T-15', 'Mortgage legal not cleared blocks checker', function () { var a = clone(g(18)); a.securities[0].legal.status = 'PENDING'; return PMStore.checkBlockers(a).some(function (b) { return /legal/i.test(b); }) || 'no legal blocker'; });
      T('T-16', 'Surety matrix Cat 1 · Band A · ≤5 L = 2 guarantors, property NM', function () { var c = P.suretyMatrix[1].A[0]; return c.g === 2 && c.p == null || JSON.stringify(c); });
      T('T-17', 'Surety matrix Cat 3 · Band C · >25 L = 5 guarantors, 4 properties', function () { var c = P.suretyMatrix[3].C[3]; return c.g === 5 && c.p === 4 || JSON.stringify(c); });
      T('T-18', 'FL slab boundaries (5 L / 10 L / 25 L)', function () { return eq([E.flSlab(500000).idx, E.flSlab(500001).idx, E.flSlab(1000000).idx, E.flSlab(2500001).idx].join(), '0,1,1,3'); });
      T('T-19', 'Surety Cat-1 case is assessed and eligible', function () { var s = E.suretyAssess(g(9)); return s.category === 1 && s.result !== 'NOT_ELIGIBLE' || s.category + ' ' + s.result; });
      T('T-20', 'Band C subscriber case maps to band C cell', function () { return eq(E.suretyAssess(g(12)).cell === P.suretyMatrix[E.suretyAssess(g(12)).category].C[E.flSlab(E.futureLiability(g(12))).idx], true); });
      T('T-21', 'Spouse guarantor not counted', function () { var a = clone(g(9)); a.guarantors[0].relation = 'Spouse'; return E.suretyAssess(a).guarantors[0].countsForGuarantor === false || 'spouse counted'; });
      T('T-22', 'Guarantor suit-filed → ineligible', function () { var a = clone(g(9)); a.guarantors[0].credit = { suitFiled: true }; return E.suretyAssess(a).guarantors[0].eligible === false || 'still eligible'; });
      T('T-23', 'One guarantor short → PS-1 (L4)', function () { var d = g(14).deviations.find(function (x) { return x.code === 'PS-1'; }); return d && d.authority === 'L4' || JSON.stringify(g(14).deviations.map(function (x) { return x.code; })); });
      T('T-24', 'Property shortfall by one → PS-7', function () { return g(15).deviations.some(function (x) { return x.code === 'PS-7'; }) || 'PS-7 missing'; });
      T('T-25', 'Negative: subscriber suit-filed → rejection', function () { return E.negativeScoring(g(19)).reject === true || 'not rejected'; });
      T('T-26', 'Negative: PRL + CC3 → 3 additional sureties', function () { return eq(E.negativeScoring(g(13)).additional, 3); });
      T('T-27', 'Negative: cheque bounces > 2 → +1 surety', function () { return E.negativeScoring(g(14)).additional >= 1 || 'no addition'; });
      T('T-28', 'Write-off solely from CC annual fee is ignored', function () { var a = clone(g(9)); a.subscriber.credit = { writtenOff: true, writtenOffCCFeeOnly: true }; return E.negativeScoring(a).reject === false || 'rejected'; });
      T('T-29', 'DOA: FL ₹10 L secured → L1; ₹10 L unsecured → L2 (draft)', function () { return eq(E.standardLevel(1000000, 'Secured') + E.standardLevel(1000000, 'Unsecured'), 'L1L2'); });
      T('T-30', 'DOA: approval basis is FL, not prize money', function () { var a = g(1); return E.routing(a).fl === E.futureLiability(a) || 'basis mismatch'; });
      T('T-31', 'Routing flagged as DRAFT (proposed DOA)', function () { return E.routing(g(1)).draft === true || 'not draft'; });
      T('T-32', 'Deviation raises approver to deviation authority', function () { return eq(E.routing(g(18)).approverLevel, 'L5'); });
      T('T-33', 'Lower role cannot approve deviation', function () { var r = PMStore.decideDeviation(g(18).id, 'MORT-3', 'APPROVED', 'L2_RM', 'x'); return r.ok === false || 'approved by L2'; });
      T('T-34', 'Approval blocked while deviation pending (no bypass)', function () { var r = PMStore.act(g(18).id, 'approve', 'L5_CBO', 'try'); return r.ok === false && /cannot be bypassed/.test(r.error) || r.error || 'approved'; });
      T('T-35', 'Authorised deviation approval then approval succeeds', function () { var r1 = PMStore.decideDeviation(g(18).id, 'MORT-3', 'APPROVED', 'L5_CBO', 'ok'); var r2 = PMStore.act(g(18).id, 'approve', 'L5_CBO', 'ok'); return r1.ok && r2.ok || (r1.error || r2.error); });
      T('T-36', 'Wrong role cannot act on pending step', function () { var r = PMStore.act(g(1).id, 'approve', 'FC', ''); return r.ok === false || 'allowed'; });
      T('T-37', 'Return needs remarks; resubmission restarts at checker', function () { var r0 = PMStore.act(g(1).id, 'return', 'L1_BM', ''); var r1 = PMStore.act(g(1).id, 'return', 'L1_BM', 'Need clarification'); var r2 = PMStore.act(g(1).id, 'submit', 'BI', ''); return !r0.ok && r1.ok && r2.ok && g(1).approval.stepIdx === 1 || [r0.ok, r1.ok, r2.error].join('|'); });
      T('T-38', 'PMMD-02 scrutiny open item blocks disbursement', function () { var a = g(17); a.voucher.remittanceDate = a.voucher.voucherDate; a.voucher.utr = 'UTRTEST1'; a.voucher.bank.verified = false; PMStore.save(a); var r = PMStore.act(a.id, 'disburse', 'DISB', ''); return r.ok === false && /scrutiny/i.test(r.error) || r.error || 'disbursed'; });
      T('T-39', 'Voucher date ≠ remittance date blocks disbursement', function () { var a = g(17); a.voucher.bank.verified = true; a.voucher.remittanceDate = '2099-01-01'; PMStore.save(a); var r = PMStore.act(a.id, 'disburse', 'DISB', ''); return r.ok === false && /differs/.test(r.error) || r.error || 'disbursed'; });
      T('T-40', 'Matching dates + UTR + clean scrutiny → disbursed', function () { var a = g(17); a.voucher.remittanceDate = a.voucher.voucherDate; PMStore.save(a); var r = PMStore.act(a.id, 'disburse', 'DISB', ''); return r.ok && g(17).subscriberStatus === 'Prized-Paid' || r.error; });
      T('T-41', 'Custody records are dual and indexed', function () { return g(20).custody.every(function (c) { return c.dual && c.indexNo && c.receivedBy !== c.verifiedBy; }) || 'not dual'; });
      T('T-42', 'Non-prized waiver ₹14,000 → Zonal Manager', function () { return eq(ExpenseEngine.evaluate({ kind: 'NP_WAIVER', amount: 14000, priorWaivers: 0, justification: 'x' }).authority, 'Zonal Manager'); });
      T('T-43', 'Prized-paid waiver blocked when overdue exists', function () { return ExpenseEngine.evaluate({ kind: 'PP_WAIVER', amount: 6000, totalInterest: 41000, overdue: 12500 }).permitted === false || 'permitted'; });
      T('T-44', 'Electricity bill > 120% of 3-month average routes to abnormal authority', function () { var e = ExpenseEngine.evaluate({ kind: 'EXPENSE', headSl: 11, amount: 14800, avgPrev3: 10500 }); return /Abnormal/.test(e.reasons.join()) || e.reasons.join(); });
      T('T-45', 'Branch monthly head limit exceeded → exception', function () { return ExpenseEngine.evaluate({ kind: 'BRANCH_MONTHLY', branchCategory: 'D', spend: [12000, 0, 0], pettyCash: 0 }).permitted === false || 'permitted'; });
      T('T-46', 'Dashboard data: every demo app has pending-stage flags and is DEMO', function () { return PMStore.all().length >= 20 && PMStore.all().every(function (a) { return E.pendingFlags(a) && (a.demo || a.scenario); }) || 'fail'; });
      T('T-47', 'Policy config: value override changes calculation; DOA rules start as DRAFT', function () { var r = clone(P.rules); r.find(function (x) { return x.id === 'POL-FOIR-BAND-A'; }).value = 50; localStorage.setItem('pm_rules', JSON.stringify(r)); var band = E.foirBand(55); localStorage.removeItem('pm_rules'); var draft = P.rules.filter(function (x) { return /^DOA-/.test(x.id); }).every(function (x) { return x.status !== 'ACTIVE'; }); return band === 'B' && draft || 'band ' + band + ' draft ' + draft; });
      T('T-48', 'PMMP-03 is not generated (source defect flagged)', function () { var f = E.requiredForms(g(8)).find(function (x) { return x.code === 'PMMP-03'; }); return f && f.sourceDefect && !PM_FORM_TEXT['PMMP-03'] || 'PMMP-03 generated'; });
      T('T-49', 'KYC uploaded allows Maker submit but blocks Checker until verified', function () { var a = clone(g(2)); a.kycDocs.forEach(function (d) { d.status = 'UPLOADED'; }); var sb = PMStore.submitBlockers(clone(a)).some(function (x) { return /GN-2/.test(x); }); var cb = PMStore.checkBlockers(a).some(function (x) { return /GN-2/.test(x); }); return !sb && cb || 'submitBlock ' + sb + ' checkBlock ' + cb; });
      T('T-50', 'Rejected KYC document blocks submission until re-uploaded', function () { var a = clone(g(2)); a.kycDocs.forEach(function (d) { if (d.party === 'SB') d.status = 'REJECTED'; }); return PMStore.submitBlockers(a).some(function (x) { return /GN-2/.test(x); }) || 'not blocked'; });
      // restore
      function put(k, v) { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); }
      put('pm_apps', backup.apps); put('pm_expenses', backup.exp); put('pm_rules', backup.rules); put('pm_schema_version', backup.v);
      var pass = results.filter(function (r) { return r.ok; }).length;
      window.PM_TEST_RESULTS = results;
      document.getElementById('sum').innerHTML = '<span class="text-2xl font-black ' + (pass === results.length ? 'text-green-700' : 'text-red-700') + '">' + pass + ' / ' + results.length + ' passed</span> <span class="text-xs text-slate-500">' + new Date().toLocaleString() + '</span>';
      document.getElementById('res').innerHTML = '<table class="los-table"><thead><tr><th>ID</th><th>Test</th><th>Result</th><th>Detail</th></tr></thead><tbody>' + results.map(function (r) { return '<tr><td>' + r.id + '</td><td>' + esc(r.name) + '</td><td>' + (r.ok ? U.chip('PASS', 'chip-green') : U.chip('FAIL', 'chip-red')) + '</td><td class="text-xs text-red-700">' + esc(r.detail) + '</td></tr>'; }).join('') + '</tbody></table>';
    }
  };

  (R[PAGE] || function () { main.innerHTML = '<div class="card">Unknown page</div>'; })();
})();
