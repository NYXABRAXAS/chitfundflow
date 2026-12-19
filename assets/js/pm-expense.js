/* ExpenseEngine — Expense Approval & Interest Waiver DOA (EXP, 15/12/2026). Kept completely
   separate from the Prize Money credit DOA. All limits are DRAFT_PENDING_CONFIRMATION. */
(function (global) {
  var X = global.PM_POLICY.expense;
  function num(v) { var n = parseFloat(v); return isNaN(n) ? 0 : n; }
  function inr(n) { return '₹' + Math.round(num(n)).toLocaleString('en-IN'); }
  var ROLE_FOR = {
    'Branch Manager': 'L1_BM', 'L1 Manager': 'L1_BM', 'Branch Manager / Unit Head': 'L1_BM', 'Regional Manager': 'L2_RM', 'Regional Manger': 'L2_RM',
    'Regional Credit Manager': 'L3_RCM', 'Zonal Manager': 'L4_ZM', 'Chief Business Officer': 'L5_CBO', 'Chief Business Officer (CBO)': 'L5_CBO', 'CBO': 'L5_CBO',
    'Head – Collections': 'HOF', 'Infrastructure Head': 'HOF', 'National Operation Head/CBO': 'HOF', 'National Credit Head': 'HOF', 'Refer to HO – National Operation Head': 'HOF'
  };

  /** evaluate(req) -> {authority, role, permitted, reasons[], ref} */
  function evaluate(r) {
    var res = { authority: null, role: null, permitted: true, reasons: [], ref: '' };
    function fail(m) { res.permitted = false; res.reasons.push(m); }
    switch (r.kind) {
      case 'SUB_WAIVER': {
        res.ref = 'EXP §1';
        var days = num(r.daysSinceEnrolment), amt = num(r.amount);
        var row = days <= 0 ? X.substitutionWaiver[0] : X.substitutionWaiver.find(function (x) { return x.withinDays && days <= x.withinDays; });
        if (!row) { fail('Additional waiver beyond 90 days of enrolment is not covered — special approval from CBO or higher (EXP note)'); res.authority = 'CBO or higher (special approval)'; break; }
        res.authority = row.authority;
        var cap = row.limitType === 'INTEREST_DUE' ? num(r.interestDue) : num(r.instalmentDue);
        res.reasons.push(row.nature + ': ' + row.limit + ' → cap ' + inr(cap));
        if (amt > cap) fail('Requested ' + inr(amt) + ' exceeds cap ' + inr(cap));
        res.reasons.push('Cumulative waiver treatment pending clarification (AMB-22); evaluated per instance');
        break;
      }
      case 'NP_WAIVER': {
        res.ref = 'EXP §2';
        var a = num(r.amount), prior = num(r.priorWaivers);
        var row2 = X.nonPrizedWaiver.find(function (x) { return a <= x.maxPerInstance && prior < x.frequency; });
        if (!row2) { fail('Exceeds ₹50,000 per instance or the chit has already had 3 waivers — not within delegated powers'); res.authority = 'Not within matrix'; break; }
        res.authority = row2.authority;
        res.reasons.push(inr(a) + ' within ' + row2.authority + ' limit ' + inr(row2.maxPerInstance) + '; ' + row2.freqText + ' (prior waivers on chit: ' + prior + ')');
        if (!r.justification) fail('Documented justification is mandatory');
        break;
      }
      case 'PP_WAIVER': {
        res.ref = 'EXP §3';
        if (num(r.priorWaivers) > 0) { fail('Only one waiver instance is permitted per chit during its entire tenure'); }
        if (num(r.overdue) > 0) fail('Customer must clear all outstanding overdues (' + inr(r.overdue) + ' pending)');
        var amt3 = num(r.amount), tot = num(r.totalInterest);
        var row3 = X.prizedPaidWaiver.find(function (x) { return amt3 <= Math.min(x.pct * tot, x.ceiling); });
        if (!row3) { fail('Exceeds 40% of total interest / ₹50,000 ceiling — beyond delegated powers'); res.authority = 'Not within matrix'; break; }
        res.authority = row3.authority;
        res.reasons.push('Lower of ' + Math.round(row3.pct * 100) + '% of total interest (' + inr(row3.pct * tot) + ') and ceiling ' + inr(row3.ceiling) + ' = ' + inr(Math.min(row3.pct * tot, row3.ceiling)));
        break;
      }
      case 'AFTER_HOURS': {
        res.ref = 'EXP §2/§3 Exclusion';
        res.authority = 'Branch Manager';
        if (!r.creditDate || !r.dueDate) fail('Bank-statement credit date and due date are required');
        else if (new Date(r.creditDate) > new Date(r.dueDate)) fail('Bank statement credit date ' + r.creditDate + ' is after due date ' + r.dueDate + ' — reversal not permitted');
        else res.reasons.push('Credit date on/before due date — BM may reverse charges without additional approval');
        if (!r.bmVerified) fail('BM must verify the credit date before authorising the reversal');
        break;
      }
      case 'EXPENSE': {
        var h = X.heads.find(function (x) { return x.sl === num(r.headSl); });
        if (!h) { fail('Expense head not covered — special approval from CBO or higher irrespective of amount (EXP note)'); res.authority = 'CBO or higher'; res.ref = 'EXP §4 note'; break; }
        res.ref = 'EXP §4 #' + h.sl; res.authority = h.authority;
        res.reasons.push(h.head + ': ' + h.limit);
        if (h.oncePerFY && num(r.priorThisFY) > 0) fail('Local travel deviation permitted only once in a financial year');
        if (h.lowerOf) {
          var payable = Math.min(num(r.agreementAmount), num(r.systemAmount));
          res.reasons.push('Payable = lower of agreement ' + inr(r.agreementAmount) + ' and MChit system ' + inr(r.systemAmount) + ' = ' + inr(payable));
          if (num(r.amount) > payable) fail('Requested ' + inr(r.amount) + ' exceeds payable ' + inr(payable));
        }
        if (h.elecNormal || h.elecAbnormal) {
          var avg = num(r.avgPrev3);
          var abnormal = avg > 0 && num(r.amount) > 1.2 * avg;
          var correct = abnormal ? X.heads.find(function (x) { return x.elecAbnormal; }) : X.heads.find(function (x) { return x.elecNormal; });
          res.authority = correct.authority; res.ref = 'EXP §4 #' + correct.sl;
          res.reasons.push('Bill ' + inr(r.amount) + ' vs 120% of 3-month average ' + inr(1.2 * avg) + ' → ' + (abnormal ? 'Abnormal' : 'Normal'));
        }
        if (h.repairMax && num(r.amount) > h.repairMax) { var up = X.heads.find(function (x) { return x.repairAbove; }); res.authority = up.authority; res.ref = 'EXP §4 #17'; res.reasons.push('Above ₹2,000 → prior sanction by Infrastructure Head before procurement'); if (!r.priorSanction) fail('Prior sanction required before procurement'); }
        if (h.repairAbove && !r.priorSanction) fail('Prior sanction required before procurement');
        if (h.assetOver && num(r.amount) <= h.assetOver) res.reasons.push('Asset ≤ ₹1,000 — not covered by #15; treat under applicable head');
        if (r.requesterRole && ROLE_FOR[res.authority] === r.requesterRole) fail('Conflict of interest: employees shall not approve their own expenses (EXP §8.6)');
        break;
      }
      case 'BRANCH_MONTHLY': {
        res.ref = 'EXP §5'; res.authority = 'Branch Manager';
        var cat = r.branchCategory || 'E';
        var limits = X.branchMonthly[cat];
        X.branchMonthly.heads.forEach(function (hd, i) {
          var spent = num((r.spend || [])[i]);
          var ok = spent <= limits[i];
          res.reasons.push(hd + ': ' + inr(spent) + ' / limit ' + inr(limits[i]) + (ok ? '' : ' — EXCEEDED'));
          if (!ok) fail(hd + ' exceeds category ' + cat + ' limit (limits are head-specific and not transferable)');
        });
        var total = (r.spend || []).reduce(function (s, v) { return s + num(v); }, 0);
        if (total > X.branchMonthly.total[cat]) fail('Total ' + inr(total) + ' exceeds monthly ceiling ' + inr(X.branchMonthly.total[cat]));
        if (num(r.pettyCash) > X.branchMonthly.pettyCash[cat]) fail('Petty cash replenishment ' + inr(r.pettyCash) + ' exceeds limit ' + inr(X.branchMonthly.pettyCash[cat]));
        break;
      }
      case 'DECEASED': {
        res.ref = 'EXP §7';
        var v = num(r.value), paid = r.chitState === 'Prized-Paid';
        var row4 = X.deceased.find(function (x) { var cap = paid ? x.upToPaidSecurity : x.upToUnpaid; return cap == null || v <= cap; });
        res.authority = row4.authority;
        res.reasons.push((paid ? 'Security release value ' : 'Aggregate gross paid value ') + inr(v) + ' → ' + row4.authority);
        if (!r.docsVerified) fail('Required documents & deceased-claim procedure compliance must be verified');
        if (row4.bmVisit && !r.bmVisit) fail('Physical enquiry and confirmation by BM or above is mandatory at this value');
        break;
      }
    }
    res.role = ROLE_FOR[res.authority] || null;
    return res;
  }
  function branchClass(atoCrore) {
    var a = num(atoCrore), warn = (a === 3 || a === 5 || a === 10) ? 'Boundary value — classification pending clarification (EXP §6, AMB-21)' : '';
    var cat = a > 10 ? 'A' : a >= 5 ? 'B' : a > 3 ? 'C' : a >= 2 ? 'D' : 'E';
    return { cat: cat, warn: warn };
  }
  function seed() {
    var list = [
      { kind: 'SUB_WAIVER', title: 'Substitution enrolment interest waiver', branch: 'Chennai HO', chit: 'MCG/001/233-T12', amount: 2400, interestDue: 2600, instalmentDue: 25000, daysSinceEnrolment: 0 },
      { kind: 'SUB_WAIVER', title: 'Additional substitution waiver (day 38)', branch: 'Trichy Main', chit: 'MCG/002/251-T3', amount: 18000, interestDue: 0, instalmentDue: 20000, daysSinceEnrolment: 38 },
      { kind: 'NP_WAIVER', title: 'Non-prized interest waiver – medical hardship', branch: 'Madurai Central', chit: 'MCG/003/244-T7', amount: 14000, priorWaivers: 0, justification: 'Subscriber hospitalised; delay of 2 instalments (DEMO)' },
      { kind: 'PP_WAIVER', title: 'Prized-paid interest waiver', branch: 'Coimbatore North', chit: 'MCG/004/229-T18', amount: 9000, totalInterest: 52000, overdue: 0, priorWaivers: 0 },
      { kind: 'PP_WAIVER', title: 'Prized-paid waiver with overdue (blocked)', branch: 'Salem Branch', chit: 'MCG/005/230-T2', amount: 6000, totalInterest: 41000, overdue: 12500, priorWaivers: 0 },
      { kind: 'AFTER_HOURS', title: 'NEFT credited after banking hours', branch: 'Erode Branch', chit: 'MCG/006/219-T9', creditDate: '2026-12-10', dueDate: '2026-12-10', bmVerified: true },
      { kind: 'EXPENSE', title: 'Agent commission – Dec 2026', branch: 'Tirunelveli', headSl: 6, amount: 18200, agreementAmount: 18200, systemAmount: 17650 },
      { kind: 'EXPENSE', title: 'Electricity bill – Dec 2026', branch: 'Vellore Branch', headSl: 11, amount: 14800, avgPrev3: 10500 },
      { kind: 'EXPENSE', title: 'AC repair', branch: 'Chennai HO', headSl: 16, amount: 3800, priorSanction: true },
      { kind: 'EXPENSE', title: 'Retainer fee – legal counsel', branch: 'Madurai Central', headSl: 13, amount: 15000 },
      { kind: 'BRANCH_MONTHLY', title: 'Monthly branch expenses – Nov 2026', branch: 'Salem Branch', branchCategory: 'D', spend: [9400, 0, 1150], pettyCash: 9000 },
      { kind: 'DECEASED', title: 'Deceased claim – non-prized chits', branch: 'Trichy Main', chitState: 'Non-Prized', value: 380000, docsVerified: true, bmVisit: true }
    ];
    return list.map(function (r, i) {
      r.id = 'EXP-2027-' + String(i + 1).padStart(4, '0'); r.demo = true; r.status = 'PENDING'; r.createdAt = new Date(Date.now() - (i + 1) * 86400000).toISOString();
      r.history = [{ action: 'RAISED', role: 'BI', at: r.createdAt }];
      return r;
    });
  }
  global.ExpenseEngine = { evaluate: evaluate, branchClass: branchClass, seed: seed, ROLE_FOR: ROLE_FOR };
})(window);
