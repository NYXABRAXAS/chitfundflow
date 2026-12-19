/* pm-app-page.js — Prize Money application workspace (Modules 1–12 on one application). */
(function () {
  var E = PolicyEngine, P = PM_POLICY, U = PMUI, esc = U.esc, inr = E.inr;
  var ctx = U.shell('Prize Money Application', 'Home › Prize Money (Policy 2027) › Application');
  var ROLE = ctx.session.role, main = ctx.main;
  var A, TAB = location.hash ? location.hash.slice(1) : 'overview';

  if (U.qs('new')) {
    if (ROLE !== 'BI' && ROLE !== 'ADMIN') { main.innerHTML = '<div class="card">Only the Maker (Branch Initiator / Processing Officer) can create a Prize Money application. Switch role from the header menu.</div>'; return; }
    if (ROLE === 'ADMIN') { main.innerHTML = '<div class="card">System Admin has read-only access to applications (role segregation). Log in as Branch Initiator to create.</div>'; return; }
    var nb = PMStore.blank(ROLE); PMStore.log(nb, ROLE, 'CREATED', 'New application created'); PMStore.save(nb);
    location.replace('pm-application.html?id=' + nb.id + '#customer'); return;
  }
  A = PMStore.get(U.qs('id'));
  if (!A) { main.innerHTML = '<div class="card">Application not found. <a class="text-blue-600" href="pm-applications.html">Back to list</a></div>'; return; }

  function canEdit() { return PMStore.roleCanEdit(A, ROLE); }
  var VERIFIERS = ['FC', 'BS', 'L1_BM', 'HUB'];
  function canVerify() { return VERIFIERS.indexOf(ROLE) !== -1 && ['DRAFT', 'RETURNED', 'IN_APPROVAL'].indexOf(A.approval.status) !== -1; }
  function get(obj, path) { return path.split('.').reduce(function (o, k) { return o == null ? undefined : o[k]; }, obj); }
  function set(obj, path, v) { var ks = path.split('.'); var o = obj; for (var i = 0; i < ks.length - 1; i++) { if (o[ks[i]] == null) o[ks[i]] = {}; o = o[ks[i]]; } o[ks[ks.length - 1]] = v; }
  function save(msg) { PMStore.save(A); A = PMStore.get(A.id); render(); if (msg) U.toast(msg); }

  /* ---------------------------------------------------------- field rendering */
  function field(f, obj, prefix, disabled) {
    var path = (prefix ? prefix + '.' : '') + f.k, v = get(obj, f.k);
    var dis = disabled ? ' disabled' : '';
    var attr = ' data-bind="' + path + '" data-type="' + (f.t || 'text') + '"' + dis;
    var inner;
    if (f.t === 'cb') return '<label class="flex items-center gap-2 text-xs text-slate-700 mt-5"><input type="checkbox"' + attr + (v ? ' checked' : '') + '> ' + esc(f.l) + '</label>';
    if (f.t === 'select') inner = '<select class="form-select"' + attr + '>' + f.o.map(function (o) { return '<option' + (String(v) === String(o) ? ' selected' : '') + '>' + esc(o) + '</option>'; }).join('') + '</select>';
    else inner = '<input class="form-input" type="' + (f.t === 'number' ? 'number' : f.t === 'date' ? 'date' : 'text') + '"' + attr + ' value="' + esc(v == null ? '' : v) + '"' + (f.ph ? ' placeholder="' + esc(f.ph) + '"' : '') + '>';
    return '<div><label class="form-label">' + esc(f.l) + (f.req ? ' *' : '') + '</label>' + inner + (f.h ? '<div class="text-[10px] text-slate-400 mt-0.5">' + esc(f.h) + '</div>' : '') + '</div>';
  }
  function fields(list, obj, prefix, disabled) { return '<div class="grid-auto">' + list.map(function (f) { return field(f, obj, prefix, disabled); }).join('') + '</div>'; }
  function bind(root, target, after) {
    root.querySelectorAll('[data-bind]').forEach(function (el) {
      el.addEventListener('change', function () {
        var t = el.getAttribute('data-type'), v;
        if (t === 'cb') v = el.checked; else if (t === 'number') v = el.value === '' ? null : parseFloat(el.value); else v = el.value;
        set(target(), el.getAttribute('data-bind'), v);
        if (after) after(); else save();
      });
    });
  }

  var EMP = ['Government', 'Defence', 'Public Sector', 'Private', 'Business', 'Professional', 'Agriculture', 'Other'];
  var CUSTOMER_F = [
    { k: 'customer.id', l: 'Customer ID' }, { k: 'customer.name', l: 'Customer name', req: 1 }, { k: 'customer.mobile', l: 'Mobile number' }, { k: 'customer.pan', l: 'PAN' },
    { k: 'customer.aadhaarRef', l: 'Aadhaar / KYC reference (masked)' }, { k: 'customer.customerType', l: 'Customer type (GN-2)', t: 'select', o: P.customerTypes },
    { k: 'customer.category', l: 'Customer category', t: 'select', o: ['Individual', 'Sole Proprietorship', 'Partnership Firm', 'LLP', 'Company', 'Trust', 'Society', 'Others'] },
    { k: 'customer.dob', l: 'Date of birth', t: 'date' }, { k: 'customer.address', l: 'Address' },
    { k: 'branch', l: 'Branch', t: 'select', o: PMStore.all().map(function (x) { return x.branch; }).filter(function (b, i, arr) { return arr.indexOf(b) === i; }) },
    { k: 'branchCategory', l: 'Branch category (ATO A–E)', t: 'select', o: ['A', 'B', 'C', 'D', 'E'] }, { k: 'region', l: 'Region' }, { k: 'zone', l: 'Zone' },
    { k: 'rm.name', l: 'Employee / Relationship Manager' }, { k: 'rm.empId', l: 'Employee ID' }
  ];
  var CHIT_F = [
    { k: 'chit.groupNo', l: 'Chit group number', req: 1 }, { k: 'chit.ticketNo', l: 'Ticket number', req: 1 }, { k: 'chit.regNo', l: 'Chit registration no.' },
    { k: 'chit.chitValue', l: 'Chit value (₹)', t: 'number' }, { k: 'chit.periodMonths', l: 'Chit period (months)', t: 'number' }, { k: 'chit.monthlyInstalment', l: 'Monthly instalment (₹)', t: 'number' },
    { k: 'chit.auctionDate', l: 'Auction date', t: 'date', req: 1 }, { k: 'chit.bidDiscount', l: 'Bid / discount (₹)', t: 'number' }, { k: 'chit.prizeMoney', l: 'Prize money (₹)', t: 'number' },
    { k: 'chit.instalmentsPaid', l: 'Instalments paid', t: 'number' }, { k: 'chit.remainingInstalments', l: 'Remaining instalments', t: 'number' },
    { k: 'chit.futureLiability', l: 'Future Liability override (₹)', t: 'number', h: 'Blank = remaining instalments × monthly instalment' },
    { k: 'chit.terminationDate', l: 'Chit termination date', t: 'date' }, { k: 'chit.chitStatus', l: 'Chit status', t: 'select', o: ['Running', 'Terminated'] },
    { k: 'subscriberStatus', l: 'Subscriber classification', t: 'select', o: ['Non-Prized', 'Prized-Unpaid', 'Prized-Paid'], h: 'POL §1.1 — becomes Prized-Paid on disbursement' }
  ];
  function personFields(isSb) {
    var f = [
      { k: 'name', l: 'Name', req: 1 }, { k: 'pan', l: 'PAN' }, { k: 'mobile', l: 'Mobile' },
      { k: 'employment', l: 'Employment / profile', t: 'select', o: EMP }, { k: 'netMonthly', l: 'Verified monthly net income (₹)', t: 'number' },
      { k: 'variableIncome', l: 'Variable income included above (₹) – excluded', t: 'number', h: 'Incentives, bonus, overtime (POL note iii)' },
      { k: 'existingEmi', l: 'Existing EMI (₹/month)', t: 'number' }, { k: 'existingChit', l: 'Existing chit obligations (₹/month)', t: 'number' },
      { k: 'otherCommitments', l: 'Other financial commitments (₹/month)', t: 'number', h: 'Disclosed (GN-2 B7); not in POL FOIR formula' },
      { k: 'serviceYears', l: 'Continuous service (yrs)', t: 'number' }, { k: 'businessYears', l: 'Business existence (yrs)', t: 'number' },
      { k: 'retirementDate', l: 'Retirement date (Govt)', t: 'date' }, { k: 'incomeProof', l: 'Income proof', t: 'select', o: ['Documentary', 'PMMD-06'] }
    ];
    if (!isSb) f = f.concat([
      { k: 'relation', l: 'Relationship with subscriber', t: 'select', o: ['Friend', 'Colleague', 'Relative', 'Neighbour', 'Business Associate', 'Employer/Employee', 'Spouse', 'Blood relative', 'Other'] },
      { k: 'independentIncome', l: 'Independently earning (spouse / blood relative)', t: 'cb' }, { k: 'external', l: 'External guarantor', t: 'cb' },
      { k: 'propertyOnly', l: 'Added only for property (not counted)', t: 'cb' }, { k: 'existingGuaranteeFL', l: 'Existing guarantee FL (₹)', t: 'number' },
      { k: 'suitException', l: 'Request suit-filed / write-off exception (GEN-3/4)', t: 'cb' }]);
    f = f.concat([
      { k: 'credit.suitFiled', l: 'Suit-filed (as borrower)', t: 'cb' }, { k: 'credit.writtenOff', l: 'Loan written-off', t: 'cb' }, { k: 'credit.writtenOffCCFeeOnly', l: 'Write-off only credit-card annual fee', t: 'cb' },
      { k: 'credit.prl', l: 'PRL legal notice', t: 'cb' }, { k: 'credit.cc3', l: 'CC3', t: 'cb' }, { k: 'credit.chequeBounces', l: 'Cheque bounces (count)', t: 'number' },
      { k: 'property.owns', l: 'Owns property', t: 'cb' }, { k: 'property.type', l: 'Property type' }, { k: 'property.value', l: 'Assessed property value (₹)', t: 'number' },
      { k: 'property.encumbrance', l: 'Existing encumbrance (₹)', t: 'number' }, { k: 'property.existingSuretyFL', l: 'FL already secured as surety (₹)', t: 'number', h: 'Deducted (POL note v)' }
    ]);
    return f;
  }
  var SEC_F = {
    GOLD: [{ k: 'grossWeight', l: 'Gross weight (g)', t: 'number' }, { k: 'stoneWeight', l: 'Stones / non-gold weight (g)', t: 'number' }, { k: 'purity', l: 'Purity (carat)', t: 'select', o: [18, 20, 22, 24] },
      { k: 'rate', l: 'Approved per-gram rate (₹)', t: 'number', h: 'Company-approved pledge rate (config POL-GOLD-RATE)' }, { k: 'bulk', l: 'Bulk / large ornaments', t: 'cb' }, { k: 'secondValuation', l: 'Second independent valuation done', t: 'cb' },
      { k: 'signatureTallied', l: 'Pledge-card signature tallied', t: 'cb' }, { k: 'weightsCrossChecked', l: 'Weights / purity cross-checked', t: 'cb' }, { k: 'thirdPartyEmergency', l: 'Third-party pledge/release (emergency) – GOLD-1', t: 'cb' }],
    LI: [{ k: 'insurer', l: 'Insurer' }, { k: 'policyNo', l: 'Policy number' }, { k: 'policyType', l: 'Policy type', t: 'select', o: ['Endowment / Traditional', 'Market-linked'] }, { k: 'sumAssured', l: 'Sum assured (₹) – not used', t: 'number' },
      { k: 'surrenderValue', l: 'Latest surrender value (₹)', t: 'number' }, { k: 'surrenderConfirmed', l: 'Surrender value confirmed with insurer', t: 'cb' }, { k: 'assignmentRegistered', l: 'Assignment registered by insurer', t: 'cb' },
      { k: 'independentVerification', l: 'Independent verification recorded', t: 'cb' }, { k: 'premiumStatusOk', l: 'Premium status verified', t: 'cb' }, { k: 'maturityDate', l: 'Policy maturity date', t: 'date' }, { k: 'maturityArrangement', l: 'Maturity-proceeds retention arranged', t: 'cb' }],
    BG: [{ k: 'bank', l: 'Issuing bank & branch' }, { k: 'bankType', l: 'Bank type', t: 'select', o: ['Scheduled Bank (non co-operative)', 'Co-operative', 'Other'] }, { k: 'bgNo', l: 'BG number' }, { k: 'faceValue', l: 'Face value (₹)', t: 'number' },
      { k: 'validTill', l: 'Valid till (incl. claim period)', t: 'date' }, { k: 'beneficiary', l: 'Beneficiary', t: 'select', o: ['Muthoot Pappachan Chits (India) Pvt. Ltd.', 'Other / incorrect'] }, { k: 'sfmsVerified', l: 'SFMS / bank-visit verified', t: 'cb' }, { k: 'unconditional', l: 'Unconditional & irrevocable', t: 'cb' }],
    FD: [{ k: 'bank', l: 'Bank / NBFC & branch' }, { k: 'bankType', l: 'Issuer type', t: 'select', o: ['Scheduled Bank (non co-operative)', 'MCSL', 'Co-operative', 'Other NBFC'] }, { k: 'fdNo', l: 'FD receipt / account no.' }, { k: 'principal', l: 'Principal (₹)', t: 'number' },
      { k: 'maturityValue', l: 'Maturity value (₹) – not used', t: 'number' }, { k: 'maturityDate', l: 'Maturity date', t: 'date' }, { k: 'lienConfirmed', l: 'Lien confirmed by issuer (PMFD-02)', t: 'cb' }, { k: 'jointHolders', l: 'Joint holders', t: 'cb' },
      { k: 'jointConsent', l: 'All joint holders consented', t: 'cb' }, { k: 'digitalLien', l: 'Digital lien on FDR (co-op)', t: 'cb' }, { k: 'newFromPrize', l: 'New FD created from prize money (PMFD-01 Option A)', t: 'cb' }],
    GCD: [{ k: 'company', l: 'Group company', t: 'select', o: ['MCSL', 'MFL'] }, { k: 'principal', l: 'Principal (₹)', t: 'number' }],
    CHIT: [{ k: 'chitRef', l: 'Pledged chit no. / ticket' }, { k: 'chitValue', l: 'Pledged chit value (₹)', t: 'number' }, { k: 'amountPaid', l: 'Amount paid by subscriber (₹)', t: 'number' },
      { k: 'dividendIncluded', l: 'Dividend included in paid (₹)', t: 'number' }, { k: 'chitState', l: 'Chit status', t: 'select', o: ['Active Non-Prized', 'Prized', 'MRCL-issued', 'Terminated'] }, { k: 'existingLien', l: 'Existing pledge / lien', t: 'cb' }, { k: 'systemMarked', l: 'Pledge marked in system', t: 'cb' }],
    NCD: [{ k: 'issuer', l: 'Issuer' }, { k: 'mpgIssuer', l: 'MPG group company', t: 'cb' }, { k: 'isin', l: 'ISIN' }, { k: 'quantity', l: 'Quantity', t: 'number' }, { k: 'faceValue', l: 'Face value per NCD (₹)', t: 'number' }, { k: 'maturityDate', l: 'Maturity date', t: 'date' }, { k: 'dpConfirmation', l: 'DP pledge confirmation letter', t: 'cb' }],
    SHARES: [{ k: 'dpConfirmation', l: 'DP pledge confirmation letter', t: 'cb' }, { k: 'encumbered', l: 'Any pledge / lien / lock-in / freeze', t: 'cb' }],
    MORTGAGE: [{ k: 'propertyCategory', l: 'Property category', t: 'select', o: P.approvedMortgageCategories.concat(P.otherMortgageCategories) }, { k: 'marketValue', l: 'Market value (₹)', t: 'number' }, { k: 'fsv', l: 'Forced Sale Value (₹)', t: 'number' },
      { k: 'existingEncumbrance', l: 'Existing encumbrance / secured liability (₹)', t: 'number' }, { k: 'distanceKm', l: 'Distance from MChit branch (km)', t: 'number' }, { k: 'hwDistance', l: 'Distance from NH/SH (km)', t: 'number' },
      { k: 'surveyNo', l: 'Survey / sub-division no.' }, { k: 'village', l: 'Village / locality' }, { k: 'district', l: 'District' }, { k: 'extent', l: 'Extent' }, { k: 'usage', l: 'Residential / commercial', t: 'select', o: ['Residential', 'Commercial', 'Mixed'] },
      { k: 'extension', l: 'Extension of existing MODT (PMMP-02)', t: 'cb' }, { k: 'modtRegistration', l: 'MODT registration', t: 'select', o: ['Registered', 'Relaxation requested'] }, { k: 'waiveExternalGuarantor', l: 'Request waiver of external guarantor (MORT-1)', t: 'cb' },
      { k: 'inspectedByBM', l: 'Physical inspection by BM+ (PMMD-07)', t: 'cb' }, { k: 'gpsPhotos', l: 'GPS-tagged photographs', t: 'cb' }, { k: 'gpsCoords', l: 'GPS coordinates' }, { k: 'originalsDeposited', l: 'Original title deeds deposited', t: 'cb' }, { k: 'mortgageCreated', l: 'MODT executed & registered', t: 'cb' }],
    FLDED: [{ k: 'amount', l: 'Amount retained (₹)', t: 'number' }, { k: 'writtenRequest', l: 'Written request (PMMD-01 §B)', t: 'cb' }],
    SURETY: []
  };
  var COMMON_SEC = [{ k: 'label', l: 'Description' }, { k: 'owner', l: 'Owner / holder' }, { k: 'holding', l: 'Holding', t: 'select', o: ['Self', 'Third party'] }, { k: 'relation', l: 'Owner relationship with subscriber' }];

  /* ---------------------------------------------------------- tabs */
  var TABS = [
    ['overview', 'Overview'], ['customer', '1 · Customer & Chit'], ['kyc', '2 · KYC & Docs'], ['income', '3 · Income & FOIR'], ['security', '4 · Security'],
    ['surety', '5 · Personal Surety'], ['negative', '6 · Negative Scoring'], ['mortgage', '7 · Mortgage & Legal'], ['documents', '8 · Documents'],
    ['deviations', '9 · Deviations'], ['approval', '10 · DOA Approval'], ['scrutiny', '11 · Scrutiny & Disbursement'], ['custody', '12 · Safe Custody'], ['audit', 'Audit Trail']
  ];
  function dot(state) { return state == null ? '' : '<span class="dot ' + (state === 'ok' ? 'dot-ok' : state === 'warn' ? 'dot-warn' : 'dot-bad') + '"></span>'; }
  function tabState(k) {
    var pf = E.pendingFlags(A);
    switch (k) {
      case 'kyc': return pf.kyc ? 'bad' : 'ok';
      case 'income': return E.subscriberFoir(A).pct == null ? 'warn' : 'ok';
      case 'security': return pf.shortfall ? 'bad' : (pf.security ? 'warn' : 'ok');
      case 'surety': if (!E.hasType(A, 'SURETY')) return null; var c = E.coverage(A); return c.surety ? (c.surety.result === 'ELIGIBLE' ? 'ok' : c.surety.result === 'NOT_ELIGIBLE' ? 'bad' : 'warn') : 'ok';
      case 'negative': var n = E.negativeScoring(A); return n.reject ? 'bad' : (n.additional || n.waivers.length ? 'warn' : 'ok');
      case 'mortgage': return E.hasType(A, 'MORTGAGE') ? (pf.legal ? 'warn' : 'ok') : null;
      case 'deviations': return (A.deviationBlocks || []).length ? 'bad' : (pf.deviation ? 'warn' : ((A.deviations || []).length ? 'ok' : null));
      case 'scrutiny': return E.scrutiny(A).pass ? 'ok' : 'warn';
    }
    return null;
  }

  function header() {
    var cov = E.coverage(A), sf = E.subscriberFoir(A), rt = E.routing(A);
    var pend = PMStore.pendingRole(A);
    return '<div class="card mb-4 pm-banner-demo border-orange-200"><div class="flex flex-wrap items-start gap-4">' +
      '<div class="flex-1 min-w-[240px]"><div class="flex items-center gap-2 flex-wrap"><span class="text-lg font-bold text-slate-800">' + esc(A.customer.name || '(new applicant)') + '</span>' + U.chip(A.approval.status) + U.chip(A.subscriberStatus, 'chip-purple') + U.chip('DEMO DATA', 'chip-orange') + '</div>' +
      '<div class="text-xs text-slate-600 mt-1">' + esc(A.id) + ' · ' + esc(A.branch) + ' (Cat ' + esc(A.branchCategory) + ') · Chit ' + esc(A.chit.groupNo) + ' / T' + esc(A.chit.ticketNo) + (A.scenario ? ' · Scenario: ' + esc(A.scenario) : '') + '</div>' +
      '<div class="text-xs mt-1"><b>' + esc(PMStore.stageLabel(A)) + '</b>' + (pend ? ' — pending with <b>' + esc(Permissions.roleLabel(pend)) + '</b>' : '') + '</div></div>' +
      '<div class="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">' +
      kpi('Future Liability', inr(cov.fl)) + kpi('FOIR', sf.pct == null ? '—' : sf.pct + '% ' + (sf.band || '')) + kpi('Coverage', cov.status.replace(/_/g, ' ') + ' · ' + cov.pct + '%') + kpi('Approver (draft DOA)', rt.approverLevel + ' · ' + rt.category) +
      '</div></div></div>';
  }
  function kpi(l, v) { return '<div class="bg-white/80 rounded-lg px-3 py-2 border border-slate-200"><div class="text-slate-500">' + esc(l) + '</div><div class="font-bold text-slate-800">' + esc(v) + '</div></div>'; }

  function render() {
    main.innerHTML = header() + '<div class="pm-tabs no-print">' + TABS.map(function (t) { return '<button data-t="' + t[0] + '" class="' + (TAB === t[0] ? 'active' : '') + '">' + esc(t[1]) + dot(tabState(t[0])) + '</button>'; }).join('') + '</div>' +
      '<div class="card rounded-t-none" id="tabBody"></div>';
    main.querySelectorAll('.pm-tabs button').forEach(function (b) { b.onclick = function () { TAB = b.getAttribute('data-t'); history.replaceState(null, '', '#' + TAB); render(); }; });
    var body = document.getElementById('tabBody');
    (R[TAB] || R.overview)(body);
  }
  function editNote() {
    if (canEdit()) return '';
    return '<div class="mb-3 text-xs p-2 rounded bg-slate-50 border border-slate-200 text-slate-600">🔒 Read-only for <b>' + esc(Permissions.roleLabel(ROLE)) + '</b> at this stage (' + esc(PMStore.stageLabel(A)) + '). Data entry is permitted for the Maker while the case is in Draft / Returned.</div>';
  }
  function ref(t) { return '<span class="rule-ref">' + esc(t) + '</span>'; }
  function checkRow(c) {
    var icon = c.ok ? '✔' : c.severity === 'deviation' ? '⚡' : c.severity === 'pending' ? '⏳' : c.severity === 'warn' ? '!' : c.severity === 'clarify' ? '?' : '✖';
    var cls = c.ok ? 'chk-ok' : c.severity === 'deviation' || c.severity === 'warn' || c.severity === 'pending' ? 'chk-warn' : c.severity === 'clarify' ? 'chk-clarify' : 'chk-bad';
    return '<div class="flex items-start gap-2 text-xs py-0.5"><span class="' + cls + ' font-bold w-4">' + icon + '</span><span class="flex-1">' + esc(c.text) + '</span>' + (c.ref ? ref(c.ref) : '') + '</div>';
  }

  /* ---------------------------------------------------------- tab renderers */
  var R = {};
  R.overview = function (el) {
    var sb = PMStore.submitBlockers(JSON.parse(JSON.stringify(A)));
    var sc = E.scrutiny(A), rt = E.routing(A);
    var journey = [['Application', !!A.customer.name && !!A.chit.groupNo], ['KYC', E.kycAssess(A).complete], ['Income/FOIR', E.subscriberFoir(A).pct != null], ['Security', E.coverage(A).status !== 'SHORTFALL'],
      ['Surety', !E.hasType(A, 'SURETY') || (E.coverage(A).surety || {}).result !== 'NOT_ELIGIBLE'], ['Negative', !E.negativeScoring(A).reject], ['Documents', E.requiredForms(A).every(function (f) { return f.executed || !f.supplied || f.sourceDefect || ['PMMD-08', 'PMMD-09', 'PMMD-02'].indexOf(f.code) !== -1; })],
      ['Deviations', !(A.deviations || []).some(function (d) { return d.active !== false && d.status !== 'APPROVED'; }) && !(A.deviationBlocks || []).length], ['DOA approval', ['APPROVED', 'DISBURSED'].indexOf(A.approval.status) !== -1],
      ['Scrutiny', sc.pass], ['Disbursed', A.approval.status === 'DISBURSED'], ['Custody', (A.custody || []).length > 0]];
    el.innerHTML = '<div class="font-semibold text-slate-700 mb-3">Customer journey (POL §1–§6)</div><div class="flex flex-wrap gap-2 mb-5">' + journey.map(function (j, i) {
      return '<div class="step"><span class="n ' + (j[1] ? 'bg-green-600 text-white' : 'bg-slate-200 text-slate-600') + '">' + (j[1] ? '✓' : i + 1) + '</span><span class="' + (j[1] ? 'text-green-700 font-semibold' : 'text-slate-500') + '">' + j[0] + '</span>' + (i < journey.length - 1 ? '<span class="text-slate-300">→</span>' : '') + '</div>';
    }).join('') + '</div>' +
      '<div class="grid md:grid-cols-2 gap-4"><div><div class="font-semibold text-sm mb-2">Policy validation summary</div>' +
      (sb.length ? sb.map(function (b) { return checkRow({ ok: false, text: b, severity: 'block' }); }).join('') : checkRow({ ok: true, text: 'No submission blockers' })) +
      '<div class="font-semibold text-sm mt-4 mb-2">Deviations</div>' + ((A.deviations || []).filter(function (d) { return d.active !== false; }).map(function (d) { return '<div class="text-xs py-0.5">' + U.chip(d.status) + ' <b>' + esc(d.code) + '</b> ' + esc(d.item) + ' → ' + esc(d.authority) + ' & above</div>'; }).join('') || '<div class="text-xs text-slate-400">None</div>') +
      '</div><div><div class="font-semibold text-sm mb-2">Approval routing</div>' + U.draftBanner('') + '<div class="text-xs mb-2">' + esc(rt.basis) + '</div>' +
      rt.chain.map(function (c, i) { var cur = A.approval.status === 'IN_APPROVAL' && A.approval.stepIdx === i; return '<div class="step py-1"><span class="n ' + (i < A.approval.stepIdx || A.approval.status === 'DISBURSED' ? 'bg-green-600 text-white' : cur ? 'bg-blue-600 text-white' : 'bg-slate-200') + '">' + (i + 1) + '</span>' + esc(c.label) + (cur ? ' <b class="text-blue-700">← current</b>' : '') + '</div>'; }).join('') +
      actionBar() + '</div></div>';
    wireActions(el);
  };

  R.customer = function (el) {
    var dis = !canEdit();
    el.innerHTML = editNote() + '<div class="font-semibold text-slate-700 mb-2">Module 1 — Customer details</div>' + fields(CUSTOMER_F, A, '', dis) +
      '<div class="font-semibold text-slate-700 mt-6 mb-2">Chit details</div>' + fields(CHIT_F, A, '', dis) +
      '<div class="mt-4 grid sm:grid-cols-3 gap-3 text-xs">' + kpi('Computed Future Liability', inr(E.futureLiability(A))) + kpi('Chit termination', E.chitTermination(A).toISOString().slice(0, 10)) + kpi('FL slab (Surety Matrix)', E.flSlab(E.futureLiability(A)).label) + '</div>';
    bind(el, function () { return A; }, function () { if (A.customer.name) A.subscriber.name = A.customer.name; save(); });
  };

  R.kyc = function (el) {
    var k = E.kycAssess(A), kLen = E.kycAssess(A, true);
    var up = canEdit() || (ROLE === 'BI' && A.approval.status === 'IN_APPROVAL');
    var ver = canVerify();
    el.innerHTML = '<div class="flex flex-wrap items-center gap-2 mb-3"><div class="font-semibold text-slate-700">Module 2 — GN-2 KYC & Income Documentation</div>' + (k.complete ? U.chip('ALL VERIFIED', 'chip-green') : kLen.complete ? U.chip('UPLOADED – PENDING CHECKER VERIFICATION', 'chip-yellow') : U.chip('INCOMPLETE', 'chip-red')) + ref('POL §3.1; GN-2 Annexure A & B') + '</div>' +
      '<div class="text-xs text-slate-500 mb-3">Checklist is generated dynamically from each party\'s customer type. Income documents apply to Mortgage and Personal Surety cases only (POL p.5–6: income "NA" for liquid securities). All documents must be self-attested. Upload = Maker; Verify / Reject = Checker (FC / BS / BM).</div>' +
      k.parties.map(function (p) {
        return '<div class="border border-slate-200 rounded-xl mb-4"><div class="px-4 py-2 bg-slate-50 rounded-t-xl flex flex-wrap items-center gap-2 text-sm"><b>' + esc(p.party.name || '—') + '</b><span class="text-xs text-slate-500">' + esc(p.party.role) + ' · ' + esc(p.party.type || '') + '</span>' + (p.complete ? U.chip('COMPLETE', 'chip-green') : U.chip('PENDING', 'chip-yellow')) +
          (p.party.key !== 'SB' && !p.party.kycOnly ? '' : '') + '</div><div class="p-3 space-y-3">' + p.sections.map(function (s) {
          return '<div><div class="text-xs font-semibold text-slate-700">' + esc(s.title) + ' ' + (s.complete ? '<span class="chk-ok">✔</span>' : '<span class="chk-bad">✖ ' + esc(s.missing.join('; ')) + '</span>') + '</div><div class="text-[10px] text-slate-500 mb-1">' + esc(s.ruleText) + '</div>' +
            '<div class="overflow-x-auto"><table class="los-table"><tbody>' + s.docs.map(function (d) {
              var rec = (A.kycDocs || []).find(function (x) { return x.party === p.party.key && x.code === d.code; }) || {};
              return '<tr><td class="w-16 text-slate-400">' + d.code + '</td><td>' + esc(d.name) + (d.rule ? ' <span class="text-[10px] text-slate-400">(' + esc(d.rule.replace(/_/g, ' ').replace('OR:', 'or ')) + ')</span>' : '') + '</td><td>' + U.chip(d.status) + (rec.fileName ? '<div class="text-[10px] text-slate-400">' + esc(rec.fileName) + '</div>' : '') + (rec.remarks ? '<div class="text-[10px] text-red-500">' + esc(rec.remarks) + '</div>' : '') + '</td><td class="whitespace-nowrap">' +
                (up && d.status !== 'VERIFIED' ? '<label class="btn-outline btn-sm cursor-pointer">' + (d.status === 'REJECTED' ? 'Re-upload' : 'Upload') + '<input type="file" class="hidden" data-up="' + p.party.key + '|' + d.code + '"></label> ' : '') +
                (ver && d.status === 'UPLOADED' ? '<button class="btn-success btn-sm" data-ver="' + p.party.key + '|' + d.code + '">Verify</button> <button class="btn-danger btn-sm" data-rej="' + p.party.key + '|' + d.code + '">Reject</button>' : '') + '</td></tr>';
            }).join('') + '</tbody></table></div></div>';
        }).join('') + '</div></div>';
      }).join('');
    function doc(key) { var s = key.split('|'); var d = (A.kycDocs || []).find(function (x) { return x.party === s[0] && x.code === s[1]; }); if (!d) { d = { party: s[0], code: s[1], history: [] }; A.kycDocs.push(d); } return d; }
    el.querySelectorAll('[data-up]').forEach(function (inp) { inp.onchange = function () { var f = inp.files[0]; if (!f) return; var d = doc(inp.getAttribute('data-up')); d.status = 'UPLOADED'; d.fileName = f.name + ' (' + Math.round(f.size / 1024) + ' KB)'; d.remarks = ''; d.history.push({ status: 'UPLOADED', by: ROLE, at: new Date().toISOString() }); PMStore.log(A, ROLE, 'KYC_UPLOAD', d.code + ' for ' + d.party + ': ' + f.name); save('Document uploaded — pending verification'); }; });
    el.querySelectorAll('[data-ver]').forEach(function (b) { b.onclick = function () { var d = doc(b.getAttribute('data-ver')); d.status = 'VERIFIED'; d.history.push({ status: 'VERIFIED', by: ROLE, at: new Date().toISOString() }); PMStore.log(A, ROLE, 'KYC_VERIFIED', d.code + ' / ' + d.party); save('Verified'); }; });
    el.querySelectorAll('[data-rej]').forEach(function (b) { b.onclick = function () { var r = prompt('Rejection reason (mandatory):'); if (!r) return; var d = doc(b.getAttribute('data-rej')); d.status = 'REJECTED'; d.remarks = r; d.history.push({ status: 'REJECTED', by: ROLE, at: new Date().toISOString(), remarks: r }); PMStore.log(A, ROLE, 'KYC_REJECTED', d.code + ': ' + r); save('Rejected — Maker must re-upload'); }; });
  };

  function foirBlock(f) {
    var c = f.components;
    return '<div class="grid sm:grid-cols-2 gap-4"><dl class="kv">' +
      '<dt>Gross monthly income</dt><dd>' + inr(c.grossIncome) + '</dd><dt>Less variable income (excluded)</dt><dd>− ' + inr(c.variableExcluded) + '</dd><dt>Spouse income (if eligible)</dt><dd>+ ' + inr(c.spouseIncome) + '</dd><dt>Verified income (denominator)</dt><dd>' + inr(f.denominator) + '</dd>' +
      '<dt>Existing EMI</dt><dd>' + inr(c.existingEmi) + '</dd><dt>Existing chit obligations</dt><dd>' + inr(c.existingChit) + '</dd><dt>Proposed chit instalment</dt><dd>' + inr(c.proposedInstalment) + '</dd><dt>Spouse obligations</dt><dd>' + inr(c.spouseObligations) + '</dd>' +
      '<dt>Other commitments (info)</dt><dd>' + inr(c.otherCommitmentsInfo) + '</dd></dl>' +
      '<div><div class="text-4xl font-black ' + (f.band === 'A' ? 'text-green-600' : f.band === 'B' ? 'text-amber-600' : 'text-red-600') + '">' + (f.pct == null ? '—' : f.pct + '%') + '</div><div class="mt-1">' + U.bandChip(f.band) + (f.psBlocked ? ' ' + U.chip('> 250%: Personal Surety NOT permitted', 'chip-red') : '') + '</div>' +
      '<div class="formula mt-3">' + esc(f.formula) + '</div><div class="mt-2">' + ref(f.ref) + '</div>' +
      '<div class="text-[11px] text-slate-500 mt-2">Bands: A ≤ 60% · B > 60% to ≤ 90% · C > 90% (POL §8.1). Guarantor FOIR assessed the same way (note vii).</div></div></div>';
  }
  R.income = function (el) {
    var dis = !canEdit();
    var f = E.subscriberFoir(A);
    el.innerHTML = editNote() + '<div class="font-semibold text-slate-700 mb-2">Module 3 — Income assessment & FOIR</div>' + foirBlock(f) +
      '<div class="font-semibold text-slate-700 mt-6 mb-2">Subscriber income & profile</div>' + fields(personFields(true), A.subscriber, 'subscriber', dis) +
      '<div class="font-semibold text-slate-700 mt-6 mb-2">Spouse income (POL note xiv)</div>' + fields([{ k: 'spouseIncluded', l: 'Include spouse income in FOIR', t: 'cb' }, { k: 'spouseIncome', l: 'Spouse verified monthly income (₹)', t: 'number' }, { k: 'spouseObligations', l: 'Spouse existing commitments (₹/month)', t: 'number' }, { k: 'additionalIncomeDisclosed', l: 'Additional income disclosed (PMMD-06)', t: 'cb' }], A.subscriber, 'subscriber', dis) +
      '<div class="mt-4 flex items-center gap-3">' + (canVerify() ? '<button class="btn-success btn-sm" id="incVer">' + (A.subscriber.incomeVerified ? '✔ Income verified — undo' : 'Mark income verified (Checker)') + '</button>' : '') + (A.subscriber.incomeVerified ? U.chip('INCOME VERIFIED', 'chip-green') : U.chip('INCOME NOT VERIFIED', 'chip-yellow')) + '</div>';
    bind(el, function () { return A; });
    var iv = document.getElementById('incVer'); if (iv) iv.onclick = function () { A.subscriber.incomeVerified = !A.subscriber.incomeVerified; PMStore.log(A, ROLE, 'INCOME_VERIFICATION', String(A.subscriber.incomeVerified)); save(); };
  };

  R.security = function (el) {
    var cov = E.coverage(A);
    var edit = canEdit();
    el.innerHTML = '<div class="flex flex-wrap items-center gap-2 mb-3"><div class="font-semibold text-slate-700">Module 4 — Security management</div>' + U.chip(cov.status) + ref('POL §5.1, §5.4') + '<div class="flex-1"></div>' +
      (edit ? '<select class="form-select w-auto" id="addType">' + P.securityTypes.map(function (t) { return '<option value="' + t.code + '">' + esc(t.name) + (t.status !== 'ACTIVE' ? ' (pending clarification)' : '') + '</option>'; }).join('') + '</select><button class="btn-primary btn-sm" id="addSec">+ Add security</button>' : '') + '</div>' +
      '<div class="grid grid-cols-2 md:grid-cols-6 gap-3 mb-4 text-xs">' + kpi('Future Liability', inr(cov.fl)) + kpi('Secured eligible', inr(cov.secured)) + kpi('Mortgage eligible', inr(cov.mortgage)) + kpi('Tangible coverage', cov.pct + '%') +
      kpi(cov.suretyCovers ? 'Covered by Personal Surety' : 'Gap / shortfall', inr(cov.suretyCovers || cov.gap)) + kpi('DOA category', cov.category) + '</div>' +
      (cov.cleanLiability ? '<div class="text-xs p-2 mb-3 rounded bg-amber-50 border border-amber-200">Uncovered ' + inr(cov.gap) + ' on Gold security → clean-liability deviation ' + cov.cleanLiability.code + ' (cap ' + inr(cov.cleanLiability.cap) + ').</div>' : '') +
      (cov.shortfall ? '<div class="text-xs p-2 mb-3 rounded bg-red-50 border border-red-200 text-red-700">Security shortfall ' + inr(cov.shortfall) + ' — prize money cannot be disbursed until FL is fully covered (POL §1.2).</div>' : '') +
      ((A.securities || []).map(function (s, i) {
        var t = P.securityTypes.find(function (x) { return x.code === s.type; }) || {};
        var v = s.type === 'SURETY' ? null : E.securityValue(s, A);
        return '<div class="border border-slate-200 rounded-xl mb-3"><div class="px-4 py-2 bg-slate-50 rounded-t-xl flex flex-wrap items-center gap-2"><b class="text-sm">' + esc(t.name || s.type) + '</b><span class="text-xs text-slate-500">' + esc(s.label || '') + ' · ' + esc(s.owner || '') + (s.holding === 'Third party' ? ' (third party – ' + esc(s.relation || '') + ')' : '') + '</span>' + U.chip(t.category || '', 'chip-blue') + U.chip(s.status || 'PENDING') + (s.created ? U.chip('CREATED', 'chip-teal') : '') + '<div class="flex-1"></div>' +
          (v ? '<span class="text-sm font-bold text-emerald-700">Eligible ' + inr(v.eligible) + '</span>' : '<span class="text-xs">See Personal Surety tab</span>') + '</div><div class="p-3">' +
          (v ? '<div class="formula mb-2">' + esc(v.formula) + '</div><div class="text-[11px] text-slate-500 mb-1">Policy: ' + esc(t.accepted || '') + ' — ' + esc(t.basis || '') + ' ' + ref(v.ref) + '</div>' + v.checks.map(checkRow).join('') +
            (v.deviations.length ? '<div class="text-xs mt-1">⚡ Deviation(s) raised: <b>' + v.deviations.join(', ') + '</b></div>' : '') + (v.combinedNotAllowed ? '<div class="text-xs text-red-600 mt-1">✖ ' + esc(v.combinedNotAllowed) + '</div>' : '') +
            (s.type === 'SHARES' ? scripTable(s, i, edit) : '') : '') +
          '<details class="mt-2" ' + (edit && !s.label ? 'open' : '') + '><summary class="text-xs text-blue-700 cursor-pointer">' + (edit ? 'Edit security details' : 'View security details') + '</summary><div class="mt-2" data-sec="' + i + '">' + fields(COMMON_SEC.concat(SEC_F[s.type] || []), s, '', !edit) + '</div></details>' +
          '<div class="mt-2 flex flex-wrap gap-2">' + (canVerify() && s.type !== 'SURETY' ? '<button class="btn-success btn-sm" data-sv="' + i + '">Verify</button><button class="btn-danger btn-sm" data-sr="' + i + '">Reject</button><button class="btn-outline btn-sm" data-sc="' + i + '">' + (s.created ? 'Mark not created' : 'Mark security created / perfected') + '</button>' : '') +
          (edit ? '<button class="btn-outline btn-sm" data-del="' + i + '">Remove</button>' : '') + '</div></div></div>';
      }).join('') || '<div class="text-sm text-slate-400 py-6 text-center">No security offered yet.</div>');
    el.querySelectorAll('[data-sec]').forEach(function (box) { var i = +box.getAttribute('data-sec'); bind(box, function () { return A.securities[i]; }); });
    var add = document.getElementById('addSec');
    if (add) add.onclick = function () { var t = document.getElementById('addType').value; A.securities.push({ id: 'S' + Date.now(), type: t, status: 'PENDING', created: false, holding: 'Self', owner: A.customer.name, label: '', scrips: t === 'SHARES' ? [] : undefined, legal: t === 'MORTGAGE' ? { status: 'PENDING' } : undefined, rate: t === 'GOLD' ? E.rv('POL-GOLD-RATE') : undefined, purity: t === 'GOLD' ? 22 : undefined, beneficiary: t === 'BG' ? 'Muthoot Pappachan Chits (India) Pvt. Ltd.' : undefined, chitState: t === 'CHIT' ? 'Active Non-Prized' : undefined, propertyCategory: t === 'MORTGAGE' ? 'Residential building' : undefined, modtRegistration: t === 'MORTGAGE' ? 'Registered' : undefined }); var ns = A.securities[A.securities.length - 1]; COMMON_SEC.concat(SEC_F[t] || []).forEach(function (f) { if (f.t === 'select' && ns[f.k] == null) ns[f.k] = f.o[0]; }); PMStore.log(A, ROLE, 'SECURITY_ADDED', t); save('Security added'); };
    el.querySelectorAll('[data-del]').forEach(function (b) { b.onclick = function () { var s = A.securities.splice(+b.getAttribute('data-del'), 1)[0]; PMStore.log(A, ROLE, 'SECURITY_REMOVED', s.type); save(); }; });
    el.querySelectorAll('[data-sv]').forEach(function (b) { b.onclick = function () { var s = A.securities[+b.getAttribute('data-sv')]; s.status = 'VERIFIED'; s.verifiedBy = ROLE; PMStore.log(A, ROLE, 'SECURITY_VERIFIED', s.type + ' ' + (s.label || '')); save('Security verified'); }; });
    el.querySelectorAll('[data-sr]').forEach(function (b) { b.onclick = function () { var r = prompt('Reason for rejecting this security:'); if (!r) return; var s = A.securities[+b.getAttribute('data-sr')]; s.status = 'REJECTED'; s.rejectReason = r; PMStore.log(A, ROLE, 'SECURITY_REJECTED', s.type + ': ' + r); save('Security rejected'); }; });
    el.querySelectorAll('[data-sc]').forEach(function (b) { b.onclick = function () { var s = A.securities[+b.getAttribute('data-sc')]; s.created = !s.created; PMStore.log(A, ROLE, 'SECURITY_CREATED', s.type + ' ' + s.created); save(); }; });
    el.querySelectorAll('[data-scrip]').forEach(function (inp) { inp.onchange = function () { var p = inp.getAttribute('data-scrip').split('|'); var s = A.securities[+p[0]]; var v = inp.type === 'number' ? parseFloat(inp.value) : inp.value; s.scrips[+p[1]][p[2]] = v; save(); }; });
    el.querySelectorAll('[data-addscrip]').forEach(function (b) { b.onclick = function () { var s = A.securities[+b.getAttribute('data-addscrip')]; s.scrips = s.scrips || []; s.scrips.push({ name: '', isin: '', index: 'NIFTY 100', qty: 0, avg6m: 0, listedYears: 10 }); save(); }; });
  };
  function scripTable(s, i, edit) {
    var dis = edit ? '' : ' disabled';
    return '<div class="overflow-x-auto mt-2"><table class="los-table"><thead><tr><th>Scrip</th><th>ISIN</th><th>Index</th><th>Listed yrs</th><th>Qty</th><th>6-month avg ₹</th><th>Eligible (×50%)</th></tr></thead><tbody>' + (s.scrips || []).map(function (x, j) {
      function inp(k, t) { return '<input class="form-input" style="min-width:80px" type="' + t + '" value="' + esc(x[k] == null ? '' : x[k]) + '" data-scrip="' + i + '|' + j + '|' + k + '"' + dis + '>'; }
      return '<tr><td>' + inp('name', 'text') + '</td><td>' + inp('isin', 'text') + '</td><td><select class="form-select" data-scrip="' + i + '|' + j + '|index"' + dis + '>' + ['NIFTY 100', 'NIFTY 500', 'Other'].map(function (o) { return '<option' + (x.index === o ? ' selected' : '') + '>' + o + '</option>'; }).join('') + '</select></td><td>' + inp('listedYears', 'number') + '</td><td>' + inp('qty', 'number') + '</td><td>' + inp('avg6m', 'number') + '</td><td class="font-semibold">' + inr(x._eligible || E.num(x.qty) * E.num(x.avg6m) * 0.5) + '</td></tr>';
    }).join('') + '</tbody></table>' + (edit ? '<button class="btn-outline btn-sm mt-2" data-addscrip="' + i + '">+ Add scrip</button>' : '') + '</div>';
  }

  R.surety = function (el) {
    var edit = canEdit();
    var s = E.suretyAssess(A);
    var has = E.hasType(A, 'SURETY');
    el.innerHTML = '<div class="flex flex-wrap items-center gap-2 mb-3"><div class="font-semibold text-slate-700">Module 5 — Personal Surety (Surety Ready Reckoner)</div>' + U.chip(s.result) + ref('POL §8.1 p.13–14') + '<div class="flex-1"></div>' +
      (edit ? '<button class="btn-primary btn-sm" id="addG">+ Add guarantor</button>' : '') + '</div>' +
      (!has ? '<div class="text-xs p-2 mb-3 rounded bg-blue-50 border border-blue-200">Personal Surety is not one of the offered securities. Guarantors below are still assessed (e.g. Mortgage external guarantors, negative-scoring additional sureties).</div>' : '') +
      suretyResult(s) +
      '<div class="font-semibold text-slate-700 mt-6 mb-2">Guarantors (PMPG-02)</div>' +
      (A.guarantors || []).map(function (g, i) {
        var a = s.guarantors[i];
        return '<div class="border border-slate-200 rounded-xl mb-3"><div class="px-4 py-2 bg-slate-50 rounded-t-xl flex flex-wrap items-center gap-2 text-sm"><b>' + esc(g.name || 'Guarantor ' + (i + 1)) + '</b><span class="text-xs text-slate-500">' + esc(g.employment) + ' · ' + esc(g.relation || '') + '</span>' +
          (a.eligible ? U.chip('ELIGIBLE', 'chip-green') : U.chip('NOT ELIGIBLE', 'chip-red')) + (a.countsForGuarantor ? U.chip('COUNTED', 'chip-blue') : U.chip('NOT COUNTED', 'chip-slate')) + U.bandChip(a.band) + (a.govt ? U.chip('GOVT', 'chip-purple') : '') + (a.property.ok ? U.chip('PROPERTY ✓', 'chip-teal') : '') + (g.verified ? U.chip('VERIFIED', 'chip-green') : U.chip('VERIFICATION PENDING', 'chip-yellow')) + '</div><div class="p-3">' +
          '<div class="text-xs">FOIR ' + (a.foir.pct == null ? '—' : a.foir.pct + '%') + ' · Property: ' + esc(a.property.reason || '') + '</div>' +
          a.eligibility.reasons.map(function (r) { return checkRow({ ok: false, text: r }); }).join('') + a.eligibility.warnings.map(function (r) { return checkRow({ ok: false, text: r, severity: 'warn' }); }).join('') +
          (a.excludedReason && a.eligible ? checkRow({ ok: false, text: a.excludedReason, severity: 'warn' }) : '') +
          '<details class="mt-2"><summary class="text-xs text-blue-700 cursor-pointer">' + (edit ? 'Edit guarantor' : 'View guarantor') + '</summary><div class="mt-2" data-g="' + i + '">' + fields(personFields(false), g, '', !edit) + '</div></details>' +
          '<div class="mt-2 flex gap-2">' + (canVerify() ? '<button class="btn-success btn-sm" data-gv="' + i + '">' + (g.verified ? 'Undo verification' : 'Mark KYC / income / FI verified') + '</button>' : '') + (edit ? '<button class="btn-outline btn-sm" data-gd="' + i + '">Remove</button>' : '') + '</div></div></div>';
      }).join('');
    el.querySelectorAll('[data-g]').forEach(function (box) { var i = +box.getAttribute('data-g'); bind(box, function () { return A.guarantors[i]; }); });
    var ag = document.getElementById('addG'); if (ag) ag.onclick = function () { A.guarantors.push({ id: 'G' + Date.now(), name: '', employment: 'Private', netMonthly: 0, credit: {}, property: { owns: false }, relation: 'Friend', external: true, verified: false, incomeProof: 'Documentary' }); PMStore.log(A, ROLE, 'GUARANTOR_ADDED', ''); save(); };
    el.querySelectorAll('[data-gd]').forEach(function (b) { b.onclick = function () { A.guarantors.splice(+b.getAttribute('data-gd'), 1); save(); }; });
    el.querySelectorAll('[data-gv]').forEach(function (b) { b.onclick = function () { var g = A.guarantors[+b.getAttribute('data-gv')]; g.verified = !g.verified; PMStore.log(A, ROLE, 'GUARANTOR_VERIFIED', g.name + ' ' + g.verified); save(); }; });
  };
  function suretyResult(s) {
    return '<div class="grid md:grid-cols-2 gap-4"><div><table class="los-table"><thead><tr><th>Calculation</th><th>Result</th><th>Policy rule used</th></tr></thead><tbody>' + s.steps.map(function (x) { return '<tr><td>' + esc(x.label) + '</td><td class="font-semibold">' + esc(x.value) + '</td><td class="text-[11px] text-slate-500">' + esc(x.rule) + '</td></tr>'; }).join('') + '</tbody></table></div>' +
      '<div><div class="grid grid-cols-3 gap-2 text-xs mb-3">' + kpi('Guarantors req / eligible', s.required.guarantors + ' / ' + s.actual.guarantors) + kpi('Properties req / eligible', s.required.properties + ' / ' + s.actual.properties) + kpi('A/B guarantors req / have', s.required.abGuarantors + ' / ' + s.actual.abGuarantors) +
      kpi('Missing guarantors', s.missing.guarantors) + kpi('Property shortfall', s.missing.properties) + kpi('Missing A/B', s.missing.ab) + '</div>' +
      s.blocks.map(function (b) { return checkRow({ ok: false, text: b }); }).join('') + s.deviations.map(function (d) { var def = E.devDef(d) || {}; return checkRow({ ok: false, text: 'Deviation ' + d + ': ' + (def.item || '') + ' — ' + (def.authority || '') + ' & above', severity: 'deviation', ref: 'DOA §2' }); }).join('') +
      s.warnings.map(function (w) { return checkRow({ ok: false, text: w, severity: 'warn' }); }).join('') + (s.result === 'ELIGIBLE' ? checkRow({ ok: true, text: 'Surety requirement satisfied' }) : '') + '</div></div>';
  }

  R.negative = function (el) {
    var n = E.negativeScoring(A), dis = !canEdit();
    el.innerHTML = '<div class="font-semibold text-slate-700 mb-1">Module 6 — Negative scoring & credit checks</div><div class="text-xs text-slate-500 mb-3">Customer behaviour assessment – loyalty check on mobile, PAN and Aadhaar ' + ref('POL §5.2 p.8') + '</div>' +
      '<table class="los-table mb-4"><thead><tr><th>Parameter</th><th>Policy decision</th></tr></thead><tbody>' + P.negativeScoring.map(function (x) { return '<tr><td>' + esc(x.param) + '</td><td>' + esc(x.decision) + '</td></tr>'; }).join('') + '</tbody></table>' +
      '<div class="font-semibold text-sm mb-1">Result for this application</div>' + n.items.map(function (i) { return checkRow({ ok: !!i.ok, text: i.text, ref: i.ref, severity: n.reject ? 'block' : 'deviation' }); }).join('') +
      '<div class="text-sm mt-2">Additional sureties prescribed (over and above Surety Matrix): <b>' + n.additional + '</b> <span class="text-[11px] text-slate-500">(cumulative – AMB-12)</span></div>' +
      (n.guarantorFlags.length ? '<div class="font-semibold text-sm mt-4 mb-1">Guarantor credit findings</div>' + n.guarantorFlags.map(function (g) { return checkRow({ ok: false, text: g.name + ': ' + g.flag + (g.exception ? ' — exception requested (GEN-3/GEN-4)' : g.info ? ' — informational' : ' — guarantor ineligible (POL note iv)'), severity: g.info ? 'warn' : 'block' }); }).join('') : '') +
      '<div class="font-semibold text-sm mt-4 mb-1">Subscriber credit bureau findings</div>' + fields([{ k: 'credit.suitFiled', l: 'Suit-filed (as borrower)', t: 'cb' }, { k: 'credit.writtenOff', l: 'Loan written-off', t: 'cb' }, { k: 'credit.writtenOffCCFeeOnly', l: 'Write-off solely credit-card annual fee', t: 'cb' }, { k: 'credit.prl', l: 'PRL legal notice', t: 'cb' }, { k: 'credit.cc3', l: 'CC3', t: 'cb' }, { k: 'credit.chequeBounces', l: 'Cheque bounces (count)', t: 'number' }], A.subscriber, 'subscriber', dis) +
      '<div class="font-semibold text-sm mt-4 mb-1">Relaxation requests (DOA General)</div>' + fields([{ k: 'waivers.cc3Cheque', l: 'Request CC3 / cheque-bounce surety relaxation (GEN-1, L2+)', t: 'cb' }, { k: 'waivers.prl', l: 'Request PRL legal-notice relaxation (GEN-2, L3+)', t: 'cb' }], A, '', dis);
    bind(el, function () { return A; });
  };

  R.mortgage = function (el) {
    var ms = (A.securities || []).filter(function (s) { return s.type === 'MORTGAGE'; });
    if (!ms.length) { el.innerHTML = '<div class="text-sm text-slate-500">No property mortgage offered. Add a "Property Mortgage (MODT)" security in the Security tab to start the mortgage workflow.</div>'; return; }
    el.innerHTML = '<div class="font-semibold text-slate-700 mb-2">Module 7 — Property mortgage & legal verification</div>' + ms.map(function (s) {
      var v = E.securityValue(s, A), m = v.mortgage, l = s.legal || {};
      return '<div class="border border-slate-200 rounded-xl mb-4 p-4"><div class="flex flex-wrap gap-2 items-center mb-2"><b>' + esc(s.label || 'Property') + '</b>' + U.chip(s.propertyCategory || '', 'chip-blue') + U.chip(l.status || 'PENDING') + '<div class="flex-1"></div><a class="btn-outline btn-sm" href="pm-legal.html?id=' + A.id + '&sec=' + s.id + '">Open Legal Verification ›</a></div>' +
        '<div class="grid md:grid-cols-2 gap-4"><dl class="kv"><dt>Survey / village / district</dt><dd>' + esc([s.surveyNo, s.village, s.district].filter(Boolean).join(', ')) + '</dd><dt>Market value</dt><dd>' + inr(s.marketValue) + '</dd><dt>Forced Sale Value</dt><dd>' + inr(s.fsv) + '</dd><dt>Existing encumbrance</dt><dd>' + inr(s.existingEncumbrance) + '</dd>' +
        '<dt>Required FSV coverage</dt><dd>' + m.requiredPct + '% of FL</dd><dt>Actual FSV coverage</dt><dd>' + (m.coveragePct == null ? '—' : m.coveragePct + '%') + '</dd><dt>Eligible security value</dt><dd>' + inr(m.eligible) + (m.underDeviation ? ' (under ' + m.underDeviation + ')' : '') + '</dd><dt>Distance from branch</dt><dd>' + E.num(s.distanceKm) + ' km</dd>' +
        '<dt>External property guarantors</dt><dd>' + m.externalGuarantors + ' / ' + m.requiredExternalGuarantors + ' required</dd><dt>MODT</dt><dd>' + esc(s.extension ? 'PMMP-02 extension' : 'PMMP-01 fresh') + ' · ' + esc(s.modtRegistration || '') + '</dd></dl>' +
        '<div><div class="formula mb-2">' + esc(m.formula) + '</div>' + m.checks.map(checkRow).join('') + (m.deviations.length ? '<div class="text-xs mt-2">⚡ Deviations: <b>' + m.deviations.join(', ') + '</b></div>' : '') + (m.combinedNotAllowed ? '<div class="text-xs text-red-600 mt-1">✖ ' + esc(m.combinedNotAllowed) + '</div>' : '') + '</div></div></div>';
    }).join('') + '<div class="text-[11px] text-slate-500">DOA mortgage deviations (draft): MORT-1 waive external guarantor (L5, building with FSV ≥ 160%) · MORT-2 rural residential ≤ ₹10 L (L3) · MORT-3 FSV down to 125% (L5) · MORT-4 FSV down to 110% (L6) · MORT-5 > 100 km (L2) · MORT-6 MODT registration relaxation (L6).</div>';
  };

  R.documents = function (el) {
    var forms = E.requiredForms(A), edit = canEdit() || (ROLE === 'BI' && ['IN_APPROVAL', 'APPROVED'].indexOf(A.approval.status) !== -1);
    el.innerHTML = '<div class="font-semibold text-slate-700 mb-1">Module 8 — Document generation & execution</div><div class="text-xs text-slate-500 mb-3">Required forms are derived from the "Security Wise List of Forms" ' + ref('POL p.5–6') + '. Generate opens the official template text (unaltered) with an auto-populated particulars schedule for print / PDF.</div>' +
      '<table class="los-table"><thead><tr><th>Form</th><th>Title</th><th>Why required</th><th>Status</th><th>Actions</th></tr></thead><tbody>' + forms.map(function (f) {
        return '<tr><td class="font-semibold">' + f.code + '</td><td>' + esc(f.title) + (f.sourceDefect ? '<div class="text-[10px] text-red-600">⚠ Source template defective (AMB-01)</div>' : '') + (!f.supplied ? '<div class="text-[10px] text-purple-600">Template not supplied in ZIP (AMB-15)</div>' : '') + '</td><td class="text-[11px] text-slate-500">' + esc(f.reasons.join('; ')) + '</td>' +
          '<td>' + (f.executed ? U.chip('EXECUTED', 'chip-green') : f.generated ? U.chip('GENERATED', 'chip-blue') : U.chip('PENDING', 'chip-yellow')) + ((A.forms[f.code] || {}).manualConfirmed ? ' ' + U.chip('MANUAL CONFIRMED', 'chip-purple') : '') + '</td><td class="whitespace-nowrap">' +
          (f.supplied && !f.sourceDefect ? '<a class="btn-outline btn-sm" href="pm-forms.html?id=' + A.id + '&form=' + f.code + '">Generate / Preview</a> ' : '') +
          (edit && f.supplied && !f.sourceDefect ? '<button class="btn-success btn-sm" data-ex="' + f.code + '">' + (f.executed ? 'Undo executed' : 'Mark executed') + '</button>' : '') +
          ((f.sourceDefect || !f.supplied) && !(A.forms[f.code] || {}).manualConfirmed && (canVerify() || (VERIFIERS.indexOf(ROLE) !== -1 && A.approval.status === 'APPROVED')) ? '<button class="btn-warning btn-sm" data-mc="' + f.code + '">Record manual confirmation</button>' : '') + '</td></tr>';
      }).join('') + '</tbody></table>';
    el.querySelectorAll('[data-ex]').forEach(function (b) { b.onclick = function () { var c = b.getAttribute('data-ex'); A.forms[c] = A.forms[c] || {}; A.forms[c].generated = true; A.forms[c].executed = !A.forms[c].executed; A.forms[c].at = new Date().toISOString(); PMStore.log(A, ROLE, 'FORM_EXECUTED', c + ' ' + A.forms[c].executed); save(); }; });
    el.querySelectorAll('[data-mc]').forEach(function (b) { b.onclick = function () { var c = b.getAttribute('data-mc'); var r = prompt('Reference of the manually executed / company-supplied ' + c + ' document (mandatory):'); if (!r) return; A.forms[c] = Object.assign(A.forms[c] || {}, { manualConfirmed: true, manualRef: r, generated: true, executed: true }); PMStore.log(A, ROLE, 'FORM_MANUAL_CONFIRMATION', c + ': ' + r); save(); }; });
  };

  R.deviations = function (el) {
    var devs = (A.deviations || []);
    var editJ = canEdit() || ['L1_BM', 'L2_RM', 'L3_RCM'].indexOf(ROLE) !== -1 && A.approval.status === 'IN_APPROVAL';
    el.innerHTML = '<div class="font-semibold text-slate-700 mb-1">Module 9 — Deviations (auto-detected from policy rules)</div>' + U.draftBanner('Deviation authorities come from the proposed DOA Deviation Matrix (15/12/2026) — DRAFT, pending formal approval.') +
      ((A.deviationBlocks || []).length ? '<div class="mb-3">' + A.deviationBlocks.map(function (b) { return checkRow({ ok: false, text: b }); }).join('') + '</div>' : '') +
      (devs.length ? devs.map(function (d, i) {
        var can = E.canApproveDeviation(ROLE, d) && d.active !== false && d.status === 'PENDING' && A.approval.status === 'IN_APPROVAL';
        return '<div class="border border-slate-200 rounded-xl mb-3"><div class="px-4 py-2 bg-slate-50 rounded-t-xl flex flex-wrap gap-2 items-center text-sm"><b>' + esc(d.code) + '</b><span>' + esc(d.category) + '</span>' + U.chip(d.status) + U.chip(d.authority === 'NOT_PERMITTED' || d.authority === 'NOT_DEFINED' ? d.authority : d.authority + ' & above', d.authority === 'NOT_PERMITTED' ? 'chip-red' : d.authority === 'NOT_DEFINED' ? 'chip-purple' : 'chip-blue') + (d.defStatus === 'PENDING_CLARIFICATION' ? U.chip('RULE PENDING CLARIFICATION ' + (d.clarification || ''), 'chip-purple') : '') + (d.active === false ? U.chip('NO LONGER TRIGGERED', 'chip-slate') : '') + '</div><div class="p-3 text-xs space-y-1">' +
          '<div><b>Deviation item:</b> ' + esc(d.item) + ' ' + ref(d.ref) + '</div><div><b>Standard policy requirement:</b> ' + esc(d.standard) + '</div><div><b>Actual customer condition:</b> ' + esc(d.actual) + '</div><div><b>Prerequisites:</b> ' + esc(d.prerequisites || '—') + '</div>' +
          '<div class="grid md:grid-cols-2 gap-3 mt-2" data-dv="' + i + '">' + field({ k: 'justification', l: 'Justification', req: 1 }, d, '', !editJ) + field({ k: 'mitigation', l: 'Risk mitigation', req: 1 }, d, '', !editJ) + field({ k: 'evidenceText', l: 'Supporting evidence (GPS photos, PMMD-06, valuation, indemnity…)' }, d, '', !editJ) + field({ k: 'prereqComplied', l: 'Prerequisites complied (Y)', t: 'cb' }, d, '', !editJ) + '</div>' +
          (d.decidedBy ? '<div class="mt-1"><b>Decision:</b> ' + esc(d.status) + ' by ' + esc(Permissions.roleLabel(d.decidedBy)) + ' on ' + esc((d.decidedAt || '').slice(0, 10)) + ' — ' + esc(d.remarks || '') + '</div>' : '') +
          (can ? '<div class="flex gap-2 mt-2"><button class="btn-success btn-sm" data-da="' + d.code + '">Approve deviation</button><button class="btn-danger btn-sm" data-dr="' + d.code + '">Reject deviation</button></div>' : '') + '</div></div>';
      }).join('') : '<div class="text-sm text-slate-400">No deviations — straight-through case (POL §5.3).</div>');
    el.querySelectorAll('[data-dv]').forEach(function (box) { var i = +box.getAttribute('data-dv'); bind(box, function () { return A.deviations[i]; }); });
    el.querySelectorAll('[data-da]').forEach(function (b) { b.onclick = function () { var r = prompt('Approval remarks (mandatory):'); if (!r) return; var res = PMStore.decideDeviation(A.id, b.getAttribute('data-da'), 'APPROVED', ROLE, r); if (U.result(res, 'Deviation approved')) { A = res.app; render(); } }; });
    el.querySelectorAll('[data-dr]').forEach(function (b) { b.onclick = function () { var r = prompt('Rejection remarks (mandatory):'); if (!r) return; var res = PMStore.decideDeviation(A.id, b.getAttribute('data-dr'), 'REJECTED', ROLE, r); if (U.result(res, 'Deviation rejected')) { A = res.app; render(); } }; });
  };

  function actionBar() {
    var st = A.approval.status, rt = E.routing(A), step = rt.chain[A.approval.stepIdx] || {};
    var b = [];
    if ((st === 'DRAFT' || st === 'RETURNED') && ROLE === 'BI') b.push(['submit', st === 'RETURNED' ? 'Re-submit to Checker' : 'Submit to Checker', 'btn-primary']);
    if (st === 'IN_APPROVAL' && step.role === ROLE && step.step !== 'APPROVE') b.push(['forward', step.step === 'CHECKER' ? 'Verify & forward (Checker)' : 'Recommend', 'btn-primary']);
    var lvl = E.roleLevel(ROLE);
    if (st === 'IN_APPROVAL' && step.step === 'APPROVE' && lvl && E.levelIdx(lvl) >= E.levelIdx(step.level)) { b.push(['approve', 'Approve (' + lvl + ')', 'btn-success']); if (lvl === step.level) b.push(['escalate', 'Escalate', 'btn-outline']); }
    if (st === 'IN_APPROVAL' && (step.role === ROLE || (step.step === 'APPROVE' && lvl && E.levelIdx(lvl) >= E.levelIdx(step.level)))) { b.push(['return', 'Return to Maker', 'btn-warning']); b.push(['reject', 'Reject', 'btn-danger']); }
    if ((st === 'DRAFT' || st === 'RETURNED') && (ROLE === 'FC' || ROLE === 'L1_BM')) b.push(['reject', 'Reject', 'btn-danger']);
    if (!b.length) return '<div class="text-xs text-slate-500 mt-3">No workflow action available to ' + esc(Permissions.roleLabel(ROLE)) + ' at this stage.</div>';
    return '<div class="flex flex-wrap gap-2 mt-3 no-print">' + b.map(function (x) { return '<button class="' + x[2] + ' btn-sm" data-act="' + x[0] + '">' + esc(x[1]) + '</button>'; }).join('') + '</div>';
  }
  function wireActions(el) {
    el.querySelectorAll('[data-act]').forEach(function (btn) {
      btn.onclick = function () {
        var act = btn.getAttribute('data-act'), rem = '';
        if (['return', 'reject', 'escalate'].indexOf(act) !== -1 || act === 'approve' || act === 'forward') { rem = prompt((act === 'reject' ? 'Rejection reason' : act === 'return' ? 'Return remarks' : 'Remarks') + (['return', 'reject'].indexOf(act) !== -1 ? ' (mandatory)' : ' (optional)') + ':') ; if (rem === null) return; }
        var r = PMStore.act(A.id, act, ROLE, rem);
        if (U.result(r, act.toUpperCase() + ' — ' + (r.app ? PMStore.stageLabel(r.app) : ''))) { A = r.app; render(); }
      };
    });
  }

  R.approval = function (el) {
    var rt = E.routing(A);
    el.innerHTML = '<div class="font-semibold text-slate-700 mb-1">Module 10 — Delegation of Authority & approval workflow</div>' + U.draftBanner() +
      '<div class="grid md:grid-cols-2 gap-4"><div><dl class="kv"><dt>Approval basis</dt><dd>Future Liability ' + inr(rt.fl) + ' (not prize money)</dd><dt>Security category column</dt><dd>' + esc(rt.category) + ' ' + ref('AMB-11') + '</dd><dt>Standard level (DOA §1)</dt><dd>' + rt.standardLevel + '</dd>' +
      '<dt>Highest deviation authority</dt><dd>' + (rt.deviationLevel || '—') + '</dd><dt>Required approver</dt><dd>' + rt.approverLevel + ' – ' + esc(rt.approverLabel) + '</dd>' + (A.approval.escalatedTo ? '<dt>Escalated to</dt><dd>' + A.approval.escalatedTo + '</dd>' : '') + '</dl>' +
      (rt.notPermitted.length ? checkRow({ ok: false, text: 'Not-permitted deviation(s): ' + rt.notPermitted.join(', ') }) : '') + (rt.undefinedAuthority.length ? checkRow({ ok: false, text: 'No authority defined in DOA for: ' + rt.undefinedAuthority.join(', '), severity: 'clarify' }) : '') +
      '<div class="font-semibold text-sm mt-4 mb-1">Maker → Checker → Recommender → Approver</div>' + rt.chain.map(function (c, i) { var cur = A.approval.status === 'IN_APPROVAL' && A.approval.stepIdx === i; return '<div class="step py-1"><span class="n ' + (i < A.approval.stepIdx || ['APPROVED', 'DISBURSED'].indexOf(A.approval.status) !== -1 && c.step !== 'DISBURSE' || A.approval.status === 'DISBURSED' ? 'bg-green-600 text-white' : cur ? 'bg-blue-600 text-white' : 'bg-slate-200') + '">' + (i + 1) + '</span>' + esc(c.label) + (cur ? ' <b class="text-blue-700">← current</b>' : '') + '</div>'; }).join('') + actionBar() + '</div>' +
      '<div><div class="font-semibold text-sm mb-1">Approval history</div><table class="los-table"><thead><tr><th>When</th><th>Step</th><th>Role</th><th>Action</th><th>Remarks</th></tr></thead><tbody>' + (A.approval.history.slice().reverse().map(function (h) { return '<tr><td class="whitespace-nowrap">' + esc(new Date(h.at).toLocaleString()) + '</td><td>' + esc(h.step) + '</td><td>' + esc(Permissions.roleLabel(h.role)) + '</td><td>' + U.chip(h.action, /REJECT/.test(h.action) ? 'chip-red' : /RETURN/.test(h.action) ? 'chip-orange' : 'chip-green') + '</td><td>' + esc(h.remarks) + '</td></tr>'; }).join('') || '<tr><td colspan="5" class="text-slate-400 text-center">No actions yet</td></tr>') + '</tbody></table></div></div>';
    wireActions(el);
  };

  R.scrutiny = function (el) {
    var sc = E.scrutiny(A), vo = E.voucher(A), v = A.voucher || (A.voucher = { bank: {} });
    var vEdit = (ROLE === 'DISB' && A.approval.status === 'APPROVED') || canEdit();
    el.innerHTML = '<div class="font-semibold text-slate-700 mb-1">Module 11 — PMMD-02 final scrutiny & PMMD-08 disbursement</div><div class="text-xs text-slate-500 mb-3">"No prize money shall be released solely on the basis of document collection." Every checkpoint is evaluated live from the application data.</div>' +
      '<table class="los-table mb-5"><thead><tr><th>§</th><th>Checkpoint</th><th>Status</th><th>Reference</th></tr></thead><tbody>' + sc.items.map(function (i) { return '<tr><td>' + esc(i.section) + '</td><td>' + esc(i.text) + '</td><td>' + (i.na ? U.chip('N.A.') : i.ok ? U.chip('YES', 'chip-green') : U.chip('NO', 'chip-red')) + '</td><td>' + ref(i.ref) + '</td></tr>'; }).join('') + '</tbody></table>' +
      '<div class="grid md:grid-cols-2 gap-4"><div><div class="font-semibold text-sm mb-2">PMMD-08 Payment voucher — prize money calculation</div><table class="los-table"><tbody>' +
      [['Chit Amount', vo.chitAmount], ['Less: Foreman\'s Commission', -vo.fc], ['Less: Auction Discount', -vo.auctionDiscount], ['Prize Money Due', vo.prizeDue, 1], ['Less: GST on Foreman\'s Commission', -vo.gstFc], ['Less: Stamp duty / verification / documentation / misc / encumbrance / OOPE', -vo.charges], ['Less: GST on charges', -vo.gstCharges], ['Less: Instalment towards this chit', -vo.thisChit], ['Less: Instalments towards other chits', -vo.otherChits], ['Less: Future Liability deduction', -vo.flDeduction], ['NET PRIZE MONEY PAYABLE', vo.net, 1], ['Less: FD / other investment per mandate', -vo.fdMandate], ['FINAL AMOUNT TO BE TRANSFERRED', vo.final, 1]].map(function (r) { return '<tr' + (r[2] ? ' class="font-bold bg-slate-50"' : '') + '><td>' + r[0] + '</td><td class="text-right">' + inr(r[1]) + '</td></tr>'; }).join('') + '</tbody></table>' +
      '<div class="text-[10px] text-slate-500 mt-1">' + esc(vo.fcNote) + '</div>' + vo.issues.map(function (x) { return checkRow({ ok: false, text: x, severity: 'warn' }); }).join('') + '</div>' +
      '<div><div class="font-semibold text-sm mb-2">Charges, bank account & remittance</div><div data-vo>' + fields([{ k: 'foremanCommission', l: 'Foreman\'s commission (₹) override', t: 'number' }, { k: 'auctionDiscount', l: 'Auction discount (₹) override', t: 'number' }, { k: 'stampDuty', l: 'Stamp duty', t: 'number' }, { k: 'verificationCharges', l: 'Verification charges', t: 'number' }, { k: 'documentationCharges', l: 'Documentation charges', t: 'number' }, { k: 'miscCharges', l: 'Misc. charges', t: 'number' }, { k: 'encumbranceCharges', l: 'Encumbrance charges', t: 'number' }, { k: 'oope', l: 'Out-of-pocket expenses', t: 'number' }, { k: 'gstOnCharges', l: 'GST on charges', t: 'number' }, { k: 'thisChitInstalment', l: 'Instalment towards this chit', t: 'number' }, { k: 'fdMandate', l: 'FD / investment mandate', t: 'number' },
        { k: 'bank.holder', l: 'Account holder' }, { k: 'bank.account', l: 'Account number' }, { k: 'bank.bankName', l: 'Bank & branch' }, { k: 'bank.ifsc', l: 'IFSC' }, { k: 'bank.proof', l: 'Bank proof', t: 'select', o: ['Cancelled Cheque', 'Bank Passbook / Account Statement'] }, { k: 'bank.verified', l: 'Bank details verified vs payment instruction', t: 'cb' },
        { k: 'voucherDate', l: 'Voucher date', t: 'date' }, { k: 'remittanceDate', l: 'Actual remittance date', t: 'date' }, { k: 'utr', l: 'UTR / cheque no.' }], v, '', !vEdit) + '</div>' +
      (vo.dateMatch === false ? checkRow({ ok: false, text: 'Voucher date ≠ remittance date — exception (POL §4.4); approving authority not defined (AMB-09). Disbursement blocked.' }) : vo.dateMatch ? checkRow({ ok: true, text: 'Voucher date = remittance date (POL §4.4)' }) : '') +
      (ROLE === 'DISB' && A.approval.status === 'APPROVED' ? '<button class="btn-success mt-3" id="disb">💸 Disburse prize money</button>' : '') +
      (A.approval.status === 'DISBURSED' ? '<div class="mt-3">' + U.chip('DISBURSED ' + (A.disbursedAt || '').slice(0, 10) + ' · UTR ' + (v.utr || ''), 'chip-teal') + '</div>' : '') + '</div></div>';
    var box = el.querySelector('[data-vo]'); if (box) bind(box, function () { return A.voucher; });
    var d = document.getElementById('disb'); if (d) d.onclick = function () { var r = PMStore.act(A.id, 'disburse', ROLE, 'Disbursed via voucher ' + (A.voucher.utr || '')); if (U.result(r, 'Prize money disbursed — subscriber is now Prized-Paid')) { A = r.app; render(); } };
  };

  R.custody = function (el) {
    el.innerHTML = '<div class="flex items-center gap-2 mb-2"><div class="font-semibold text-slate-700">Module 12 — Safe custody of original documents</div>' + ref('POL §6') + '<div class="flex-1"></div><a class="btn-outline btn-sm" href="pm-custody.html?id=' + A.id + '">Open custody registers ›</a></div>' +
      '<table class="los-table"><thead><tr><th>Index no.</th><th>Document</th><th>Location</th><th>Received / Verified</th><th>Dual</th><th>Status</th><th>Movements</th></tr></thead><tbody>' + ((A.custody || []).map(function (c) { return '<tr><td>' + esc(c.indexNo) + '</td><td>' + esc(c.docType) + '</td><td>' + esc(c.location) + '</td><td>' + esc(c.receivedBy) + ' / ' + esc(c.verifiedBy) + '</td><td>' + (c.dual ? '✔' : '✖') + '</td><td>' + U.chip(c.status) + '</td><td>' + (c.movements || []).length + '</td></tr>'; }).join('') || '<tr><td colspan="7" class="text-center text-slate-400">No originals recorded in custody yet</td></tr>') + '</tbody></table>';
  };

  R.audit = function (el) {
    el.innerHTML = '<div class="font-semibold text-slate-700 mb-2">Audit trail</div><table class="los-table"><thead><tr><th>When</th><th>Role</th><th>Action</th><th>Detail</th></tr></thead><tbody>' + ((A.audit || []).map(function (x) { return '<tr><td class="whitespace-nowrap">' + esc(new Date(x.at).toLocaleString()) + '</td><td>' + esc(x.roleLabel || x.role) + '</td><td>' + esc(x.action) + '</td><td>' + esc(x.detail) + '</td></tr>'; }).join('') || '<tr><td colspan="4" class="text-center text-slate-400">Demo seed history is in the Approval tab; new actions are logged here and in Admin › Audit Logs.</td></tr>') + '</tbody></table>';
  };

  window.addEventListener('hashchange', function () { var h = location.hash.slice(1); if (h && h !== TAB) { TAB = h; render(); } });
  render();
})();
