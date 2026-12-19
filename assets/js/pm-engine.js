/* PolicyEngine — every Prize Money calculation, validation, deviation and routing decision.
   Pure functions over a PM application object; all thresholds are read through rv(), which
   returns the admin-maintained (versioned) value from the Policy Configuration module and
   falls back to PM_POLICY. Every result carries the rule / page it came from. */
(function (global) {
  var P = global.PM_POLICY;
  var LAKH = P.LAKH;
  var LEVELS = ['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7'];

  function storedRules() {
    try { var r = JSON.parse(localStorage.getItem('pm_rules')); if (r && r.length) return r; } catch (e) {}
    return P.rules;
  }
  function rv(id) {
    var list = storedRules();
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i].value;
    for (var j = 0; j < P.rules.length; j++) if (P.rules[j].id === id) return P.rules[j].value;
    return null;
  }
  function ruleStatus(id) {
    var list = storedRules();
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i].status;
    return null;
  }
  function num(v) { var n = parseFloat(v); return isNaN(n) ? 0 : n; }
  function r2(n) { return Math.round(n * 100) / 100; }
  function inr(n) {
    if (n == null || isNaN(n)) return '—';
    return '₹' + Math.round(n).toLocaleString('en-IN');
  }
  function lakh(n) { return '₹' + r2(n / LAKH) + ' L'; }
  function levelIdx(l) { return LEVELS.indexOf(l); }
  function maxLevel(a, b) { if (!a) return b; if (!b) return a; return levelIdx(a) >= levelIdx(b) ? a : b; }
  function addMonths(dateStr, m) {
    var d = dateStr ? new Date(dateStr) : new Date();
    if (isNaN(d)) d = new Date();
    d.setMonth(d.getMonth() + Math.round(m));
    return d;
  }
  function chk(ok, text, ref, sev) { return { ok: !!ok, text: text, ref: ref || '', severity: ok ? 'ok' : (sev || 'block') }; }

  /* ------------------------------------------------------------------- FOIR */
  function foirBand(pct) {
    if (pct == null || isNaN(pct)) return null;
    var a = num(rv('POL-FOIR-BAND-A')), b = num(rv('POL-FOIR-BAND-B'));
    if (pct <= a) return 'A';
    if (pct <= b) return 'B';
    return 'C';
  }
  /** p: {income, variableIncome, existingEmi, existingChit, proposedInstalment, otherCommitments,
   *      spouseIncluded, spouseIncome, spouseObligations} */
  function foir(p) {
    p = p || {};
    var gross = num(p.income);
    var variable = num(p.variableIncome);
    var own = Math.max(0, gross - variable);
    var spouseInc = p.spouseIncluded ? num(p.spouseIncome) : 0;
    var spouseObl = p.spouseIncluded ? num(p.spouseObligations) : 0;
    var denominator = own + spouseInc;
    var numerator = num(p.existingEmi) + num(p.existingChit) + num(p.proposedInstalment) + spouseObl;
    var pct = denominator > 0 ? r2(numerator / denominator * 100) : null;
    var band = foirBand(pct);
    return {
      pct: pct, band: band, numerator: numerator, denominator: denominator,
      components: {
        grossIncome: gross, variableExcluded: variable, verifiedIncome: own, spouseIncome: spouseInc,
        existingEmi: num(p.existingEmi), existingChit: num(p.existingChit), proposedInstalment: num(p.proposedInstalment),
        spouseObligations: spouseObl, otherCommitmentsInfo: num(p.otherCommitments)
      },
      formula: '(' + inr(num(p.existingEmi)) + ' EMI + ' + inr(num(p.existingChit)) + ' chit obligations + ' + inr(num(p.proposedInstalment)) + ' proposed instalment' +
        (p.spouseIncluded ? ' + ' + inr(spouseObl) + ' spouse obligations' : '') + ') ÷ ' + inr(denominator) + ' verified income' +
        (p.spouseIncluded ? ' (incl. spouse ' + inr(spouseInc) + ')' : '') + ' × 100 = ' + (pct == null ? '—' : pct + '%'),
      ref: 'POL §8.1 p.13; notes iii, xiv p.14',
      psBlocked: pct != null && pct > num(rv('POL-FOIR-PS-MAX'))
    };
  }
  function subscriberFoir(app) {
    var s = app.subscriber || {};
    return foir({
      income: s.netMonthly, variableIncome: s.variableIncome, existingEmi: s.existingEmi, existingChit: s.existingChit,
      proposedInstalment: (app.chit || {}).monthlyInstalment, otherCommitments: s.otherCommitments,
      spouseIncluded: s.spouseIncluded, spouseIncome: s.spouseIncome, spouseObligations: s.spouseObligations
    });
  }
  function personFoir(g) {
    return foir({ income: g.netMonthly, variableIncome: g.variableIncome, existingEmi: g.existingEmi, existingChit: g.existingChit, proposedInstalment: 0 });
  }

  /* --------------------------------------------------------- Chit / FL helpers */
  function futureLiability(app) {
    var c = app.chit || {};
    if (c.futureLiability != null && c.futureLiability !== '') return num(c.futureLiability);
    return num(c.remainingInstalments) * num(c.monthlyInstalment);
  }
  function chitTermination(app) {
    var c = app.chit || {};
    if (c.terminationDate) return new Date(c.terminationDate);
    return addMonths(app.applicationDate || new Date().toISOString().slice(0, 10), num(c.remainingInstalments));
  }
  function flSlab(fl) {
    for (var i = 0; i < P.flSlabs.length; i++) if (P.flSlabs[i].max == null || fl <= P.flSlabs[i].max) return P.flSlabs[i];
    return P.flSlabs[P.flSlabs.length - 1];
  }

  /* --------------------------------------------------------- Security valuation */
  function goldRate() { return num(rv('POL-GOLD-RATE')); }
  var BANK_OK = ['Scheduled Bank (non co-operative)', 'MCSL'];
  function securityValue(s, app) {
    var fl = futureLiability(app);
    var out = { eligible: 0, gross: 0, checks: [], deviations: [], formula: '', ref: '' };
    var t = (s.type || '').toUpperCase();
    switch (t) {
      case 'GOLD': {
        var net = Math.max(0, num(s.grossWeight) - num(s.stoneWeight));
        var rate = s.rate ? num(s.rate) : goldRate();
        out.gross = r2(net * rate);
        var pur = num(s.purity);
        out.formula = 'Net weight ' + r2(net) + ' g (gross ' + num(s.grossWeight) + ' g − stones ' + num(s.stoneWeight) + ' g) × ' + inr(rate) + '/g';
        out.ref = 'POL §5.1 #1; §5.4(1) p.8';
        out.checks.push(chk(pur >= num(rv('POL-GOLD-PURITY')), 'Purity ' + pur + 'K — 22 carat and above only', 'POL §5.4(1)(i)'));
        if (s.bulk) out.checks.push(chk(!!s.secondValuation, 'Bulk/large ornaments: second independent valuation (certified valuer)', 'POL §5.4(1)(ii)'));
        out.checks.push(chk(!!s.signatureTallied, 'Pledge card signature tallied with Company records', 'POL §5.4(1)(iii)', 'pending'));
        out.checks.push(chk(!!s.weightsCrossChecked, 'Gross / net weight, purity and value cross-checked on Pledge Card', 'POL §5.4(1)(iv)', 'pending'));
        if (s.thirdPartyEmergency) out.deviations.push('GOLD-1');
        out.eligible = pur >= num(rv('POL-GOLD-PURITY')) ? out.gross : 0;
        break;
      }
      case 'LI': {
        out.gross = num(s.surrenderValue);
        out.eligible = s.surrenderConfirmed ? out.gross : 0;
        out.formula = 'Eligible = surrender value ' + inr(out.gross) + ' (sum assured ' + inr(num(s.sumAssured)) + ' NOT used)';
        out.ref = 'POL §5.1 #2; §5.4(2)(iii) p.9';
        out.checks.push(chk(!!s.surrenderConfirmed, 'Surrender value independently confirmed with insurer', 'POL §5.4(2)(iii)'));
        out.checks.push(chk(!!s.assignmentRegistered, 'Assignment registered with insurer and confirmed before disbursement', 'POL §5.4(2)(i)', 'pending'));
        out.checks.push(chk(!!s.independentVerification, 'Assignment verified independently (visit / call to insurer number from official source; date, time, mode, Emp ID recorded)', 'POL §5.4(2)(ii)', 'pending'));
        out.checks.push(chk(!!s.premiumStatusOk, 'Premium status & future obligations verified', 'POL §5.4(2)(vi)', 'pending'));
        if (s.maturityDate) {
          var term = chitTermination(app);
          out.checks.push(chk(new Date(s.maturityDate) >= term || !!s.maturityArrangement, 'Policy maturity on/after chit termination, or retention arrangement recorded', 'POL §5.4(2)(vii)', 'pending'));
        }
        if (s.policyType === 'Market-linked') out.deviations.push('LI-1');
        break;
      }
      case 'BG': {
        out.gross = num(s.faceValue);
        out.formula = 'Eligible = face value ' + inr(out.gross);
        out.ref = 'POL §5.1 #3; §5.4(3) p.9';
        var coop = s.bankType === 'Co-operative';
        out.checks.push(chk(s.bankType === 'Scheduled Bank (non co-operative)' || coop, 'Issued by scheduled bank other than co-operative bank', 'POL §5.1 #3', coop ? 'deviation' : 'block'));
        if (coop) out.deviations.push('BG-1');
        var term2 = chitTermination(app);
        var minValid = new Date(term2); minValid.setMonth(minValid.getMonth() + num(rv('POL-BG-VALIDITY')));
        out.checks.push(chk(s.validTill && new Date(s.validTill) >= minValid, 'Valid till ' + (s.validTill || '—') + ' — must be ≥ 3 months beyond chit termination (' + minValid.toISOString().slice(0, 10) + ')', 'POL §5.4(3)(vii)'));
        out.checks.push(chk(s.beneficiary === 'Muthoot Pappachan Chits (India) Pvt. Ltd.', 'Beneficiary stated as Muthoot Pappachan Chits (India) Pvt. Ltd.', 'POL §5.4(3)(iii)'));
        out.checks.push(chk(!!s.sfmsVerified, 'Authenticity verified via SFMS / e-BG or personal bank visit', 'POL §5.4(3)(ii)', 'pending'));
        out.checks.push(chk(!!s.unconditional, 'Unconditional, irrevocable, payable on demand; invocation terms reviewed', 'POL §5.4(3)(iv)(v)', 'pending'));
        out.eligible = out.checks[0].severity === 'block' ? 0 : out.gross;
        break;
      }
      case 'FD': {
        out.gross = num(s.principal);
        out.formula = 'Eligible = principal ' + inr(out.gross) + ' (maturity value ' + inr(num(s.maturityValue)) + ' not used)';
        out.ref = 'POL §5.1 #4; §5.4(4) p.9';
        var fcoop = s.bankType === 'Co-operative';
        var fok = BANK_OK.indexOf(s.bankType) !== -1;
        out.checks.push(chk(fok || fcoop, 'Scheduled bank other than co-operative bank, or MCSL FD', 'POL §5.4(4)(i)', fcoop ? 'deviation' : 'block'));
        if (fcoop) { out.deviations.push('FD-1'); out.checks.push(chk(!!s.digitalLien, 'Co-operative bank FD: lien marking digitally on FDR (manual lien not accepted)', 'DOA FD-1')); }
        out.checks.push(chk(!!s.lienConfirmed, 'FD authenticity & lien status independently verified with issuer', 'POL §5.4(4)(ii)', 'pending'));
        out.checks.push(chk(!!s.jointConsent || !s.jointHolders, 'Consent & execution by all joint holders', 'POL §5.4(4)(v)', 'pending'));
        out.eligible = fok || fcoop ? out.gross : 0;
        break;
      }
      case 'GCD': {
        out.gross = num(s.principal);
        out.eligible = out.gross;
        out.formula = 'Eligible = principal ' + inr(out.gross);
        out.ref = 'POL §5.1 #5 p.7 (PENDING CLARIFICATION – AMB-02)';
        out.checks.push(chk(false, 'Group Company deposit: POL accepts it, PMMD-02 says the option is abandoned — company confirmation required', 'AMB-02', 'clarify'));
        break;
      }
      case 'CHIT': {
        var cv = num(s.chitValue), paid = num(s.amountPaid), div = num(s.dividendIncluded);
        var ded = cv * num(rv('POL-CHIT-FC')) / 100;
        out.gross = paid;
        out.eligible = Math.max(0, r2(paid - div - ded));
        out.formula = 'Amount paid ' + inr(paid) + ' − dividend ' + inr(div) + ' − 5.9% of chit value ' + inr(cv) + ' (' + inr(ded) + ') = ' + inr(out.eligible);
        out.ref = 'POL §5.1 #6; §5.4(5) p.9–10';
        out.checks.push(chk(s.chitState === 'Active Non-Prized', 'Chit active, non-prized and not under MRCL-issued status', 'POL §5.4(5)(i)'));
        out.checks.push(chk(!s.existingLien, 'Free from existing pledge / lien', 'POL §5.4(5)(v)'));
        out.checks.push(chk(!!s.systemMarked, 'Pledge marked in system linking pledged chit to this chit', 'POL §5.4(5)(vi)', 'pending'));
        if (s.chitState !== 'Active Non-Prized' || s.existingLien) out.eligible = 0;
        break;
      }
      case 'NCD': {
        out.gross = num(s.faceValue) * num(s.quantity || 1);
        out.eligible = s.mpgIssuer ? out.gross : 0;
        out.formula = 'Face value ' + inr(num(s.faceValue)) + ' × ' + num(s.quantity || 1) + ' NCD(s)';
        out.ref = 'POL §5.1 #7A; §5.4(6A) p.10';
        out.checks.push(chk(!!s.mpgIssuer, 'Issued by MPG group company', 'POL §5.4(6A)(i)'));
        out.checks.push(chk(!!s.dpConfirmation, 'DP Pledge Confirmation letter obtained (holding statement alone not accepted)', 'POL §5.4(6A)(iii)(vii)', 'pending'));
        if (s.maturityDate) {
          var inv = new Date(s.maturityDate); inv.setMonth(inv.getMonth() - num(rv('POL-NCD-INVOKE')));
          out.checks.push(chk(true, 'Maturity alert: invoke & transfer pledge by ' + inv.toISOString().slice(0, 10) + ' if liability outstanding', 'POL §5.4(6A)(v)(vi)', 'ok'));
        }
        break;
      }
      case 'SHARES': {
        var scrips = s.scrips || [];
        var hair = num(rv('POL-SHARES-HAIRCUT')) / 100;
        var total = 0, n100 = 0, outside = 0, n100val = 0, maxScrip = 0, parts = [];
        scrips.forEach(function (x) {
          var v = r2(num(x.qty) * num(x.avg6m) * hair);
          x._eligible = v; total += v; if (v > maxScrip) maxScrip = v;
          if (x.index === 'NIFTY 100') { n100++; n100val += v; } else outside++;
          parts.push(num(x.qty) + ' × ' + inr(num(x.avg6m)) + ' × 50%');
        });
        out.gross = total; out.eligible = r2(total);
        out.formula = 'Σ (shares × six-month avg price × 50%) = ' + parts.join(' + ') + ' = ' + inr(total);
        out.ref = 'POL §5.1 #7B; §5.4(6B) p.10–11';
        if (outside) {
          var allowed500 = scrips.every(function (x) { return x.index === 'NIFTY 100' || (x.index === 'NIFTY 500' && num(x.listedYears) >= 5); });
          out.checks.push(chk(false, outside + ' scrip(s) outside NIFTY 100', 'POL §5.4(6B)(i)', allowed500 && total && n100val / total >= 0.5 ? 'deviation' : 'block'));
          if (allowed500 && total && n100val / total >= 0.5) out.deviations.push('DEMAT-1');
          else out.eligible = r2(n100val);
        }
        if (fl > num(rv('POL-SHARES-FLMIN'))) {
          var cap = fl * num(rv('POL-SHARES-SINGLE')) / 100;
          var over = maxScrip > cap;
          out.checks.push(chk(!over, 'FL > ₹2 L: single scrip ≤ 40% of FL (' + inr(cap) + '); largest scrip ' + inr(maxScrip), 'POL §5.4(6B)(ii)', n100 >= 2 ? 'deviation' : 'block'));
          if (over && n100 >= 2) out.deviations.push('DEMAT-2');
          out.checks.push(chk(scrips.length >= num(rv('POL-SHARES-MINSCRIP')) || total < fl, 'At least 3 scrips for full FL coverage (' + scrips.length + ' offered)', 'POL §5.1 #7B', 'warn'));
        }
        out.checks.push(chk(!!s.dpConfirmation, 'DP Pledge Confirmation letter obtained', 'POL §5.4(6B)(v)(ix)', 'pending'));
        out.checks.push(chk(!s.encumbered, 'Free from pledge / lien / lock-in / freeze', 'POL §5.4(6B)(vii)'));
        if (out.deviations.indexOf('DEMAT-1') !== -1 && out.deviations.indexOf('DEMAT-2') !== -1) out.combinedNotAllowed = 'DOA NCD/Demat Note: combined deviations under items 1 and 2 are not allowed';
        break;
      }
      case 'MORTGAGE': {
        var m = mortgageAssess(s, app);
        out.gross = num(s.fsv); out.eligible = m.eligible; out.formula = m.formula; out.ref = m.ref;
        out.checks = m.checks; out.deviations = m.deviations; out.mortgage = m;
        if (m.combinedNotAllowed) out.combinedNotAllowed = m.combinedNotAllowed;
        break;
      }
      case 'FLDED': {
        out.gross = num(s.amount); out.eligible = out.gross;
        out.formula = 'Amount retained from prize money ' + inr(out.gross);
        out.ref = 'PMMD-02 §E9 (PENDING CLARIFICATION)';
        out.checks.push(chk(!!s.writtenRequest, 'Subscriber written request & authorisation (PMMD-01 §B)', 'PMMD-02 §E9', 'pending'));
        break;
      }
      case 'SURETY':
        out.formula = 'Coverage as per Surety Ready Reckoner'; out.ref = 'POL §8.1'; break;
    }
    return out;
  }

  /* -------------------------------------------------------- Mortgage */
  function mortgageAssess(s, app) {
    var fl = futureLiability(app);
    var res = { checks: [], deviations: [], ref: 'POL §5.1 #8; §5.4(7) p.11–12; DOA Mortgage p.2' };
    var approvedCat = P.approvedMortgageCategories.indexOf(s.propertyCategory) !== -1;
    var reqPct = approvedCat ? num(rv('POL-MORT-FSV')) : num(rv('POL-MORT-FSV-OUT'));
    var fsv = num(s.fsv), enc = num(s.existingEncumbrance);
    var avail = Math.max(0, fsv - enc);
    res.requiredPct = reqPct;
    res.available = avail;
    res.eligible = r2(avail / (reqPct / 100));
    // portion of FL this mortgage is allocated to (FL less other secured value)
    var alloc = Math.max(0, fl - securedTotal(app));
    var cover = alloc > 0 ? r2(avail / alloc * 100) : null;
    res.coveragePct = cover;
    res.formula = 'Unencumbered FSV ' + inr(avail) + ' (FSV ' + inr(fsv) + ' − encumbrance ' + inr(enc) + ') ÷ ' + reqPct + '% = eligible ' + inr(res.eligible) +
      (cover != null ? '; FSV coverage of allocated FL ' + inr(alloc) + ' = ' + cover + '%' : '');
    var rural = s.propertyCategory === 'Rural residential property';
    if (!approvedCat) {
      if (rural && num(s.marketValue) <= 10 * LAKH) res.deviations.push('MORT-2');
      else res.deviations.push('POL-MORT-CAT');
    }
    res.checks.push(chk(approvedCat, 'Property category "' + (s.propertyCategory || '—') + '" ' + (approvedCat ? 'is an approved category' : 'is outside approved categories (FSV ≥ 200% under deviation)'), 'POL §5.4(7)(i)(iii)', 'deviation'));
    var surety = (app.securities || []).some(function (x) { return x.type === 'SURETY'; });
    if (cover != null && cover < reqPct && !surety) {
      if (approvedCat && cover >= 125) res.deviations.push('MORT-3');
      else if (approvedCat && cover >= 110) res.deviations.push('MORT-4');
      // under an FSV-coverage deviation (DOA MORT-3 / MORT-4) the property is accepted for the allocated FL
      if (approvedCat && cover >= 110 && s.fsvDeviationRejected !== true) { res.eligible = alloc; res.underDeviation = cover >= 125 ? 'MORT-3' : 'MORT-4'; }
      res.checks.push(chk(false, 'FSV coverage ' + cover + '% below required ' + reqPct + '% (no Personal Surety for balance)', 'POL §5.4(7)(iii); DOA MORT-3/4', approvedCat && cover >= 110 ? 'deviation' : 'block'));
    } else {
      res.checks.push(chk(true, 'FSV coverage requirement ' + reqPct + '% of allocated FL' + (surety && cover < reqPct ? ' — balance FL to Personal Surety' : ''), 'POL §5.4(7)(iii)'));
    }
    if (num(s.distanceKm) > 100) res.deviations.push('MORT-5');
    res.checks.push(chk(num(s.distanceKm) <= 100, 'Distance from MChit branch ' + num(s.distanceKm) + ' km (≤ 100 km)', 'DOA MORT-5', 'deviation'));
    if (s.modtRegistration === 'Relaxation requested') res.deviations.push('MORT-6');
    // external property-holding guarantors (POL §5.4(7)(ii))
    var band = subscriberFoir(app).band;
    var need = band === 'C' ? 2 : 1;
    var have = (app.guarantors || []).filter(function (g) { return g.external !== false && propertyEligible(g, fl).ok; }).length;
    res.requiredExternalGuarantors = need;
    res.externalGuarantors = have;
    if (have < need) {
      if (s.waiveExternalGuarantor && need === 1 && approvedCat && /building/i.test(s.propertyCategory) && fsv >= 1.6 * fl) res.deviations.push('MORT-1');
      res.checks.push(chk(false, 'External guarantors with property: ' + have + ' of ' + need + ' required (FOIR band ' + (band || '—') + ')', 'POL §5.4(7)(ii); DOA MORT-1', s.waiveExternalGuarantor ? 'deviation' : 'block'));
    } else res.checks.push(chk(true, 'External guarantors with property: ' + have + ' of ' + need + ' required (FOIR band ' + (band || '—') + ')', 'POL §5.4(7)(ii)'));
    var l = s.legal || {};
    res.checks.push(chk(l.status === 'CLEARED', 'Internal legal verification & clearance (Legal Officer) — ' + (l.status || 'PENDING'), 'POL §5.4(7)(vi)', 'pending'));
    res.checks.push(chk(!!l.externalOpinion, 'External legal opinion: clear, marketable, mortgageable title', 'POL §5.4(7)(viii)', 'pending'));
    res.checks.push(chk(!!s.inspectedByBM, 'Physical inspection by BM or above with PMMD-07 & photographs', 'POL §5.4(7)(v)', 'pending'));
    res.checks.push(chk(!!s.gpsPhotos, 'GPS-tagged photographs captured', 'DOA Mortgage prerequisites', 'pending'));
    res.checks.push(chk(!!s.originalsDeposited, 'Original title deeds received & in safe custody', 'POL §5.4(7)(xxiii)', 'pending'));
    res.checks.push(chk(!!s.mortgageCreated, (s.extension ? 'PMMP-02 extension' : 'PMMP-01 fresh MODT') + ' executed; stamp duty / registration complied', 'POL §5.4(7)(xx)(xxii)', 'pending'));
    var mortDevs = res.deviations.filter(function (c) { return /^MORT-[1-6]$/.test(c); });
    if (mortDevs.length > 1) res.combinedNotAllowed = 'More than one combined Mortgage deviation (items 1–6) is not allowed (DOA Note – see AMB-07)';
    return res;
  }

  /* ----------------------------------------------------- Personal surety */
  function isGovt(p) {
    var psu = !!rv('POL-PSU-AS-GOVT');
    return (p.employment === 'Government' || p.employment === 'Defence' || (psu && p.employment === 'Public Sector')) && num(p.netMonthly) >= num(rv('POL-GOVT-NETPAY'));
  }
  function creditBar(p) {
    var c = p.credit || {};
    return !!(c.suitFiled || (c.writtenOff && !c.writtenOffCCFeeOnly));
  }
  function propertyEligible(p, fl) {
    var pr = p.property || {};
    if (!pr.owns) return { ok: false, unencumbered: 0, gross: 0, reason: 'No property' };
    var gross = num(pr.value);
    var unenc = Math.max(0, gross - num(pr.encumbrance) - num(pr.existingSuretyFL));
    var need = fl * num(rv('POL-PROP-COVER')) / 100;
    return { ok: unenc >= need, grossOk: gross >= need, unencumbered: unenc, gross: gross, need: need,
      reason: 'Unencumbered ' + inr(unenc) + ' vs 150% FL ' + inr(need) };
  }
  function personEligibility(p, app, role) {
    var fl = futureLiability(app);
    var reasons = [], warns = [];
    var emp = p.employment;
    var net = num(p.netMonthly);
    var term = chitTermination(app);
    if (emp === 'Government' || emp === 'Defence' || emp === 'Public Sector') {
      if (net < num(rv('POL-GOVT-NETPAY'))) reasons.push('Net pay ' + inr(net) + ' < ₹25,000 (POL §8.1)');
      if (p.retirementDate) {
        var need = new Date(term); need.setFullYear(need.getFullYear() + num(rv('POL-RETIRE-GAP')));
        if (new Date(p.retirementDate) < need) reasons.push('Retirement ' + p.retirementDate + ' is less than 4 years beyond chit termination (' + term.toISOString().slice(0, 10) + ') — POL note x');
      } else reasons.push('Retirement date not captured (POL note x)');
      if (emp === 'Defence' && !(p.property || {}).owns) reasons.push('Defence personnel must own property in own name (POL note ix)');
      if (emp === 'Public Sector' && !rv('POL-PSU-AS-GOVT')) warns.push('PSU employee treated as non-Government (AMB-13)');
    } else if (emp === 'Private') {
      if (net < num(rv('POL-GOVT-NETPAY'))) reasons.push('Net pay ' + inr(net) + ' < ₹25,000 (POL §8.1 Cat 3)');
      if (num(p.serviceYears) < num(rv('POL-PVT-SERVICE'))) reasons.push('Continuous service ' + num(p.serviceYears) + ' yrs < 3 yrs (POL note xii)');
      if (!(p.property || {}).owns) warns.push('Private surety without property — normally not accepted (POL §8.1 General Condition, AMB-20)');
    } else if (emp === 'Business' || emp === 'Professional') {
      if (net < num(rv('POL-BIZ-INCOME'))) reasons.push('Verified income ' + inr(net) + ' < ₹30,000 (POL §8.1 Cat 3)');
      if (num(p.businessYears) < num(rv('POL-BIZ-VINTAGE'))) reasons.push('Business vintage ' + num(p.businessYears) + ' yrs < 5 yrs (POL note xii; PMMD-02 says 10 — AMB-04)');
      if (!(p.property || {}).owns) warns.push('Business surety without property — normally not accepted (POL §8.1 General Condition, AMB-20)');
    } else if (role === 'guarantor') {
      reasons.push('Employment "' + (emp || '—') + '" is not an eligible surety profile (Govt / Private / Business)');
    }
    if (creditBar(p)) reasons.push('Credit report shows suit-filed loan / written-off account (POL note iv)');
    if (role === 'guarantor') {
      var annual = net * 12;
      var total = num(p.existingGuaranteeFL) + fl;
      if (total > annual * num(rv('POL-SURETY-LIMIT'))) reasons.push('Total guaranteed FL ' + inr(total) + ' > 3 × annual income ' + inr(annual * 3) + ' (POL note xi)');
      if (p.relation === 'Spouse' || p.relation === 'Blood relative') {
        if (!p.independentIncome) reasons.push('Spouse / blood relative not a separate surety unless independently earning (POL §5.1 #9)');
      }
      if (p.incomeProof === 'PMMD-06') warns.push('Income assessed via PMMD-06 (no documentary proof) — PS-8 income-proof waiver required');
    }
    return { eligible: reasons.length === 0, reasons: reasons, warnings: warns, govt: isGovt(p) };
  }

  function negativeScoring(app) {
    var s = app.subscriber || {}, c = s.credit || {};
    var out = { reject: false, additional: 0, items: [], waivers: [], guarantorFlags: [] };
    var w = app.waivers || {};
    var fullySecured = securedCoverageOnly(app);
    if (c.suitFiled || (c.writtenOff && !c.writtenOffCCFeeOnly)) {
      out.reject = true;
      out.items.push({ code: 'NEG-SUIT', text: 'Subscriber has ' + (c.suitFiled ? 'suit-filed case' : 'loan written-off') + ' → Rejection', ref: 'POL §5.2 p.8' });
    } else if (c.writtenOff && c.writtenOffCCFeeOnly) {
      out.items.push({ code: 'NEG-SUIT', text: 'Write-off solely from credit-card annual fee — ignored', ref: 'POL §5.2 note 3', ok: true });
    }
    if (c.prl) {
      if (fullySecured) out.items.push({ code: 'NEG-PRL', text: 'PRL legal notice — FL fully covered by secured security → condition met', ref: 'POL §5.2 (AMB-03)', ok: true });
      else if (w.prl) { out.waivers.push('GEN-2'); out.items.push({ code: 'NEG-PRL', text: 'PRL legal notice — waiver requested (DOA GEN-2, L3 & above)', ref: 'DOA GEN-2' }); }
      else { out.additional += 2; out.items.push({ code: 'NEG-PRL', text: 'PRL legal notice → Only Secured Surety or Two Additional Sureties (+2)', ref: 'POL §5.2 p.8; DOA wording "Liquid" – AMB-03' }); }
    }
    var cc3orChq = c.cc3 || num(c.chequeBounces) > 2;
    if (cc3orChq && w.cc3Cheque) {
      out.waivers.push('GEN-1');
      out.items.push({ code: c.cc3 ? 'NEG-CC3' : 'NEG-CHQ', text: (c.cc3 ? 'CC3' : 'Cheque bounces ' + c.chequeBounces) + ' — surety relaxation requested (DOA GEN-1, L2 & above)', ref: 'DOA GEN-1' });
    } else {
      if (c.cc3) { out.additional += 1; out.items.push({ code: 'NEG-CC3', text: 'CC3 → One Additional Surety (+1)', ref: 'POL §5.2 p.8' }); }
      if (num(c.chequeBounces) > 2) { out.additional += 1; out.items.push({ code: 'NEG-CHQ', text: 'Cheque bounces ' + c.chequeBounces + ' (> 2) → One Additional Surety (+1)', ref: 'POL §5.2 p.8' }); }
    }
    (app.guarantors || []).forEach(function (g) {
      var gc = g.credit || {};
      if (gc.suitFiled || (gc.writtenOff && !gc.writtenOffCCFeeOnly)) out.guarantorFlags.push({ name: g.name, flag: 'Suit-filed / written-off', exception: !!g.suitException });
      if (gc.prl || gc.cc3 || num(gc.chequeBounces) > 2) out.guarantorFlags.push({ name: g.name, flag: [gc.prl ? 'PRL' : '', gc.cc3 ? 'CC3' : '', num(gc.chequeBounces) > 2 ? 'Cheque bounces' : ''].filter(Boolean).join(', '), info: true });
    });
    if (!out.items.length) out.items.push({ code: 'NEG-NONE', text: 'No adverse findings on subscriber', ref: 'POL §5.2', ok: true });
    return out;
  }

  function hasType(app, t) { return (app.securities || []).some(function (s) { return s.type === t && s.status !== 'REJECTED'; }); }
  function securedTotal(app) {
    return (app.securities || []).reduce(function (sum, s) {
      if (s.status === 'REJECTED' || s.type === 'MORTGAGE' || s.type === 'SURETY') return sum;
      return sum + securityValue(s, app).eligible;
    }, 0);
  }
  function securedCoverageOnly(app) {
    return !hasType(app, 'SURETY') && !hasType(app, 'MORTGAGE') && securedTotal(app) >= futureLiability(app) && futureLiability(app) > 0;
  }

  function suretyAssess(app) {
    var fl = futureLiability(app);
    var sb = app.subscriber || {};
    var sf = subscriberFoir(app);
    var res = { fl: fl, foir: sf, steps: [], deviations: [], blocks: [], warnings: [] };
    var neg = negativeScoring(app);
    res.negative = neg;
    // per person eligibility
    var sbE = personEligibility(sb, app, 'subscriber');
    res.subscriber = { name: sb.name || app.customer.name, eligibility: sbE, govt: sbE.govt, property: propertyEligible(sb, fl) };
    var gs = (app.guarantors || []).map(function (g) {
      var e = personEligibility(g, app, 'guarantor');
      var gf = personFoir(g);
      var pe = propertyEligible(g, fl);
      var suitExc = !!(g.suitException && creditBar(g));
      var eligible = e.eligible || (suitExc && e.reasons.length === 1);
      var counts = eligible && !g.propertyOnly && g.relation !== 'Spouse';
      return { ref: g, name: g.name, eligibility: e, eligible: eligible, suitException: suitExc, foir: gf, band: gf.band, property: pe, govt: e.govt && eligible,
        countsForGuarantor: counts, excludedReason: !eligible ? e.reasons.join('; ') : (g.propertyOnly ? 'Property-only guarantor not counted (POL note xiii)' : (g.relation === 'Spouse' ? 'Spouse not counted (POL note xiv)' : '')) };
    });
    res.guarantors = gs;
    // category (POL §8.1)
    var persons = [{ govt: sbE.govt }].concat(gs.filter(function (g) { return g.eligible; }).map(function (g) { return { govt: g.govt }; }));
    var govtCount = persons.filter(function (x) { return x.govt; }).length;
    var category = (govtCount === persons.length && persons.length > 1) ? 1 : (govtCount / persons.length > 0.5 ? 2 : 3);
    res.category = category;
    res.categoryText = P.suretyMatrix[category].label + ' — ' + govtCount + ' of ' + persons.length + ' persons are eligible Government employees';
    var slab = flSlab(fl);
    res.slab = slab;
    var band = sf.band || 'C';
    var c = P.suretyMatrix[category][band][slab.idx];
    res.cell = c;
    res.ruleCell = 'POL §8.1 p.13 → Category ' + category + ' × FOIR Band ' + band + ' × FL ' + slab.label;
    // FOIR > 250% (note i)
    if (sf.psBlocked) res.blocks.push('Subscriber FOIR ' + sf.pct + '% exceeds 250% — Personal Surety option not permitted; consider only other eligible securities (POL note i)');
    if (neg.reject) res.blocks.push('Negative scoring: subscriber suit-filed / written-off → Rejection (POL §5.2)');
    if (!sbE.eligible && sb.employment) res.warnings = res.warnings.concat(sbE.reasons.map(function (r) { return 'Subscriber: ' + r; }));
    // required counts
    var reqG = c.g + neg.additional;
    var countedG = gs.filter(function (g) { return g.countsForGuarantor; }).length;
    var abCount = gs.filter(function (g) { return g.countsForGuarantor && (g.band === 'A' || g.band === 'B'); }).length;
    // property count includes SB + all guarantors (incl. property-only)
    var propPersons = [res.subscriber.property].concat(gs.filter(function (g) { return g.eligible || g.ref.propertyOnly; }).map(function (g) { return g.property; }));
    var propCount = propPersons.filter(function (p) { return p.ok; }).length;
    var encOnlyFail = propPersons.filter(function (p) { return !p.ok && p.grossOk; }).length;
    var govtGuarantors = gs.filter(function (g) { return g.countsForGuarantor && g.govt; }).length;
    var relax = category === 3 && c.p != null ? Math.min(govtGuarantors, c.relax) : 0;
    var reqP = c.p == null ? 0 : Math.max(0, c.p - relax);
    var reqAB = c.ab == null ? 0 : c.ab;
    res.required = { guarantors: reqG, guarantorsMatrix: c.g, additionalNegative: neg.additional, properties: reqP, propertiesMatrix: c.p, relaxation: relax, abGuarantors: reqAB };
    res.actual = { guarantors: countedG, properties: propCount, abGuarantors: abCount, totalOffered: gs.length };
    res.missing = { guarantors: Math.max(0, reqG - countedG), properties: Math.max(0, reqP - propCount), ab: Math.max(0, reqAB - abCount) };
    res.steps.push({ label: 'Subscriber FOIR', value: sf.pct == null ? '—' : sf.pct + '% → Band ' + sf.band, rule: 'POL §8.1 formula' });
    res.steps.push({ label: 'Surety category', value: 'Category ' + category, rule: res.categoryText });
    res.steps.push({ label: 'FL slab', value: slab.label + ' (FL ' + inr(fl) + ')', rule: 'POL §8.1 p.13' });
    res.steps.push({ label: 'Minimum guarantors', value: c.g + (neg.additional ? ' + ' + neg.additional + ' additional (negative scoring) = ' + reqG : ''), rule: res.ruleCell + (neg.additional ? '; POL §5.2 note 1' : '') });
    res.steps.push({ label: 'Minimum properties', value: c.p == null ? 'NM (Not Mandatory)' : c.p + (relax ? ' − ' + relax + ' Govt surety relaxation = ' + reqP : ''), rule: res.ruleCell + (relax ? '; POL note viii' : '') });
    res.steps.push({ label: 'Guarantors in FOIR band A/B', value: c.ab == null ? 'NM' : 'Min. ' + c.ab, rule: res.ruleCell + '; POL note vii' });
    res.steps.push({ label: 'Eligible guarantors counted', value: countedG + ' of ' + gs.length + ' offered', rule: 'POL notes iv, x–xiv' });
    res.steps.push({ label: 'Eligible properties (≥150% FL, unencumbered)', value: String(propCount), rule: 'POL note v' });
    // deviations from shortfalls
    var propDev = false;
    if (res.missing.properties > 0) {
      if (res.missing.properties === 1 && propCount >= 1) { res.deviations.push('PS-7'); propDev = true; }
      else if (res.missing.properties === 1 && encOnlyFail >= 1) { res.deviations.push('PS-6'); propDev = true; }
      else res.blocks.push('Property shortfall ' + res.missing.properties + ' — beyond permitted deviation (DOA PS-6/PS-7 allow one, with minimum one property)');
    }
    if (res.missing.guarantors > 0) {
      var ok = countedG >= 2 && !propDev;
      if (res.missing.guarantors === 1 && ok) res.deviations.push('PS-1');
      else if (res.missing.guarantors === 2 && ok) res.deviations.push('PS-2');
      else res.blocks.push('Guarantor shortfall ' + res.missing.guarantors + ' — not within DOA PS-1/PS-2 (minimum two sureties, no property deviation)');
    }
    if (res.missing.ab > 0) {
      if (res.missing.ab === 1 && abCount >= 1 && !propDev) res.deviations.push('PS-3');
      else if (res.missing.ab === 1 && reqAB === 1) res.blocks.push('No guarantor in FOIR band A/B; minimum one A/B guarantor required (DOA PS-3 prerequisite)');
      else if (res.missing.ab >= 2 && abCount >= 1) res.deviations.push(propDev ? 'PS-5' : 'PS-4');
      else res.blocks.push('A/B guarantor shortfall ' + res.missing.ab + ' with no A/B guarantor — not permitted');
    }
    if (gs.some(function (g) { return g.ref.incomeProof === 'PMMD-06' && g.countsForGuarantor; }) || sb.incomeProof === 'PMMD-06') {
      if (propDev) res.blocks.push('Income-proof waiver (PS-8) not allowed together with a property-count deviation');
      else res.deviations.push('PS-8');
    }
    var suitEx = gs.filter(function (g) { return g.suitException; }).length;
    if (suitEx === 1) res.deviations.push('GEN-3');
    if (suitEx > 1) {
      if (suitEx <= Math.floor(reqG / 2)) res.deviations.push('GEN-4');
      else res.blocks.push('Suit-filed / write-off exceptions exceed 50% of prescribed guarantors (DOA GEN-4)');
    }
    neg.waivers.forEach(function (w) { res.deviations.push(w); });
    var psCombined = res.deviations.filter(function (d) { return /^PS-[1-6]$/.test(d); });
    if (psCombined.length > 1) res.blocks.push('More than one combined Personal Surety deviation among items 1–6 (' + psCombined.join(', ') + ') is not allowed (DOA Note – AMB-07)');
    gs.forEach(function (g) { g.eligibility.warnings.forEach(function (w) { res.warnings.push(g.name + ': ' + w); }); });
    res.result = res.blocks.length ? 'NOT_ELIGIBLE' : (res.deviations.length ? 'ELIGIBLE_WITH_DEVIATION' : 'ELIGIBLE');
    return res;
  }

  /* ----------------------------------------------------- Coverage */
  function coverage(app) {
    var fl = futureLiability(app);
    var rows = [], secured = 0;
    (app.securities || []).forEach(function (s) {
      if (s.type === 'MORTGAGE' || s.type === 'SURETY' || s.status === 'REJECTED') return;
      var v = securityValue(s, app);
      secured += v.eligible;
      rows.push({ sec: s, val: v });
    });
    var mortEligible = 0;
    (app.securities || []).forEach(function (s) {
      if (s.type !== 'MORTGAGE' || s.status === 'REJECTED') return;
      var v = securityValue(s, app);
      mortEligible += v.eligible;
      rows.push({ sec: s, val: v });
    });
    var tangible = secured + mortEligible;
    var gap = Math.max(0, fl - tangible);
    var surplus = Math.max(0, tangible - fl);
    var surety = hasType(app, 'SURETY');
    var res = { fl: fl, secured: r2(secured), mortgage: r2(mortEligible), tangible: r2(tangible), gap: r2(gap), surplus: r2(surplus), rows: rows,
      pct: fl ? r2(tangible / fl * 100) : 0, suretyCovers: 0, cleanLiability: null, shortfall: 0 };
    if (gap > 0 && surety) {
      res.surety = suretyAssess(app);
      if (res.surety.result !== 'NOT_ELIGIBLE') res.suretyCovers = gap; else res.shortfall = gap;
    } else if (gap > 0) {
      var goldOnly = rows.length && rows.every(function (r) { return r.sec.type === 'GOLD'; });
      if (goldOnly) {
        var tiers = P.deviationMatrix.filter(function (d) { return d.cleanPct; });
        for (var i = 0; i < tiers.length; i++) {
          var cap = Math.min(tiers[i].cleanPct * fl, tiers[i].cleanCap);
          if (gap <= cap) { res.cleanLiability = { code: tiers[i].code, cap: cap }; break; }
        }
      }
      if (!res.cleanLiability) res.shortfall = gap;
    }
    var cat = surety && gap > 0 ? 'Unsecured' : (mortEligible > 0 ? 'Semi-Secured' : 'Secured');
    res.category = cat;
    res.status = res.shortfall > 0 ? 'SHORTFALL' : (res.cleanLiability ? 'CLEAN_LIABILITY_DEVIATION' : 'COVERED');
    return res;
  }

  /* ----------------------------------------------------- Deviations */
  function devDef(code) {
    var d = P.deviationMatrix.find(function (x) { return x.code === code; });
    if (d) return d;
    return P.undefinedAuthorityDeviations.find(function (x) { return x.code === code; });
  }
  function detectDeviations(app) {
    var out = [], seen = {};
    var fl = futureLiability(app);
    function push(code, actual, standard, source) {
      if (seen[code]) return; seen[code] = true;
      var def = devDef(code) || { item: code, authority: 'NOT_DEFINED', category: '—' };
      out.push({ code: code, category: def.category, item: def.item, prerequisites: def.prerequisites || '', authority: def.authority, ref: def.ref || '',
        standard: standard || '', actual: actual || '', source: source || '', clarification: def.clarification || null, defStatus: def.status || 'DRAFT_PENDING_CONFIRMATION' });
    }
    var blocks = [];
    (app.securities || []).forEach(function (s) {
      if (s.status === 'REJECTED' || s.type === 'SURETY') return;
      var v = securityValue(s, app);
      v.deviations.forEach(function (c) {
        var std = { 'GOLD-1': 'Gold pledged / released by owner', 'LI-1': 'Endowment / traditional policy', 'BG-1': 'Scheduled bank other than co-operative', 'FD-1': 'Scheduled bank other than co-operative, or MCSL',
          'DEMAT-1': 'NIFTY 100 shares only', 'DEMAT-2': 'Single scrip ≤ 40% of FL', 'MORT-1': 'External property-holding guarantor(s)', 'MORT-2': 'Approved property categories', 'MORT-3': 'FSV ≥ 150% of FL', 'MORT-4': 'FSV ≥ 150% of FL',
          'MORT-5': 'Property ≤ 100 km from branch', 'MORT-6': 'Registered MODT', 'POL-MORT-CAT': 'Approved categories at 150% FSV' }[c];
        var act = (s.type === 'MORTGAGE' && v.mortgage) ? 'FSV coverage ' + v.mortgage.coveragePct + '%; category ' + s.propertyCategory + '; ' + num(s.distanceKm) + ' km' : (s.label || s.type);
        push(c, act, std, s.type);
      });
      if (v.combinedNotAllowed) blocks.push(v.combinedNotAllowed);
    });
    var cov = coverage(app);
    if (cov.surety) {
      cov.surety.deviations.forEach(function (c) {
        var map = { 'PS-1': 'guarantors', 'PS-2': 'guarantors', 'PS-3': 'ab', 'PS-4': 'ab', 'PS-5': 'ab', 'PS-6': 'properties', 'PS-7': 'properties' };
        var k = map[c];
        var actual = k ? (k === 'guarantors' ? cov.surety.actual.guarantors + ' eligible guarantors vs ' + cov.surety.required.guarantors + ' required' :
          k === 'ab' ? cov.surety.actual.abGuarantors + ' A/B guarantors vs ' + cov.surety.required.abGuarantors + ' required' :
            cov.surety.actual.properties + ' eligible properties vs ' + cov.surety.required.properties + ' required') : '';
        push(c, actual, cov.surety.ruleCell, 'SURETY');
      });
      cov.surety.blocks.forEach(function (b) { blocks.push(b); });
    } else {
      var neg = negativeScoring(app);
      neg.waivers.forEach(function (w) { push(w, 'Waiver requested', 'POL §5.2', 'NEGATIVE'); });
      if (neg.additional > 0 && !hasType(app, 'SURETY')) blocks.push('Negative scoring requires ' + neg.additional + ' additional surety(ies) but no Personal Surety offered (POL §5.2)');
      if (neg.reject) blocks.push('Subscriber suit-filed / loan written-off → Rejection (POL §5.2)');
    }
    if (cov.cleanLiability) push(cov.cleanLiability.code, 'Uncovered ' + inr(cov.gap) + ' on Gold security (FL ' + inr(fl) + ')', 'Full FL coverage', 'GOLD');
    if (cov.shortfall > 0) blocks.push('Security shortfall ' + inr(cov.shortfall) + ' against FL ' + inr(fl) + ' — add security or Personal Surety');
    if (hasType(app, 'GCD')) blocks.push('Deposit with Group Company selected — option PENDING CLARIFICATION (AMB-02); cannot proceed straight-through');
    var v = app.voucher || {};
    if (v.voucherDate && v.remittanceDate && v.voucherDate !== v.remittanceDate) push('POL-VOUCHER', 'Voucher ' + v.voucherDate + ' / remittance ' + v.remittanceDate, 'Same date', 'DISBURSEMENT');
    (app.manualDeviations || []).forEach(function (m) { push(m.code, m.actual, m.standard, 'MANUAL'); });
    return { list: out, blocks: blocks };
  }
  /** merge auto-detected deviations into the persisted app.deviations, preserving approval state */
  function syncDeviations(app) {
    var det = detectDeviations(app);
    var existing = app.deviations || [];
    var merged = det.list.map(function (d) {
      var e = existing.find(function (x) { return x.code === d.code; });
      if (e) { for (var k in d) if (['standard', 'actual', 'authority', 'item', 'prerequisites', 'category', 'ref', 'clarification', 'defStatus', 'source'].indexOf(k) !== -1) e[k] = d[k]; e.active = true; return e; }
      d.id = app.id + '-' + d.code; d.status = 'PENDING'; d.justification = ''; d.mitigation = ''; d.evidence = []; d.history = []; d.raisedAt = new Date().toISOString(); d.active = true; d.auto = true;
      return d;
    });
    existing.forEach(function (e) {
      if (!merged.find(function (m) { return m.code === e.code; }) && e.status === 'APPROVED') { e.active = false; e.note = 'No longer triggered by current data'; merged.push(e); }
    });
    app.deviations = merged;
    app.deviationBlocks = det.blocks;
    return app;
  }

  /* ----------------------------------------------------- DOA routing */
  function standardLevel(fl, category) {
    var secured = category === 'Secured';
    for (var i = 0; i < P.doaLevels.length; i++) {
      var l = P.doaLevels[i];
      var cfg = rv('DOA-STD-' + l.level); // Policy Configuration value (versioned) – falls back to matrix
      var max = cfg && typeof cfg === 'object' ? (secured ? cfg.secured : cfg.other) : (secured ? l.securedMax : l.otherMax);
      if (max === undefined) continue; // L7 has no secured limit (AMB-10)
      if (max == null || fl <= max) return l.level;
    }
    return secured ? 'L6' : 'L7';
  }
  function levelInfo(level) { return P.doaLevels.find(function (l) { return l.level === level; }); }
  function routing(app) {
    var fl = futureLiability(app);
    var cov = coverage(app);
    var std = standardLevel(fl, cov.category);
    var devs = (app.deviations || []).filter(function (d) { return d.active !== false; });
    var devMax = null, notPermitted = [], undefinedAuth = [];
    devs.forEach(function (d) {
      if (d.authority === 'NOT_PERMITTED') notPermitted.push(d.code);
      else if (d.authority === 'NOT_DEFINED') undefinedAuth.push(d.code);
      else devMax = maxLevel(devMax, d.authority);
    });
    var approver = maxLevel(std, devMax);
    var chain = [
      { step: 'MAKER', role: 'BI', label: 'Maker – Processing Officer (prepare & submit)' },
      { step: 'CHECKER', role: 'FC', label: 'Checker – Credit / Security Verification' },
      { step: 'RECOMMEND_BM', role: 'L1_BM', label: 'Recommender – Branch Manager (L1)' }
    ];
    if (devs.length && levelIdx(approver) >= 2) chain.push({ step: 'RECOMMEND_RM', role: levelIdx(approver) >= 3 ? 'L3_RCM' : 'L2_RM', label: 'Recommender – ' + (levelIdx(approver) >= 3 ? 'Regional Credit Manager (L3)' : 'Regional Manager (L2)') + ' (deviation case, DOA Annexure §E)' });
    if (approver === 'L1') chain[2] = { step: 'APPROVE', role: 'L1_BM', label: 'Approver – Branch Manager (L1)', level: 'L1' };
    else chain.push({ step: 'APPROVE', role: levelInfo(approver).role, label: 'Approver – ' + levelInfo(approver).designation + ' (' + approver + ')', level: approver });
    chain.push({ step: 'DISBURSE', role: 'DISB', label: 'Disbursement – Payment Voucher & remittance' });
    return {
      fl: fl, category: cov.category, standardLevel: std, deviationLevel: devMax, approverLevel: approver,
      approverRole: levelInfo(approver).role, approverLabel: levelInfo(approver).designation,
      chain: chain, notPermitted: notPermitted, undefinedAuthority: undefinedAuth,
      draft: true, draftNote: 'Routing per PROPOSED Credit DOA Matrix (15/12/2026) — DRAFT, pending formal approval. Not presented as approved company policy.',
      basis: 'FL ' + inr(fl) + ' · ' + cov.category + ' column → ' + std + (devMax ? '; highest deviation authority ' + devMax : '') + ' → approver ' + approver
    };
  }
  function roleLevel(role) { var l = P.doaLevels.find(function (x) { return x.role === role; }); return l ? l.level : null; }
  function canApproveDeviation(role, dev) {
    var lvl = roleLevel(role);
    if (!lvl || dev.authority === 'NOT_PERMITTED' || dev.authority === 'NOT_DEFINED') return false;
    return levelIdx(lvl) >= levelIdx(dev.authority);
  }

  /* ----------------------------------------------------- KYC (GN-2) */
  function partyList(app) {
    var parties = [{ key: 'SB', name: app.customer.name, role: 'Subscriber', type: app.customer.customerType }];
    (app.guarantors || []).forEach(function (g, i) { parties.push({ key: 'G' + (i + 1), name: g.name, role: g.propertyOnly ? 'Property owner / Guarantor' : 'Guarantor', type: g.customerType || (g.employment === 'Business' ? 'Business Owner' : g.employment === 'Professional' ? 'Self-Employed Professional' : g.employment === 'Agriculture' ? 'Agricultural Income' : 'Salaried') }); });
    (app.securities || []).forEach(function (s) {
      if (s.holding === 'Third party' && s.owner) parties.push({ key: 'TP-' + s.id, name: s.owner, role: 'Third-party security holder', type: 'Individual', kycOnly: true });
    });
    return parties;
  }
  function kycSectionsFor(party, app) {
    var secs = (P.customerTypeSections[party.type] || ['A1', 'A2']).slice();
    if (party.kycOnly) secs = secs.filter(function (s) { return s[0] === 'A'; });
    var usesPSorMODT = hasType(app, 'SURETY') || hasType(app, 'MORTGAGE');
    // POL p.5–6: income documents are "NA" for liquid-security-only cases; "Refer GN-2" for Mortgage / PS
    if (!usesPSorMODT) secs = secs.filter(function (s) { return s[0] === 'A' || s === 'B7'; });
    return secs;
  }
  function docStatus(app, party, code) {
    var d = (app.kycDocs || []).find(function (x) { return x.party === party && x.code === code; });
    return d ? d.status : 'PENDING';
  }
  /** lenient=true (Maker submission): UPLOADED counts; otherwise only VERIFIED (Checker, scrutiny) */
  function kycAssess(app, lenient) {
    function okSt(st) { return st === 'VERIFIED' || (lenient && st === 'UPLOADED'); }
    var parties = partyList(app);
    var usesPSorMODT = hasType(app, 'SURETY') || hasType(app, 'MORTGAGE');
    var spouse = (app.subscriber || {}).spouseIncluded;
    var out = parties.map(function (p) {
      var secs = kycSectionsFor(p, app).map(function (sk) {
        var sec = P.gn2[sk];
        var docs = sec.docs.map(function (dd) { return { code: dd.code, name: dd.name, rule: dd.rule, status: docStatus(app, p.key, dd.code) }; });
        var verified = function (c) { return docs.some(function (x) { return x.code === c && okSt(x.status); }); };
        var ok, missing = [];
        if (sec.rule === 'ANY_ONE') { ok = docs.some(function (x) { return okSt(x.status); }); if (!ok) missing.push('any one document'); }
        else {
          docs.forEach(function (x) {
            var r = x.rule || '';
            var mand = r === 'MANDATORY' || (r === 'MANDATORY_IF_PS_OR_MODT' && usesPSorMODT) || (r === 'MANDATORY_IF_SPOUSE' && spouse && p.key === 'SB');
            if (r.indexOf('MANDATORY_OR:') === 0) { var alt = r.split(':')[1]; if (!verified(x.code) && !verified(alt)) missing.push(x.name + ' (or alternative)'); return; }
            if (mand && !okSt(x.status)) missing.push(x.name);
          });
          ok = missing.length === 0;
        }
        return { key: sk, title: sec.title, ruleText: sec.ruleText, docs: docs, complete: ok, missing: missing };
      });
      return { party: p, sections: secs, complete: secs.every(function (s) { return s.complete; }) };
    });
    var rejected = (app.kycDocs || []).filter(function (d) { return d.status === 'REJECTED'; }).length;
    return { parties: out, complete: out.every(function (p) { return p.complete; }), rejected: rejected };
  }

  /* ----------------------------------------------------- Forms */
  function requiredForms(app) {
    var types = (app.securities || []).filter(function (s) { return s.status !== 'REJECTED'; }).map(function (s) { return s.type; });
    var set = {}, reasons = {};
    function add(code, why) { if (!set[code]) { set[code] = true; reasons[code] = []; } reasons[code].push(why); }
    types.forEach(function (t) {
      var sf = P.securityForms[t]; if (!sf) return;
      sf.general.forEach(function (c) { add(c, 'General – ' + t); });
      sf.specific.forEach(function (c) { add(c, 'Specific – ' + t); });
    });
    add('GN-2', 'KYC – all parties (POL §3.1)');
    var onlySurety = types.length && types.every(function (t) { return t === 'SURETY'; });
    if (onlySurety) { delete set['PMMD-03']; add('PMPG-01', 'Exclusively personal sureties (replaces PMMD-03)'); }
    else if (set['PMPG-01']) { delete set['PMPG-01']; }
    var needs06 = (app.subscriber || {}).incomeProof === 'PMMD-06' || (app.guarantors || []).some(function (g) { return g.incomeProof === 'PMMD-06'; }) || (app.subscriber || {}).additionalIncomeDisclosed;
    if (!needs06) delete set['PMMD-06'];
    var mort = (app.securities || []).find(function (s) { return s.type === 'MORTGAGE' && s.status !== 'REJECTED'; });
    if (mort) { if (mort.extension) delete set['PMMP-01']; else delete set['PMMP-02']; }
    return Object.keys(set).map(function (c) {
      var f = P.forms.find(function (x) { return x.code === c; });
      var st = (app.forms || {})[c] || {};
      return { code: c, title: f ? f.title : (c === 'PMGP-01' ? 'Gold Security Application (Pledge Card)' : c), reasons: reasons[c],
        supplied: !!f, sourceDefect: f && f.sourceDefect, generated: !!st.generated, executed: !!st.executed };
    }).sort(function (a, b) { return a.code < b.code ? -1 : 1; });
  }

  /* ----------------------------------------------------- Voucher (PMMD-08) */
  function voucher(app) {
    var v = app.voucher || {};
    var c = app.chit || {};
    var chitAmt = v.chitAmount != null ? num(v.chitAmount) : num(c.chitValue);
    var fc = v.foremanCommission != null ? num(v.foremanCommission) : r2(chitAmt * 0.05);
    var disc = v.auctionDiscount != null ? num(v.auctionDiscount) : Math.max(0, num(c.bidDiscount) - fc);
    var prizeDue = r2(chitAmt - fc - disc);
    var gstFc = v.gstOnFc != null ? num(v.gstOnFc) : r2(fc * 0.18);
    var other = (v.otherChits || []).reduce(function (s, x) { return s + num(x.amount); }, 0);
    var charges = num(v.stampDuty) + num(v.verificationCharges) + num(v.documentationCharges) + num(v.miscCharges) + num(v.encumbranceCharges) + num(v.oope);
    var gstCharges = num(v.gstOnCharges);
    var thisChit = num(v.thisChitInstalment);
    var flDed = (app.securities || []).filter(function (s) { return s.type === 'FLDED' && s.status !== 'REJECTED'; }).reduce(function (s, x) { return s + num(x.amount); }, 0);
    var totalDed = gstFc + charges + gstCharges + thisChit + other + flDed;
    var net = r2(prizeDue - totalDed);
    var fd = num(v.fdMandate);
    var final = r2(net - fd);
    var issues = [];
    if (flDed && thisChit && flDed === thisChit) issues.push('FL deduction and "instalment towards this chit" look duplicated (PMMD-02 E10 note: must not be deducted twice)');
    var dateMatch = !v.voucherDate || !v.remittanceDate ? null : v.voucherDate === v.remittanceDate;
    return { chitAmount: chitAmt, fc: fc, auctionDiscount: disc, prizeDue: prizeDue, gstFc: gstFc, charges: charges, gstCharges: gstCharges, thisChit: thisChit, otherChits: other,
      flDeduction: flDed, totalDeductions: r2(totalDed), net: net, fdMandate: fd, final: final, issues: issues, dateMatch: dateMatch,
      fcNote: 'Default FC 5% and GST 18% derived from POL §5.4(5): "5.9% of chit value (FC + GST)" — editable per actual auction records.' };
  }

  /* ----------------------------------------------------- Final scrutiny (PMMD-02) */
  function scrutiny(app) {
    var items = [];
    function it(sec, text, ok, ref, na) { items.push({ section: sec, text: text, ok: na ? null : !!ok, na: !!na, ref: ref }); }
    var kyc = kycAssess(app);
    var sf = subscriberFoir(app);
    var cov = coverage(app);
    var neg = negativeScoring(app);
    var rt = routing(app);
    var forms = requiredForms(app);
    var vo = voucher(app);
    var devs = (app.deviations || []).filter(function (d) { return d.active !== false; });
    var usesIncome = hasType(app, 'SURETY') || hasType(app, 'MORTGAGE');
    it('A', 'Prize money & subscriber details captured (chit, auction, FL)', app.chit && app.chit.groupNo && app.chit.auctionDate && cov.fl > 0, 'PMMD-02 §A');
    it('D', 'KYC revalidated for all parties per GN-2', kyc.complete, 'POL §3.1; PMMD-02 §D');
    it('D', 'Income verified (subscriber' + (usesIncome ? ' & guarantors' : '') + ')', !!(app.subscriber || {}).incomeVerified, 'POL §4.1', !usesIncome && !(app.subscriber || {}).netMonthly);
    it('B', 'FOIR assessed — ' + (sf.pct == null ? 'not computed' : sf.pct + '% Band ' + sf.band), sf.pct != null, 'POL §8.1');
    it('B', 'Security coverage — ' + cov.status + ' (' + cov.pct + '% tangible of FL ' + inr(cov.fl) + ')', cov.status !== 'SHORTFALL', 'POL §1.2, §5.1; PMMD-02 §B');
    if (cov.surety) it('E1', 'Surety Matrix requirement — ' + cov.surety.result, cov.surety.result !== 'NOT_ELIGIBLE', 'POL §8.1; PMMD-02 §E1');
    it('E1', 'Negative scoring — ' + (neg.reject ? 'REJECTION' : 'no rejection trigger'), !neg.reject, 'POL §5.2');
    var mort = (app.securities || []).filter(function (s) { return s.type === 'MORTGAGE' && s.status !== 'REJECTED'; });
    it('E3', 'Property legal verification & clearance completed', mort.every(function (m) { return (m.legal || {}).status === 'CLEARED'; }), 'POL §5.4(7)(vi)', !mort.length);
    var secs = (app.securities || []).filter(function (s) { return s.status !== 'REJECTED' && s.type !== 'SURETY'; });
    it('E', 'All securities verified & security created / perfected', secs.every(function (s) { return s.status === 'VERIFIED' && s.created; }), 'PMMD-02 §E2–E9; POL §4.2', !secs.length);
    var pendChecks = [];
    secs.forEach(function (s) { securityValue(s, app).checks.forEach(function (c) { if (!c.ok && (c.severity === 'block' || c.severity === 'pending')) pendChecks.push(s.type + ': ' + c.text); }); });
    it('E', 'Security-wise validation checkpoints satisfied' + (pendChecks.length ? ' (' + pendChecks.length + ' open)' : ''), pendChecks.length === 0, 'POL §5.4', !secs.length);
    var pendForms = forms.filter(function (f) { return f.supplied && !f.sourceDefect && !f.executed && f.code !== 'PMMD-08' && f.code !== 'PMMD-09' && f.code !== 'PMMD-02'; });
    it('C', 'Mandatory agreements & forms executed' + (pendForms.length ? ' — pending: ' + pendForms.map(function (f) { return f.code; }).join(', ') : ''), pendForms.length === 0, 'POL §4.3; PMMD-02 §C');
    var defect = forms.filter(function (f) { return f.sourceDefect || !f.supplied; });
    it('C', 'Forms whose official template is missing / defective — ' + (defect.length ? defect.map(function (f) { return f.code; }).join(', ') + ' (manual confirmation)' : 'none'), defect.every(function (f) { return ((app.forms || {})[f.code] || {}).manualConfirmed; }), 'AMB-01, AMB-15', !defect.length);
    var openDev = devs.filter(function (d) { return d.status !== 'APPROVED'; });
    it('F', 'All deviations approved by competent authority' + (openDev.length ? ' — open: ' + openDev.map(function (d) { return d.code; }).join(', ') : ''), openDev.length === 0, 'POL §5.3; DOA §2', !devs.length);
    it('F', 'No non-permitted / unresolved policy blocks' + ((app.deviationBlocks || []).length ? ' — ' + app.deviationBlocks.length + ' block(s)' : ''), !(app.deviationBlocks || []).length && !rt.notPermitted.length, 'DOA §2 notes');
    it('G', 'DOA approval complete (' + rt.approverLevel + ' ' + rt.approverLabel + ')', (app.approval || {}).status === 'APPROVED', 'DOA §1');
    var custodyNeeded = secs.filter(function (s) { return ['GOLD', 'LI', 'BG', 'FD', 'CHIT', 'MORTGAGE'].indexOf(s.type) !== -1; });
    var cust = (app.custody || []);
    it('F', 'Original security documents received into dual custody', custodyNeeded.every(function (s) { return cust.some(function (c) { return c.securityId === s.id && c.dual && c.status !== 'RELEASED'; }); }), 'POL §6; §5.4(3)(viii), §5.4(7)(xxiii)', !custodyNeeded.length);
    it('E10', 'Payment voucher computed; net payable ' + inr(vo.final) + (vo.issues.length ? ' — ' + vo.issues[0] : ''), vo.final > 0 && !vo.issues.length, 'PMMD-08; PMMD-02 §E10');
    var b = (app.voucher || {}).bank || {};
    it('E10', 'Beneficiary name, account no. and IFSC verified against payment instructions', !!(b.verified && b.account && b.ifsc), 'PMMD-02 §E10 #18');
    return { items: items, pass: items.filter(function (i) { return i.ok === false; }).length === 0, open: items.filter(function (i) { return i.ok === false; }) };
  }

  /* ----------------------------------------------------- Pending-stage classification (dashboards) */
  function pendingFlags(app) {
    var kyc = kycAssess(app), sf = subscriberFoir(app), cov = coverage(app);
    var secs = (app.securities || []).filter(function (s) { return s.status !== 'REJECTED' && s.type !== 'SURETY'; });
    var devs = (app.deviations || []).filter(function (d) { return d.active !== false && d.status !== 'APPROVED' && d.status !== 'REJECTED'; });
    var mort = secs.filter(function (s) { return s.type === 'MORTGAGE'; });
    return {
      kyc: !kyc.complete, income: !(app.subscriber || {}).incomeVerified && (hasType(app, 'SURETY') || hasType(app, 'MORTGAGE')), foir: sf.pct == null,
      security: secs.some(function (s) { return s.status !== 'VERIFIED'; }),
      guarantor: (app.guarantors || []).some(function (g) { return !g.verified; }),
      legal: mort.some(function (m) { return (m.legal || {}).status !== 'CLEARED'; }),
      deviation: devs.length > 0,
      approval: (app.approval || {}).status === 'IN_APPROVAL',
      shortfall: cov.status === 'SHORTFALL'
    };
  }

  global.PolicyEngine = {
    rv: rv, ruleStatus: ruleStatus, num: num, r2: r2, inr: inr, lakh: lakh, LEVELS: LEVELS, levelIdx: levelIdx, maxLevel: maxLevel,
    foir: foir, foirBand: foirBand, subscriberFoir: subscriberFoir, personFoir: personFoir,
    futureLiability: futureLiability, chitTermination: chitTermination, flSlab: flSlab,
    securityValue: securityValue, mortgageAssess: mortgageAssess, coverage: coverage, hasType: hasType,
    personEligibility: personEligibility, propertyEligible: propertyEligible, isGovt: isGovt,
    suretyAssess: suretyAssess, negativeScoring: negativeScoring,
    detectDeviations: detectDeviations, syncDeviations: syncDeviations, devDef: devDef,
    standardLevel: standardLevel, routing: routing, roleLevel: roleLevel, canApproveDeviation: canApproveDeviation, levelInfo: levelInfo,
    partyList: partyList, kycAssess: kycAssess, requiredForms: requiredForms, voucher: voucher, scrutiny: scrutiny, pendingFlags: pendingFlags
  };
})(window);
