/* PMStore — persistence, DEMO seed data (22 policy scenarios) and the maker / checker /
   recommender / approver workflow for Prize Money applications. All records are DEMO DATA.
   Every state change goes through act(), which enforces role permissions and policy guards,
   appends approval history and writes to the shared LOS audit log + notifications. */
(function (global) {
  var E = global.PolicyEngine, P = global.PM_POLICY;
  var KEY = 'pm_apps', VKEY = 'pm_schema_version', SCHEMA = 4;
  var LAKH = 100000;

  function read(k, f) { try { var r = localStorage.getItem(k); return r ? JSON.parse(r) : f; } catch (e) { return f; } }
  function write(k, v) { localStorage.setItem(k, JSON.stringify(v)); }
  function daysAgo(n) { return new Date(Date.now() - n * 86400000).toISOString(); }
  function dateOnly(iso) { return iso.slice(0, 10); }
  function plusMonths(n) { var d = new Date(); d.setMonth(d.getMonth() + n); return dateOnly(d.toISOString()); }

  /* ---------------------------------------------------------------- seed helpers */
  var BR = [
    { branch: 'Chennai HO', code: 'BR-001', cat: 'A', region: 'Chennai Region', zone: 'South Zone' },
    { branch: 'Trichy Main', code: 'BR-002', cat: 'B', region: 'Central TN Region', zone: 'South Zone' },
    { branch: 'Madurai Central', code: 'BR-003', cat: 'B', region: 'Madurai Region', zone: 'South Zone' },
    { branch: 'Coimbatore North', code: 'BR-004', cat: 'C', region: 'Kongu Region', zone: 'West Zone' },
    { branch: 'Salem Branch', code: 'BR-005', cat: 'D', region: 'Kongu Region', zone: 'West Zone' },
    { branch: 'Erode Branch', code: 'BR-006', cat: 'E', region: 'Kongu Region', zone: 'West Zone' },
    { branch: 'Tirunelveli', code: 'BR-007', cat: 'C', region: 'Madurai Region', zone: 'South Zone' },
    { branch: 'Vellore Branch', code: 'BR-008', cat: 'D', region: 'Chennai Region', zone: 'North Zone' }
  ];
  function person(o) {
    var p = { name: '', employment: 'Private', netMonthly: 40000, variableIncome: 0, existingEmi: 0, existingChit: 0, otherCommitments: 0,
      serviceYears: 6, businessYears: 0, retirementDate: '', incomeProof: 'Documentary', credit: {}, property: { owns: false, value: 0, encumbrance: 0, existingSuretyFL: 0, type: '' },
      existingGuaranteeFL: 0, relation: 'Friend', external: true, verified: true, kycVerified: true, fiDone: true };
    for (var k in o) p[k] = o[k];
    return p;
  }
  function prop(value, enc, type) { return { owns: true, value: value, encumbrance: enc || 0, existingSuretyFL: 0, type: type || 'Residential building' }; }
  var seq = 0;
  function app(o) {
    seq++;
    var br = BR[(seq - 1) % BR.length];
    var chitValue = o.chitValue || 1000000, period = o.period || 40;
    var inst = o.instalment || Math.round(chitValue / period);
    var remaining = o.remaining != null ? o.remaining : Math.round(period * 0.7);
    var a = {
      id: 'PM-2027-' + String(seq).padStart(4, '0'), demo: true, scenario: o.scenario, scenarioNo: o.no,
      applicationDate: dateOnly(daysAgo(o.age || 5)), createdAt: daysAgo(o.age || 5), updatedAt: daysAgo(Math.max(0, (o.age || 5) - 1)),
      branch: br.branch, branchCode: br.code, branchCategory: br.cat, region: br.region, zone: br.zone,
      rm: { name: o.rm || 'Arun Kumar S', empId: 'EMP-' + (1040 + seq), designation: 'Relationship Officer' },
      customer: { id: 'CUST-D' + String(700 + seq), name: o.name, mobile: '9' + String(800000000 + seq * 7919).slice(0, 9), pan: 'DEMO' + String.fromCharCode(65 + seq % 26) + String(1000 + seq * 37).slice(0, 4) + 'X',
        aadhaarRef: 'XXXX XXXX ' + String(4000 + seq * 13).slice(-4), customerType: o.customerType || 'Salaried', category: o.custCategory || 'Individual', dob: o.dob || '1982-05-14', address: (10 + seq) + ', Gandhi Nagar, ' + br.branch.split(' ')[0] },
      chit: { groupNo: 'MCG/' + br.code.slice(3) + '/' + (240 + seq), ticketNo: String(5 + seq % 30), chitValue: chitValue, periodMonths: period, monthlyInstalment: inst,
        auctionDate: dateOnly(daysAgo((o.age || 5) + 12)), bidDiscount: o.bidDiscount != null ? o.bidDiscount : Math.round(chitValue * 0.22), prizeMoney: 0,
        instalmentsPaid: period - remaining, remainingInstalments: remaining, futureLiability: null, chitStatus: 'Running', terminationDate: plusMonths(remaining), regNo: 'REG/' + (2025) + '/' + (300 + seq) },
      subscriberStatus: 'Prized-Unpaid',
      subscriber: person(Object.assign({ name: o.name, relation: 'Self', incomeVerified: true }, o.sb || {})),
      guarantors: (o.guarantors || []).map(function (g, i) { return person(Object.assign({ id: 'G' + (i + 1) }, g)); }),
      securities: (o.securities || []).map(function (s, i) { return Object.assign({ id: 'S' + (i + 1), status: 'VERIFIED', created: true, holding: 'Self' }, s); }),
      kycDocs: [], forms: {}, waivers: o.waivers || {}, manualDeviations: [], deviations: [],
      approval: { status: 'DRAFT', stepIdx: 0, history: [] }, voucher: { bank: {} }, custody: [], audit: []
    };
    a.chit.prizeMoney = chitValue - a.chit.bidDiscount;
    return a;
  }
  function kycAll(a, except) {
    a.kycDocs = [];
    var kyc = E.kycAssess(a);
    kyc.parties.forEach(function (p) {
      p.sections.forEach(function (s) {
        var sec = P.gn2[s.key];
        var picks = sec.rule === 'ANY_ONE' ? [sec.docs[0]] : sec.docs.filter(function (d) { return /MANDATORY/.test(d.rule) || d.rule === 'MANDATORY_OR:B1-3'; });
        picks.forEach(function (d) {
          var st = except && except.indexOf(p.party.key + ':' + d.code) !== -1 ? 'UPLOADED' : 'VERIFIED';
          a.kycDocs.push({ party: p.party.key, code: d.code, name: d.name, status: st, fileName: d.code + '_' + p.party.key + '_DEMO.pdf', docNo: 'DOC-' + Math.floor(Math.random() * 90000 + 10000), history: [{ status: st, by: 'BI', at: a.createdAt }] });
        });
      });
    });
  }
  function formsDone(a, executed) {
    E.requiredForms(a).forEach(function (f) { a.forms[f.code] = { generated: true, executed: !!executed, at: a.updatedAt }; if (executed && (!f.supplied || f.sourceDefect)) { a.forms[f.code].manualConfirmed = true; a.forms[f.code].manualRef = f.code + ' executed on company stationery – ref DEMO/' + a.id.slice(-4); } });
  }
  function custodyAll(a) {
    a.custody = [];
    a.securities.filter(function (s) { return ['GOLD', 'LI', 'BG', 'FD', 'CHIT', 'MORTGAGE'].indexOf(s.type) !== -1 && s.status !== 'REJECTED'; }).forEach(function (s, i) {
      a.custody.push({ id: a.id + '-D' + (i + 1), securityId: s.id, docType: { GOLD: 'Gold ornaments packet + Pledge Card', LI: 'Original LI policy + assignment', BG: 'Original Bank Guarantee', FD: 'Original FD receipt + PMFD-02 copy', CHIT: 'Chit passbook + pledge documents', MORTGAGE: 'Original title deeds + MODT (PMMP-01)' }[s.type],
        indexNo: 'SC/' + a.branchCode + '/' + a.id.slice(-4) + '/' + (i + 1), location: 'Strong room ' + a.branchCode + ' · Rack ' + (i + 2) + ' · Box ' + (10 + i),
        receivedBy: 'K. Selvi (EMP-2201)', verifiedBy: 'R. Prakash (EMP-2202)', dual: true, inwardAt: a.updatedAt, status: 'IN_CUSTODY', movements: [{ type: 'INWARD', at: a.updatedAt, by: 'K. Selvi / R. Prakash', remarks: 'Received under dual custody' }], digitalCopy: true, lastPhysicalVerification: null });
    });
  }
  function hist(a, step, role, action, remarks, ago) { a.approval.history.push({ step: step, role: role, action: action, remarks: remarks || '', at: daysAgo(ago || 1), demo: true }); }
  function finalize(a, st) {
    E.syncDeviations(a);
    var rt = E.routing(a);
    a.approval.status = st.status || 'DRAFT';
    a.approval.stepIdx = st.stepIdx || 0;
    if (st.devApproved) a.deviations.forEach(function (d) { d.status = 'APPROVED'; d.justification = d.justification || 'Long-standing subscriber with regular payment track; adequate mitigants (DEMO).'; d.mitigation = 'Additional PDCs and BM personal visit with GPS photographs (DEMO).'; d.prereqComplied = true; d.approvedBy = d.authority; d.approvedAt = daysAgo(2); d.history.push({ action: 'APPROVED', role: E.levelInfo(d.authority) ? E.levelInfo(d.authority).role : d.authority, at: daysAgo(2), remarks: 'Approved (DEMO)' }); });
    if (st.devJustified) a.deviations.forEach(function (d) { d.justification = 'Subscriber has 9-year relationship with no delays; business stable (DEMO).'; d.mitigation = 'Two post-dated cheques and BM visit with GPS-tagged photographs (DEMO).'; d.prereqComplied = true; });
    a.approval.pendingRole = rt.chain[a.approval.stepIdx] ? rt.chain[a.approval.stepIdx].role : null;
    return a;
  }

  /* ---------------------------------------------------------------- 22 DEMO scenarios */
  function generate() {
    seq = 0;
    var apps = [];
    var gRate = E.rv('POL-GOLD-RATE');
    function std(n) { return n; }

    // 1 Gold – standard secured, awaiting BM approval
    var a1 = app({ no: 1, scenario: 'Gold security case (straight-through, L1)', name: 'Ramesh Gopalakrishnan', chitValue: 500000, period: 25, remaining: 15, age: 4,
      sb: { employment: 'Private', netMonthly: 52000, existingEmi: 6000, existingChit: 4000 },
      securities: [{ type: 'GOLD', label: 'Gold ornaments – 6 bangles, 2 chains', owner: 'Ramesh Gopalakrishnan', grossWeight: 52, stoneWeight: 1.5, purity: 22, rate: gRate, signatureTallied: true, weightsCrossChecked: true }] });
    kycAll(a1); formsDone(a1, true); custodyAll(a1);
    hist(a1, 'MAKER', 'BI', 'SUBMITTED', 'Submitted for checking', 3); hist(a1, 'CHECKER', 'FC', 'CHECKED', 'Gold valuation and docs verified', 2);
    apps.push(finalize(a1, { status: 'IN_APPROVAL', stepIdx: 2 }));

    // 2 FD
    var a2 = app({ no: 2, scenario: 'Fixed Deposit security case', name: 'Kavitha Subramanian', chitValue: 1000000, period: 40, remaining: 30, age: 6,
      securities: [{ type: 'FD', label: 'FD – Indian Bank', owner: 'Kavitha Subramanian', bankType: 'Scheduled Bank (non co-operative)', bank: 'Indian Bank, T Nagar', fdNo: 'FD7781203', principal: 800000, maturityValue: 902000, maturityDate: plusMonths(34), lienConfirmed: true }] });
    kycAll(a2); formsDone(a2, false);
    apps.push(finalize(a2, { status: 'DRAFT' }));

    // 3 Life insurance
    var a3 = app({ no: 3, scenario: 'Life Insurance security case (surrender value, not sum assured)', name: 'Pradeep Natarajan', chitValue: 600000, period: 30, remaining: 20, age: 7,
      securities: [{ type: 'LI', label: 'LIC Jeevan Anand 7781', owner: 'Pradeep Natarajan', insurer: 'LIC of India', policyNo: 'LIC-778120031', policyType: 'Endowment / Traditional', sumAssured: 1500000, surrenderValue: 450000, surrenderConfirmed: true, assignmentRegistered: false, independentVerification: true, premiumStatusOk: true, maturityDate: plusMonths(48), status: 'PENDING', created: false }] });
    kycAll(a3); formsDone(a3, false);
    apps.push(finalize(a3, { status: 'DRAFT' }));

    // 4 Bank guarantee
    var a4 = app({ no: 4, scenario: 'Bank Guarantee case', name: 'Arun Kumar Pillai', chitValue: 2500000, period: 50, remaining: 40, age: 9, customerType: 'Business Owner',
      sb: { employment: 'Business', netMonthly: 150000, businessYears: 12, existingEmi: 20000, existingChit: 30000 },
      securities: [{ type: 'BG', label: 'BG – Canara Bank', owner: 'Arun Kumar Pillai', bank: 'Canara Bank, Anna Salai', bankType: 'Scheduled Bank (non co-operative)', bgNo: 'BG/CNB/2026/4411', faceValue: 2100000, validTill: plusMonths(46), beneficiary: 'Muthoot Pappachan Chits (India) Pvt. Ltd.', sfmsVerified: true, unconditional: true }] });
    kycAll(a4); formsDone(a4, true); custodyAll(a4);
    hist(a4, 'MAKER', 'BI', 'SUBMITTED', '', 6); hist(a4, 'CHECKER', 'FC', 'CHECKED', 'SFMS confirmation on file', 5); hist(a4, 'RECOMMEND_BM', 'L1_BM', 'RECOMMENDED', 'Recommended', 4);
    apps.push(finalize(a4, { status: 'IN_APPROVAL', stepIdx: 3 }));

    // 5 Chit passbook pledge
    var a5 = app({ no: 5, scenario: 'Chit Passbook pledge case (paid − 5.9% of chit value)', name: 'Meena Devi Krishnan', chitValue: 300000, period: 30, remaining: 12, age: 3,
      securities: [{ type: 'CHIT', label: 'Pledge of chit MCG/002/118 ticket 9', owner: 'Meena Devi Krishnan', chitRef: 'MCG/002/118 – T9', chitValue: 500000, amountPaid: 240000, dividendIncluded: 18000, chitState: 'Active Non-Prized', existingLien: false, systemMarked: true }] });
    kycAll(a5); formsDone(a5, false);
    apps.push(finalize(a5, { status: 'DRAFT' }));

    // 6 Demat NCD
    var a6 = app({ no: 6, scenario: 'Demat NCD case (MPG group NCD)', name: 'Suresh Lakshminarayan', chitValue: 800000, period: 40, remaining: 28, age: 8,
      securities: [{ type: 'NCD', label: 'MFL NCD Series 22', owner: 'Suresh Lakshminarayan', issuer: 'Muthoot Fincorp Ltd (MPG)', mpgIssuer: true, isin: 'INE549K07DEMO', quantity: 600, faceValue: 1000, maturityDate: plusMonths(36), dpConfirmation: true }] });
    kycAll(a6); formsDone(a6, true); custodyAll(a6);
    hist(a6, 'MAKER', 'BI', 'SUBMITTED', '', 6); hist(a6, 'CHECKER', 'FC', 'CHECKED', 'DP pledge confirmation verified', 5);
    apps.push(finalize(a6, { status: 'IN_APPROVAL', stepIdx: 2 }));

    // 7 Demat shares (concentration deviation DEMAT-2)
    var a7 = app({ no: 7, scenario: 'Demat Shares case (6-month avg × 50%; single-scrip 40% rule → DEMAT-2)', name: 'Lakshmi Priya Iyer', chitValue: 1200000, period: 40, remaining: 30, age: 10,
      securities: [{ type: 'SHARES', label: 'NIFTY 100 portfolio', owner: 'Lakshmi Priya Iyer', dpConfirmation: true,
        scrips: [{ name: 'HDFC Bank', isin: 'INE040A01034', index: 'NIFTY 100', qty: 500, avg6m: 1650 }, { name: 'Infosys', isin: 'INE009A01021', index: 'NIFTY 100', qty: 400, avg6m: 1580 }, { name: 'ITC', isin: 'INE154A01025', index: 'NIFTY 100', qty: 1200, avg6m: 440 }] }] });
    kycAll(a7); formsDone(a7, false);
    apps.push(finalize(a7, { status: 'DRAFT', devJustified: true }));

    // 8 Mortgage + external guarantor
    var a8 = app({ no: 8, scenario: 'Mortgage case (FSV 150%, 1 external property guarantor for Band A/B)', name: 'Karthikeyan Murugesan', chitValue: 2000000, period: 50, remaining: 35, age: 12, customerType: 'Business Owner',
      sb: { employment: 'Business', netMonthly: 110000, businessYears: 9, existingEmi: 15000, existingChit: 10000 },
      guarantors: [{ name: 'Senthil Rangarajan', employment: 'Private', netMonthly: 65000, serviceYears: 8, property: prop(2500000), relation: 'Friend' }],
      securities: [{ type: 'MORTGAGE', label: 'Residential building, Survey 112/4B', owner: 'Karthikeyan Murugesan', propertyCategory: 'Residential building', marketValue: 3600000, fsv: 2400000, existingEncumbrance: 0, distanceKm: 12, surveyNo: '112/4B', village: 'Thiruverumbur', district: 'Trichy', extent: '2400 sq.ft', modtRegistration: 'Registered', inspectedByBM: true, gpsPhotos: true, originalsDeposited: true, mortgageCreated: false, created: false, status: 'PENDING',
        legal: { status: 'IN_PROGRESS', externalOpinion: true, ecObtained: true, cersai: true } }] });
    kycAll(a8); formsDone(a8, false);
    apps.push(finalize(a8, { status: 'DRAFT' }));

    // 9 Personal surety – Category 1 (all govt)
    var a9 = app({ no: 9, scenario: 'Personal Surety case – Category 1 (all Government employees)', name: 'Usha Rangarajan', chitValue: 400000, period: 40, remaining: 30, age: 5,
      sb: { employment: 'Government', netMonthly: 58000, existingEmi: 8000, existingChit: 2000, retirementDate: '2041-06-30' },
      guarantors: [{ name: 'Murugan Sundaram', employment: 'Government', netMonthly: 47000, retirementDate: '2039-03-31', relation: 'Colleague' },
        { name: 'Selvi Balasubramanian', employment: 'Government', netMonthly: 39000, retirementDate: '2043-05-31', relation: 'Colleague' }],
      securities: [{ type: 'SURETY', label: 'Personal Surety', created: true }] });
    kycAll(a9); formsDone(a9, true);
    hist(a9, 'MAKER', 'BI', 'SUBMITTED', '', 4); hist(a9, 'CHECKER', 'FC', 'CHECKED', 'Surety calculator: Category 1, 2 guarantors', 3);
    apps.push(finalize(a9, { status: 'IN_APPROVAL', stepIdx: 2 }));

    // 10 FOIR Band A – Category 3, FL 5–10L
    var a10 = app({ no: 10, scenario: 'FOIR Band A case – Category 3 surety (FL > ₹5–10 L)', name: 'Krishnamurthy Iyer', chitValue: 1000000, period: 40, remaining: 32, instalment: 25000, age: 6,
      sb: { employment: 'Private', netMonthly: 110000, existingEmi: 15000, existingChit: 10000, serviceYears: 11, property: prop(2000000) },
      guarantors: [{ name: 'Venkatesan Swaminathan', employment: 'Private', netMonthly: 72000, serviceYears: 9, existingEmi: 10000, property: prop(1600000) },
        { name: 'Rajendran Chettiar', employment: 'Business', netMonthly: 90000, businessYears: 14, existingEmi: 20000, property: prop(1400000) },
        { name: 'Anitha Menon', employment: 'Private', netMonthly: 48000, serviceYears: 5, existingEmi: 5000 }],
      securities: [{ type: 'SURETY', label: 'Personal Surety', created: true }] });
    kycAll(a10); formsDone(a10, false);
    apps.push(finalize(a10, { status: 'DRAFT' }));

    // 11 FOIR Band B
    var a11 = app({ no: 11, scenario: 'FOIR Band B case – Category 2 (>50% Govt), FL ≤ ₹5 L', name: 'Saraswathy Venkatesan', chitValue: 500000, period: 40, remaining: 32, instalment: 12500, age: 4,
      sb: { employment: 'Government', netMonthly: 30000, existingEmi: 8000, existingChit: 3000, retirementDate: '2040-01-31' },
      guarantors: [{ name: 'Balasubramanian K', employment: 'Government', netMonthly: 44000, retirementDate: '2042-08-31', existingEmi: 9000 },
        { name: 'Manoj Reddy', employment: 'Private', netMonthly: 38000, serviceYears: 6, existingEmi: 6000, property: prop(900000) }],
      securities: [{ type: 'SURETY', label: 'Personal Surety', created: true }] });
    kycAll(a11); formsDone(a11, true);
    hist(a11, 'MAKER', 'BI', 'SUBMITTED', '', 3);
    apps.push(finalize(a11, { status: 'IN_APPROVAL', stepIdx: 1 }));

    // 12 FOIR Band C
    var a12 = app({ no: 12, scenario: 'FOIR Band C case – Category 3, FL ≤ ₹5 L (3 guarantors, 2 properties, 1 A/B)', name: 'Venkatesan Raman', chitValue: 500000, period: 40, remaining: 30, instalment: 12500, age: 8,
      sb: { employment: 'Private', netMonthly: 32000, existingEmi: 12000, existingChit: 6000, serviceYears: 7, property: prop(1100000) },
      guarantors: [{ name: 'Gowri Sivakumar', employment: 'Private', netMonthly: 55000, serviceYears: 6, existingEmi: 8000, property: prop(950000) },
        { name: 'Dinesh Naidu', employment: 'Business', netMonthly: 64000, businessYears: 8, existingEmi: 30000 },
        { name: 'Hari Krishnan', employment: 'Private', netMonthly: 41000, serviceYears: 4, existingEmi: 20000, existingChit: 18000 }],
      securities: [{ type: 'SURETY', label: 'Personal Surety', created: true }] });
    kycAll(a12); formsDone(a12, false);
    apps.push(finalize(a12, { status: 'DRAFT' }));

    // 13 Negative scoring – PRL + CC3
    var a13 = app({ no: 13, scenario: 'Negative scoring case – PRL legal notice (+2) and CC3 (+1)', name: 'Bala Murugesan', chitValue: 400000, period: 40, remaining: 30, instalment: 10000, age: 11,
      sb: { employment: 'Private', netMonthly: 45000, existingEmi: 9000, serviceYears: 5, property: prop(800000), credit: { prl: true, cc3: true } },
      guarantors: [{ name: 'Chitra Pillai', employment: 'Private', netMonthly: 40000, serviceYears: 6, property: prop(700000) },
        { name: 'Elango Nair', employment: 'Private', netMonthly: 36000, serviceYears: 4 },
        { name: 'Farida Begum', employment: 'Business', netMonthly: 52000, businessYears: 7 }],
      securities: [{ type: 'SURETY', label: 'Personal Surety', created: true }] });
    kycAll(a13); formsDone(a13, false);
    apps.push(finalize(a13, { status: 'DRAFT' }));

    // 14 Additional guarantor requirement – cheque bounces → PS-1
    var a14 = app({ no: 14, scenario: 'Additional guarantor requirement – cheque bounces (+1) → 1 short → DOA PS-1 (L4)', name: 'Jayaraman Subramanian', chitValue: 800000, period: 40, remaining: 30, instalment: 20000, age: 9,
      sb: { employment: 'Private', netMonthly: 95000, existingEmi: 18000, serviceYears: 9, property: prop(1600000), credit: { chequeBounces: 3 } },
      guarantors: [{ name: 'Kalaivani R', employment: 'Private', netMonthly: 70000, serviceYears: 7, existingEmi: 9000, property: prop(1300000) },
        { name: 'Loganathan P', employment: 'Business', netMonthly: 85000, businessYears: 10, existingEmi: 15000 },
        { name: 'Malathi S', employment: 'Private', netMonthly: 50000, serviceYears: 5, existingEmi: 6000 }],
      securities: [{ type: 'SURETY', label: 'Personal Surety', created: true }] });
    kycAll(a14); formsDone(a14, false);
    apps.push(finalize(a14, { status: 'DRAFT', devJustified: true }));

    // 15 Property shortfall → PS-7
    var a15 = app({ no: 15, scenario: 'Property shortfall case – 1 eligible property vs 2 required → DOA PS-7 (L5)', name: 'Naveen Rangarajan', chitValue: 400000, period: 40, remaining: 32, instalment: 10000, age: 7,
      sb: { employment: 'Private', netMonthly: 60000, existingEmi: 10000, serviceYears: 6, property: prop(700000) },
      guarantors: [{ name: 'Preethi Sundar', employment: 'Private', netMonthly: 42000, serviceYears: 5 },
        { name: 'Rekha Gopal', employment: 'Private', netMonthly: 39000, serviceYears: 4, property: prop(400000) }],
      securities: [{ type: 'SURETY', label: 'Personal Surety', created: true }] });
    kycAll(a15); formsDone(a15, true);
    hist(a15, 'MAKER', 'BI', 'SUBMITTED', '', 5); hist(a15, 'CHECKER', 'FC', 'CHECKED', '', 4); hist(a15, 'RECOMMEND_BM', 'L1_BM', 'RECOMMENDED', 'Recommend PS-7', 3);
    apps.push(finalize(a15, { status: 'IN_APPROVAL', stepIdx: 3, devJustified: true }));

    // 16 Security shortfall – gold insufficient, no surety
    var a16 = app({ no: 16, scenario: 'Security shortfall case – gold covers 62% of FL, beyond clean-liability limits', name: 'Indira Lakshmanan', chitValue: 600000, period: 30, remaining: 22, age: 2,
      securities: [{ type: 'GOLD', label: 'Gold – 4 chains', owner: 'Indira Lakshmanan', grossWeight: 42, stoneWeight: 0.8, purity: 22, rate: gRate, signatureTallied: true, weightsCrossChecked: true }] });
    kycAll(a16);
    apps.push(finalize(a16, { status: 'DRAFT' }));

    // 17 Standard approval – approved, ready to disburse
    var a17 = app({ no: 17, scenario: 'Standard approval case – FD, approved by L1, pending disbursement', name: 'Subrahmanyam Naidu', chitValue: 800000, period: 40, remaining: 25, age: 14,
      securities: [{ type: 'FD', label: 'FD – State Bank of India', owner: 'Subrahmanyam Naidu', bankType: 'Scheduled Bank (non co-operative)', bank: 'SBI, Anna Nagar', fdNo: 'SBI40031177', principal: 520000, maturityValue: 590000, maturityDate: plusMonths(28), lienConfirmed: true }] });
    kycAll(a17); formsDone(a17, true); custodyAll(a17);
    a17.voucher = { stampDuty: 200, verificationCharges: 500, documentationCharges: 750, miscCharges: 0, encumbranceCharges: 0, gstOnCharges: 225, thisChitInstalment: 20000, oope: 0, otherChits: [], fdMandate: 0,
      voucherDate: dateOnly(new Date().toISOString()), bank: { holder: 'Subrahmanyam Naidu', account: 'XXXXXXXX4471', bankName: 'Indian Overseas Bank, Anna Nagar', ifsc: 'IOBA0001234', proof: 'Cancelled Cheque', verified: true } };
    hist(a17, 'MAKER', 'BI', 'SUBMITTED', '', 10); hist(a17, 'CHECKER', 'FC', 'CHECKED', '', 9); hist(a17, 'APPROVE', 'L1_BM', 'APPROVED', 'Within L1 secured limit', 8);
    apps.push(finalize(a17, { status: 'APPROVED', stepIdx: 3 }));

    // 18 Deviation required – mortgage FSV 130% → MORT-3 (L5)
    var a18 = app({ no: 18, scenario: 'Deviation-required case – Mortgage FSV coverage 130% → DOA MORT-3 (L5)', name: 'Gopi Krishnan', chitValue: 1500000, period: 50, remaining: 40, age: 13, customerType: 'Business Owner',
      sb: { employment: 'Business', netMonthly: 120000, businessYears: 11, existingEmi: 20000, existingChit: 15000 },
      guarantors: [{ name: 'Prabu Kumar', employment: 'Private', netMonthly: 80000, serviceYears: 10, property: prop(2400000), relation: 'Business Associate' }],
      securities: [{ type: 'MORTGAGE', label: 'Commercial building, Door 44, Bazaar St', owner: 'Gopi Krishnan', propertyCategory: 'Commercial plot/building', marketValue: 2600000, fsv: 1560000, existingEncumbrance: 0, distanceKm: 18, surveyNo: '448/2', village: 'Palayamkottai', district: 'Tirunelveli', extent: '1800 sq.ft', modtRegistration: 'Registered', inspectedByBM: true, gpsPhotos: true, originalsDeposited: true, mortgageCreated: true,
        legal: { status: 'CLEARED', externalOpinion: true, ecObtained: true, cersai: true, titleChain: true, officer: 'Adv. S. Meenakshi (Legal Officer)', clearedAt: dateOnly(daysAgo(6)) } }] });
    kycAll(a18); formsDone(a18, true); custodyAll(a18);
    hist(a18, 'MAKER', 'BI', 'SUBMITTED', '', 8); hist(a18, 'CHECKER', 'FC', 'CHECKED', 'FSV 130% — MORT-3 deviation raised', 7); hist(a18, 'RECOMMEND_BM', 'L1_BM', 'RECOMMENDED', '', 6); hist(a18, 'RECOMMEND_RM', 'L3_RCM', 'RECOMMENDED', 'Recommend MORT-3', 5);
    apps.push(finalize(a18, { status: 'IN_APPROVAL', stepIdx: 4, devJustified: true }));

    // 19 Rejected – suit filed
    var a19 = app({ no: 19, scenario: 'Rejected application – subscriber suit-filed (POL §5.2)', name: 'Dinesh Chettiar', chitValue: 500000, period: 40, remaining: 34, instalment: 12500, age: 15,
      sb: { employment: 'Business', netMonthly: 70000, businessYears: 6, credit: { suitFiled: true } },
      guarantors: [{ name: 'Rani Sundar', employment: 'Private', netMonthly: 45000, serviceYears: 6, property: prop(900000) }, { name: 'Kumar Raja', employment: 'Private', netMonthly: 41000, serviceYears: 5, property: prop(800000) }],
      securities: [{ type: 'SURETY', label: 'Personal Surety', created: false }] });
    kycAll(a19);
    hist(a19, 'MAKER', 'BI', 'SUBMITTED', '', 12); hist(a19, 'CHECKER', 'FC', 'REJECTED', 'Credit bureau: suit-filed loan as borrower — Rejection per POL §5.2', 11);
    apps.push(finalize(a19, { status: 'REJECTED', stepIdx: 1 }));

    // 20 Fully approved and disbursed
    var a20 = app({ no: 20, scenario: 'Fully approved and disbursed – Gold + FD, custody complete', name: 'Lakshmi Narayanan', chitValue: 1000000, period: 40, remaining: 24, age: 25,
      securities: [{ type: 'GOLD', label: 'Gold – necklace set', owner: 'Lakshmi Narayanan', grossWeight: 48, stoneWeight: 2, purity: 22, rate: gRate, signatureTallied: true, weightsCrossChecked: true },
        { type: 'FD', label: 'FD – Muthoot Capital (MCSL)', owner: 'Lakshmi Narayanan', bankType: 'MCSL', bank: 'MCSL Kochi', fdNo: 'MCSL-22019', principal: 300000, maturityValue: 340000, maturityDate: plusMonths(26), lienConfirmed: true }] });
    kycAll(a20); formsDone(a20, true); custodyAll(a20);
    var today = dateOnly(daysAgo(18));
    a20.voucher = { stampDuty: 200, verificationCharges: 500, documentationCharges: 750, miscCharges: 100, encumbranceCharges: 0, gstOnCharges: 243, thisChitInstalment: 25000, oope: 150, otherChits: [{ chitNo: 'MCG/001/221-T4', amount: 5000 }], fdMandate: 0,
      voucherDate: today, remittanceDate: today, utr: 'UTRDEMO2026' + '88123', bank: { holder: 'Lakshmi Narayanan', account: 'XXXXXXXX9031', bankName: 'Karur Vysya Bank, Coimbatore', ifsc: 'KVBL0001122', proof: 'Bank Passbook / Account Statement', verified: true } };
    a20.forms['PMMD-08'] = { generated: true, executed: true }; a20.forms['PMMD-09'] = { generated: true, executed: true };
    hist(a20, 'MAKER', 'BI', 'SUBMITTED', '', 22); hist(a20, 'CHECKER', 'FC', 'CHECKED', '', 21); hist(a20, 'APPROVE', 'L1_BM', 'APPROVED', 'FL ₹6 L secured — within L1 limit (proposed DOA)', 20);  hist(a20, 'DISBURSE', 'DISB', 'DISBURSED', 'Voucher date = remittance date', 18);
    finalize(a20, { status: 'DISBURSED', stepIdx: 3 });
    a20.subscriberStatus = 'Prized-Paid'; a20.disbursedAt = daysAgo(18);
    apps.push(a20);

    // 21 FOIR > 250% – PS blocked
    var a21 = app({ no: 21, scenario: 'FOIR above 250% – Personal Surety option not permitted (POL note i)', name: 'Priya Natarajan', chitValue: 600000, period: 30, remaining: 24, instalment: 20000, age: 3,
      sb: { employment: 'Private', netMonthly: 12000, existingEmi: 9000, existingChit: 4000, serviceYears: 3 },
      guarantors: [{ name: 'Vijay Kannan', employment: 'Government', netMonthly: 52000, retirementDate: '2045-01-31' }, { name: 'Deepa Srinivasan', employment: 'Government', netMonthly: 47000, retirementDate: '2044-01-31' }, { name: 'Bala Kumar', employment: 'Government', netMonthly: 46000, retirementDate: '2046-01-31' }],
      securities: [{ type: 'SURETY', label: 'Personal Surety', created: false }] });
    kycAll(a21);
    apps.push(finalize(a21, { status: 'DRAFT' }));

    // 22 Gold clean liability deviation
    var a22 = app({ no: 22, scenario: 'Gold with clean liability 8% of FL → DOA GEN-5 (L3)', name: 'Nandhini Elango', chitValue: 400000, period: 25, remaining: 15, age: 5,
      securities: [{ type: 'GOLD', label: 'Gold – bangles', owner: 'Nandhini Elango', grossWeight: 33, stoneWeight: 0.5, purity: 22, rate: gRate, signatureTallied: true, weightsCrossChecked: true }] });
    kycAll(a22); formsDone(a22, true); custodyAll(a22);
    hist(a22, 'MAKER', 'BI', 'SUBMITTED', '', 4); hist(a22, 'CHECKER', 'FC', 'CHECKED', 'Uncovered 8% of FL', 3); hist(a22, 'RECOMMEND_BM', 'L1_BM', 'RECOMMENDED', '', 2);
    apps.push(finalize(a22, { status: 'IN_APPROVAL', stepIdx: 3, devJustified: true }));

    apps.forEach(function (a) { a.audit = []; });
    return apps;
  }

  /* ---------------------------------------------------------------- persistence */
  var PMStore = {
    init: function () {
      if (String(localStorage.getItem(VKEY)) !== String(SCHEMA) || !read(KEY, null)) this.reseed();
      return this;
    },
    reseed: function () {
      write(KEY, generate());
      write('pm_expenses', global.ExpenseEngine ? global.ExpenseEngine.seed() : []);
      localStorage.setItem(VKEY, String(SCHEMA));
    },
    all: function () { return read(KEY, []); },
    get: function (id) { return this.all().find(function (a) { return a.id === id; }) || null; },
    save: function (a) {
      var list = this.all();
      a.updatedAt = new Date().toISOString();
      E.syncDeviations(a);
      var i = list.findIndex(function (x) { return x.id === a.id; });
      if (i >= 0) list[i] = a; else list.push(a);
      write(KEY, list);
      return a;
    },
    nextId: function () {
      var max = 0; this.all().forEach(function (a) { var n = parseInt(a.id.split('-').pop(), 10); if (n > max) max = n; });
      return 'PM-2027-' + String(max + 1).padStart(4, '0');
    },
    blank: function (role) {
      var a = app({ name: '', scenario: 'New application (DEMO)', age: 0 });
      a.id = this.nextId(); a.scenario = 'New application'; a.scenarioNo = null; a.customer.name = ''; a.subscriber.name = '';
      a.customer.pan = ''; a.customer.mobile = ''; a.customer.aadhaarRef = ''; a.securities = []; a.guarantors = []; a.chit.groupNo = ''; a.chit.ticketNo = '';
      a.createdBy = role; a.subscriber.incomeVerified = false; a.subscriber.netMonthly = 0;
      a.createdAt = a.updatedAt = new Date().toISOString(); a.applicationDate = a.createdAt.slice(0, 10); a.chit.auctionDate = ''; a.demo = true;
      return a;
    },
    log: function (a, role, action, detail) {
      a.audit = a.audit || [];
      var entry = { at: new Date().toISOString(), role: role, roleLabel: global.Permissions ? Permissions.roleLabel(role) : role, action: action, detail: detail || '' };
      a.audit.unshift(entry);
      if (global.LOS_DB) LOS_DB.appendAudit({ caseId: a.id, actorRole: role, actorLabel: entry.roleLabel, action: 'PM:' + action, detail: detail || '' });
    },
    notify: function (role, msg, id) { if (global.LOS_DB && role) LOS_DB.appendNotification({ role: role, message: msg, caseId: null, pmId: id }); },

    /* -------------------------------------------------------------- workflow */
    stageLabel: function (a) {
      var st = (a.approval || {}).status;
      if (st === 'DRAFT') return 'Draft – with Maker';
      if (st === 'RETURNED') return 'Returned to Maker';
      if (st === 'REJECTED') return 'Rejected';
      if (st === 'DISBURSED') return 'Disbursed – Prized-Paid';
      if (st === 'APPROVED') return 'Approved – pending disbursement';
      var rt = E.routing(a), s = rt.chain[a.approval.stepIdx];
      return s ? 'Pending: ' + s.label : st;
    },
    pendingRole: function (a) {
      var st = (a.approval || {}).status;
      if (st === 'DRAFT' || st === 'RETURNED') return 'BI';
      if (st === 'APPROVED') return 'DISB';
      if (st !== 'IN_APPROVAL') return null;
      var s = E.routing(a).chain[a.approval.stepIdx];
      return s ? s.role : null;
    },
    /** guards for Maker submit */
    submitBlockers: function (a) {
      var b = [];
      E.syncDeviations(a);
      if (!a.customer.name) b.push('Customer name is required');
      if (!a.chit.groupNo || !a.chit.ticketNo || !a.chit.auctionDate) b.push('Chit group, ticket and auction date are required');
      if (!(E.futureLiability(a) > 0)) b.push('Future Liability must be greater than zero');
      if (!(a.securities || []).length) b.push('At least one security must be offered (POL §1.2)');
      var kyc = E.kycAssess(a, true); if (!kyc.complete) b.push('GN-2 KYC / income documentation not uploaded for: ' + kyc.parties.filter(function (p) { return !p.complete; }).map(function (p) { return p.party.name || p.party.key; }).join(', '));
      var needIncome = E.hasType(a, 'SURETY') || E.hasType(a, 'MORTGAGE');
      if (needIncome && E.subscriberFoir(a).pct == null) b.push('FOIR not computed — verified monthly income required');
      if (needIncome && !a.subscriber.incomeVerified) b.push('Subscriber income not verified');
      (a.deviationBlocks || []).forEach(function (x) { b.push(x); });
      (a.deviations || []).filter(function (d) { return d.active !== false && (!d.justification || !d.mitigation); }).forEach(function (d) { b.push('Deviation ' + d.code + ' needs justification and risk mitigation before submission'); });
      return b;
    },
    checkBlockers: function (a) {
      var b = [];
      var kyc = E.kycAssess(a); if (!kyc.complete) b.push('GN-2 documents not yet verified for: ' + kyc.parties.filter(function (p) { return !p.complete; }).map(function (p) { return p.party.name || p.party.key; }).join(', ') + (kyc.rejected ? ' (' + kyc.rejected + ' rejected – return to Maker for re-upload)' : ''));
      (a.securities || []).filter(function (s) { return s.status !== 'REJECTED' && s.type !== 'SURETY'; }).forEach(function (s) { if (s.status !== 'VERIFIED') b.push('Security ' + (s.label || s.type) + ' not verified'); });
      (a.guarantors || []).forEach(function (g) { if (!g.verified) b.push('Guarantor ' + g.name + ' verification pending (KYC / income / FI)'); });
      (a.securities || []).filter(function (s) { return s.type === 'MORTGAGE' && s.status !== 'REJECTED'; }).forEach(function (s) { if ((s.legal || {}).status !== 'CLEARED') b.push('Property legal verification not cleared for ' + (s.label || 'mortgage')); });
      return b;
    },
    approveBlockers: function (a) {
      var b = [];
      var rt = E.routing(a);
      if (rt.notPermitted.length) b.push('Non-permitted deviation(s): ' + rt.notPermitted.join(', '));
      if (rt.undefinedAuthority.length) b.push('Deviation(s) with no authority defined in DOA (pending clarification): ' + rt.undefinedAuthority.join(', '));
      (a.deviations || []).filter(function (d) { return d.active !== false && d.status !== 'APPROVED'; }).forEach(function (d) { b.push('Deviation ' + d.code + ' (' + d.authority + ' & above) is ' + d.status + ' — mandatory deviation approval cannot be bypassed'); });
      (a.deviationBlocks || []).forEach(function (x) { b.push(x); });
      return b;
    },
    /** act(id, action, role, remarks, extra) → {ok, error, app} */
    act: function (id, action, role, remarks, extra) {
      var a = this.get(id); if (!a) return { ok: false, error: 'Application not found' };
      E.syncDeviations(a);
      var rt = E.routing(a);
      var st = a.approval.status;
      var step = rt.chain[a.approval.stepIdx] || {};
      function fail(m) { return { ok: false, error: m }; }
      var me = this;
      function adv(newStatus, what) {
        a.approval.history.push({ step: step.step || action, role: role, action: what, remarks: remarks || '', at: new Date().toISOString(), level: E.roleLevel(role), draftDOA: true });
        if (newStatus) a.approval.status = newStatus;
      }
      switch (action) {
        case 'submit':
          if (role !== 'BI') return fail('Only the Maker (Branch Initiator / Processing Officer) can submit');
          if (st !== 'DRAFT' && st !== 'RETURNED') return fail('Application is not with the Maker');
          var sb = this.submitBlockers(a); if (sb.length) return fail('Cannot submit:\n• ' + sb.join('\n• '));
          step = rt.chain[0]; adv('IN_APPROVAL', st === 'RETURNED' ? 'RESUBMITTED' : 'SUBMITTED'); a.approval.stepIdx = 1;
          break;
        case 'forward': // checker / recommender
          if (st !== 'IN_APPROVAL') return fail('Application is not in the approval workflow');
          if (step.role !== role) return fail('This step is pending with ' + Permissions.roleLabel(step.role) + ', not ' + Permissions.roleLabel(role));
          if (step.step === 'APPROVE') return fail('Use Approve at the approval step');
          if (step.step === 'CHECKER') { var cb = this.checkBlockers(a); if (cb.length) return fail('Checker cannot verify:\n• ' + cb.join('\n• ')); }
          adv(null, step.step === 'CHECKER' ? 'CHECKED' : 'RECOMMENDED'); a.approval.stepIdx++;
          break;
        case 'approve':
          if (st !== 'IN_APPROVAL' || step.step !== 'APPROVE') return fail('Application is not at the approval step');
          var lvl = E.roleLevel(role);
          if (!lvl || E.levelIdx(lvl) < E.levelIdx(step.level)) return fail('Approval needs ' + step.level + ' (' + E.levelInfo(step.level).designation + ') or above under the proposed DOA; your role is ' + Permissions.roleLabel(role));
          var ab = this.approveBlockers(a); if (ab.length) return fail('Cannot approve:\n• ' + ab.join('\n• '));
          adv('APPROVED', 'APPROVED'); a.approval.stepIdx++; a.approval.approvedLevel = lvl; a.approval.approvedAt = new Date().toISOString();
          break;
        case 'escalate':
          if (st !== 'IN_APPROVAL' || step.step !== 'APPROVE') return fail('Only the approval step can be escalated');
          if (E.roleLevel(role) !== step.level && role !== step.role) return fail('Only the pending approver can escalate');
          var ni = E.levelIdx(step.level) + 1; if (ni >= E.LEVELS.length) return fail('Already at highest level');
          a.approval.escalatedTo = E.LEVELS[ni];
          adv(null, 'ESCALATED to ' + E.LEVELS[ni]);
          break;
        case 'return':
          if (st !== 'IN_APPROVAL') return fail('Application is not in the approval workflow');
          if (step.role !== role && !(step.step === 'APPROVE' && E.roleLevel(role) && E.levelIdx(E.roleLevel(role)) >= E.levelIdx(step.level))) return fail('Only the pending reviewer can return the case');
          if (!remarks) return fail('Remarks are mandatory when returning a case');
          adv('RETURNED', 'RETURNED'); a.approval.stepIdx = 0;
          break;
        case 'reject':
          if (['IN_APPROVAL', 'DRAFT', 'RETURNED'].indexOf(st) === -1) return fail('Application cannot be rejected in status ' + st);
          var canRej = (st === 'IN_APPROVAL' && (step.role === role || (E.roleLevel(role) && step.level && E.levelIdx(E.roleLevel(role)) >= E.levelIdx(step.level)))) || ((st === 'DRAFT' || st === 'RETURNED') && (role === 'FC' || role === 'L1_BM'));
          if (!canRej) return fail('Your role cannot reject this application at its current step');
          if (!remarks) return fail('Rejection reason is mandatory');
          adv('REJECTED', 'REJECTED');
          break;
        case 'disburse':
          if (role !== 'DISB') return fail('Only the Disbursement team can disburse');
          if (st !== 'APPROVED') return fail('Application must be DOA-approved first');
          var v = a.voucher || {};
          if (!v.voucherDate || !v.remittanceDate) return fail('Voucher date and actual remittance date are both required (POL §4.4)');
          if (v.voucherDate !== v.remittanceDate) return fail('Voucher date (' + v.voucherDate + ') differs from remittance date (' + v.remittanceDate + '). POL §4.4 treats this as an exception needing designated-authority approval — authority not defined in documents (AMB-09). Disbursement blocked.');
          if (!v.utr) return fail('UTR / cheque reference is required');
          var sc = E.scrutiny(a); var open = sc.open.filter(function (i) { return !/DOA approval/.test(i.text); });
          if (open.length) return fail('PMMD-02 final scrutiny has open items:\n• ' + open.map(function (i) { return i.text; }).join('\n• '));
          step = { step: 'DISBURSE' }; adv('DISBURSED', 'DISBURSED'); a.subscriberStatus = 'Prized-Paid'; a.disbursedAt = new Date().toISOString();
          a.forms['PMMD-08'] = Object.assign(a.forms['PMMD-08'] || {}, { generated: true, executed: true });
          break;
        default: return fail('Unknown action');
      }
      this.log(a, role, action.toUpperCase(), remarks || '');
      this.save(a);
      var next = this.pendingRole(a);
      if (next) this.notify(next, 'PM ' + a.id + ' (' + a.customer.name + '): ' + this.stageLabel(a), a.id);
      return { ok: true, app: a };
    },
    /** deviation decision by authority */
    decideDeviation: function (id, code, decision, role, remarks) {
      var a = this.get(id); if (!a) return { ok: false, error: 'Not found' };
      E.syncDeviations(a);
      var d = (a.deviations || []).find(function (x) { return x.code === code; });
      if (!d) return { ok: false, error: 'Deviation not found' };
      if (d.authority === 'NOT_PERMITTED') return { ok: false, error: 'This deviation is NOT PERMITTED under the DOA matrix' };
      if (d.authority === 'NOT_DEFINED') return { ok: false, error: 'No approving authority is defined for this deviation in the DOA (pending company clarification)' };
      if (!E.canApproveDeviation(role, d)) return { ok: false, error: 'Deviation ' + code + ' needs ' + d.authority + ' & above; your role (' + Permissions.roleLabel(role) + ') is not authorised' };
      if (decision === 'APPROVED' && (!d.justification || !d.mitigation)) return { ok: false, error: 'Justification and risk mitigation must be recorded before approval' };
      if (decision === 'APPROVED' && !d.prereqComplied) return { ok: false, error: 'Prerequisites ("' + d.prerequisites + '") must be confirmed as complied' };
      if (!remarks) return { ok: false, error: 'Approval remarks are mandatory' };
      d.status = decision; d.decidedBy = role; d.decidedAt = new Date().toISOString(); d.remarks = remarks;
      d.history = d.history || []; d.history.push({ action: decision, role: role, at: d.decidedAt, remarks: remarks, draftDOA: true });
      this.log(a, role, 'DEVIATION_' + decision, code + ': ' + remarks);
      this.save(a);
      return { ok: true, app: a };
    },
    roleCanEdit: function (a, role) {
      var st = (a.approval || {}).status;
      if (role === 'ADMIN') return false;
      if (st === 'DRAFT' || st === 'RETURNED') return role === 'BI';
      if (st === 'IN_APPROVAL') return role === this.pendingRole(a) && ['FC'].indexOf(role) !== -1;
      return false;
    },
    generate: generate
  };
  global.PMStore = PMStore;
})(window);
