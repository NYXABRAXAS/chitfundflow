/* PM_POLICY — central, versioned Policy Configuration for the Prize Money Disbursement
   process, extracted from the official documents supplied by MPCIPL:

     POL  = Credit and Prize Money Disbursement Policy (w.e.f. 01/01/2027)
     DOA  = Credit / Prize Money Disbursement Delegation & Deviation of Authority Matrix (15/12/2026)
            -> the document itself states "All thresholds and exception powers below are proposals,
               not effective company policy until formally approved". Every DOA rule therefore ships
               with status DRAFT_PENDING_CONFIRMATION and is labelled as such everywhere it is used.
     EXP  = Expense Approval & Delegation of Authority (DOA) Matrix (15/12/2026) -> also "subject to
            formal approval", so DRAFT_PENDING_CONFIRMATION.
     ZIP  = PDF- PrizeMoney Revamped w.e.f 01 Jan 2027 (20 supporting forms)

   Rule status values:
     ACTIVE                       - official policy rule, in force from its effective date
     DRAFT_PENDING_CONFIRMATION   - proposed (DOA / Expense DOA); used for demo routing only, always labelled
     PENDING_CLARIFICATION        - two documents conflict or the wording is explicitly unconfirmed

   Nothing in here is invented: every value carries its source document and page. Where a document
   is silent the engine says "not defined in policy" instead of guessing. DEMO prototype only. */
(function (global) {
  var EFF_POL = '2027-01-01', EFF_DOA = '2026-12-15';
  var LAKH = 100000;

  /* ------------------------------------------------------------------ FOIR (POL 5.4(8) / 8.1) */
  var foirBands = [
    { band: 'A', min: null, max: 60, label: 'A: ≤ 60%' },
    { band: 'B', min: 60, max: 90, label: 'B: > 60% to ≤ 90%' },
    { band: 'C', min: 90, max: null, label: 'C: > 90%' }
  ];

  /* ------------------------------------------------- Surety Matrix (POL §8.1, page 13) exact copy
     Columns: FOIR band A/B/C x FL slab S1 (≤5L), S2 (>5–10L), S3 (>10–25L), S4 (>25L).
     g = minimum guarantors, p = minimum properties (null = NM, Not Mandatory),
     ab = minimum guarantors in FOIR band A or B (null = NM),
     relax = max property relaxation for eligible Govt-employee sureties (Category 3 only). */
  function cell(g, p, ab, relax) { return { g: g, p: p, ab: ab, relax: relax == null ? 0 : relax }; }
  var suretyMatrix = {
    1: { label: 'Category 1 – SB & all guarantors are Government employees with minimum monthly Net Pay ₹25,000',
      A: [cell(2, null, null), cell(3, null, null), cell(3, 2, null), cell(4, 2, null)],
      B: [cell(2, null, null), cell(3, 1, null), cell(3, 2, 2), cell(4, 3, 2)],
      C: [cell(3, null, null), cell(3, 1, 1), cell(4, 2, 2), cell(4, 3, 2)] },
    2: { label: 'Category 2 – More than 50% of SB + guarantors are Government employees with minimum monthly Net Pay ₹25,000',
      A: [cell(2, null, null), cell(3, 1, null), cell(3, 2, null), cell(4, 3, 2)],
      B: [cell(2, null, null), cell(3, 2, null), cell(4, 2, 2), cell(4, 3, 2)],
      C: [cell(3, null, null), cell(3, 2, 1), cell(4, 2, 2), cell(4, 3, 2)] },
    3: { label: 'Category 3 – Other guarantors: Private employees (Net Pay ≥ ₹25,000) or business persons (verified income ≥ ₹30,000)',
      A: [cell(2, 2, null, 1), cell(3, 2, null, 1), cell(4, 3, 1, 1), cell(4, 3, 2, 1)],
      B: [cell(2, 2, null, 1), cell(3, 3, 1, 1), cell(4, 3, 2, 1), cell(4, 4, 3, 2)],
      C: [cell(3, 2, 1, 1), cell(3, 3, 2, 1), cell(4, 3, 2, 1), cell(5, 4, 3, 2)] }
  };
  var flSlabs = [
    { idx: 0, label: '≤ ₹5 L', max: 5 * LAKH },
    { idx: 1, label: '> ₹5–10 L', max: 10 * LAKH },
    { idx: 2, label: '> ₹10–25 L', max: 25 * LAKH },
    { idx: 3, label: '> ₹25 L', max: null }
  ];

  /* ----------------------------------------- Security types (POL §5.1 table p.7 + §5.4 p.8–12) */
  var securityTypes = [
    { code: 'GOLD', name: 'Gold', category: 'Secured', accepted: '100% of assessed valuation', ref: 'POL §5.1 #1, §5.4(1) p.7–8',
      basis: 'Net gold weight (gross − stones/attachments) × Company-approved per-gram pledge rate; 22 carat and above only',
      forms: ['PMGP-01'], status: 'ACTIVE' },
    { code: 'LI', name: 'Life Insurance Policy', category: 'Secured', accepted: '100% of surrender value', ref: 'POL §5.1 #2, §5.4(2) p.7–9',
      basis: 'Latest surrender value independently confirmed with insurer — never sum assured / maturity value. Market-linked policies need deviation (DOA LI-1).',
      forms: ['PMLI-01'], status: 'ACTIVE' },
    { code: 'BG', name: 'Bank Guarantee', category: 'Secured', accepted: '100% of face value', ref: 'POL §5.1 #3, §5.4(3) p.7, p.9',
      basis: 'Face value; scheduled banks other than co-operative banks; validity ≥ 3 months beyond chit termination; beneficiary MPCIPL; SFMS / bank-visit verification',
      forms: [], status: 'ACTIVE' },
    { code: 'FD', name: 'Fixed Deposit', category: 'Secured', accepted: '100% of principal amount', ref: 'POL §5.1 #4, §5.4(4) p.7, p.9',
      basis: 'Principal; scheduled banks other than co-operative banks, or MCSL FD; lien independently verified',
      forms: ['PMFD-01', 'PMFD-02', 'PMFD-03'], status: 'ACTIVE' },
    { code: 'GCD', name: 'Deposit with Group Company (MCSL/MFL)', category: 'Secured', accepted: '100% of principal amount', ref: 'POL §5.1 #5 p.7 vs ZIP PMMD-02 §E9',
      basis: 'Principal; MPG Group companies only. POL itself says "verify before policy adoption"; PMMD-02 says this option is abandoned.',
      forms: [], status: 'PENDING_CLARIFICATION' },
    { code: 'CHIT', name: 'Chit Passbook Pledge (Non-Prized)', category: 'Secured', accepted: '100% of eligible value', ref: 'POL §5.1 #6, §5.4(5) p.7, p.9–10',
      basis: 'Eligible value = Amount paid by subscriber (excluding dividend) − 5.9% of chit value (FC + GST). Chit must be active, non-prized, not MRCL-issued, free of lien.',
      forms: [], status: 'ACTIVE' },
    { code: 'NCD', name: 'Demat Pledge – NCD', category: 'Secured', accepted: '100% of face value', ref: 'POL §5.1 #7A, §5.4(6A) p.7, p.10',
      basis: 'Face value of NCD; MPG group company NCDs only; DP pledge confirmation letter mandatory before processing',
      forms: [], status: 'ACTIVE' },
    { code: 'SHARES', name: 'Demat Pledge – Shares', category: 'Secured', accepted: '50% of six-month average value', ref: 'POL §5.1 #7B, §5.4(6B) p.7, p.10–11',
      basis: 'Shares × six-month average market price × 50%; NIFTY 100 only; FL > ₹2 L → single scrip ≤ 40% of FL and at least 3 scrips for full FL coverage',
      forms: ['PMSP-01'], status: 'ACTIVE' },
    { code: 'MORTGAGE', name: 'Property Mortgage (MODT)', category: 'Semi-Secured', accepted: '150% Forced Sale Value (FSV)', ref: 'POL §5.1 #8, §5.4(7) p.7, p.11–12',
      basis: 'FSV ≥ 150% of FL (200% if property outside approved categories under deviation). FOIR band A/B + 1 external property-holding guarantor; band C + 2. Balance FL may go to Personal Surety.',
      forms: ['PMMP-01', 'PMMP-02', 'PMMP-03'], status: 'ACTIVE' },
    { code: 'SURETY', name: 'Personal Surety', category: 'Unsecured', accepted: 'As per Surety Ready Reckoner', ref: 'POL §5.1 #9, §8.1 p.7, p.13–14',
      basis: 'Surety Matrix by category × FOIR band × FL slab; spouse / blood relative not a separate surety unless independently earning',
      forms: ['PMPG-01', 'PMPG-02'], status: 'ACTIVE' },
    { code: 'FLDED', name: 'Future Liability Deduction', category: 'Secured', accepted: 'Amount retained from prize money', ref: 'ZIP PMMD-02 §B #8, §E9; PMMD-01 §B',
      basis: 'Amount retained/deducted from prize money towards future instalments on subscriber written request (PMMD-01). Not listed in POL §5.1 — treated as listed in PMMD-02.',
      forms: [], status: 'PENDING_CLARIFICATION' }
  ];

  /* --------------------------------------------------------------- Negative scoring (POL §5.2 p.8) */
  var negativeScoring = [
    { code: 'NEG-SUIT', param: 'Suit-Filed Case / Loan Written-off', decision: 'Rejection', addSureties: null, reject: true,
      note: 'Applies where the applicant is subscriber/borrower; guarantor-only involvement does not attract automatic rejection. Write-offs solely from credit-card annual fees are ignored.', ref: 'POL §5.2 p.8' },
    { code: 'NEG-PRL', param: 'PRL Legal Notice', decision: 'Only Secured Surety or Two Additional Sureties', addSureties: 2, ref: 'POL §5.2 p.8' },
    { code: 'NEG-CC3', param: 'CC3', decision: 'One Additional Surety', addSureties: 1, ref: 'POL §5.2 p.8' },
    { code: 'NEG-CHQ', param: 'Cheque Bounces (More than 2 instances)', decision: 'One Additional Surety', addSureties: 1, threshold: 2, ref: 'POL §5.2 p.8' }
  ];

  /* ------------------------------------------------- Standard DOA approval matrix (DOA §1, p.2) */
  var doaLevels = [
    { level: 'L1', role: 'L1_BM', designation: 'Branch Manager (BM)', securedMax: 10 * LAKH, otherMax: 5 * LAKH },
    { level: 'L2', role: 'L2_RM', designation: 'Regional Manager (RM)', securedMax: 25 * LAKH, otherMax: 10 * LAKH },
    { level: 'L3', role: 'L3_RCM', designation: 'Regional Credit Manager (RCM)', securedMax: 50 * LAKH, otherMax: 20 * LAKH },
    { level: 'L4', role: 'L4_ZM', designation: 'Zonal Manager (ZM)', securedMax: 75 * LAKH, otherMax: 30 * LAKH },
    { level: 'L5', role: 'L5_CBO', designation: 'Chief Business Officer (CBO)', securedMax: 100 * LAKH, otherMax: 50 * LAKH },
    { level: 'L6', role: 'L6_HC', designation: 'Head – Credit', securedMax: null, otherMax: 100 * LAKH },
    { level: 'L7', role: 'L7_CEO', designation: 'CEO', securedMax: undefined, otherMax: null }
  ];

  /* --------------------------------------------------- Deviation approval matrix (DOA §2, p.2–3) */
  function dv(code, cat, sl, item, prereq, level, extra) {
    var o = { code: code, category: cat, sl: sl, item: item, prerequisites: prereq, authority: level, ref: 'DOA §2 p.' + (cat === 'Personal Surety' || cat === 'General' ? 3 : 2), status: 'DRAFT_PENDING_CONFIRMATION' };
    for (var k in (extra || {})) o[k] = extra[k];
    return o;
  }
  var deviationMatrix = [
    dv('GOLD-1', 'Gold', 1, 'Pledge and release of gold by a third party due to medical emergencies or other extremely unavoidable circumstances', 'Execution of indemnity; mandatory personal visit by BM or above; photographic evidence to be captured', 'L5'),
    dv('LI-1', 'Life Insurance', 1, 'Acceptance of market-linked policies', '—', 'L5'),
    dv('BG-1', 'Bank Guarantee', 1, 'Bank guarantee from a reputed scheduled co-operative bank', 'Advice must be communicated through SFMS', 'L5'),
    dv('FD-1', 'Fixed Deposit', 1, 'FD from a reputed scheduled co-operative bank', 'Lien marking must be digitally on FDR. Manual lien marking will not be accepted', 'L5'),
    dv('DEMAT-1', 'NCD / Demat Pledge', 1, 'Selection of shares outside NIFTY 100', 'Must be in NIFTY 500; listed for minimum 5 years; minimum 50% value from NIFTY 100', 'L5'),
    dv('DEMAT-2', 'NCD / Demat Pledge', 2, 'FL above ₹2 lakh: single-scrip contribution up to 40% of FL', 'Minimum two NIFTY 100 scrips mandatory', 'L3'),
    dv('DEMAT-N', 'NCD / Demat Pledge', 'Note', 'Combined deviations under items 1 and 2 are not allowed', '—', 'NOT_PERMITTED'),
    dv('MORT-1', 'Mortgage', 1, 'Waive external property-holding guarantor', 'Property must be commercial or residential building with minimum 160% Forced Sale Value (FSV)', 'L5'),
    dv('MORT-2', 'Mortgage', 2, 'Rural residential property up to 10 lakhs only', 'Personal visit by BM or above with GPS-tagged photograph mandatory', 'L3'),
    dv('MORT-3', 'Mortgage', 3, 'FSV coverage down to 125%', 'Personal visit by BM or above with GPS-tagged photograph mandatory', 'L5'),
    dv('MORT-4', 'Mortgage', 4, 'FSV coverage down to 110%', 'Personal visit by BM or above with GPS-tagged photograph mandatory', 'L6'),
    dv('MORT-5', 'Mortgage', 5, 'Property located more than 100 km from MChit branch', 'Personal visit by BM or above with GPS-tagged photograph mandatory', 'L2'),
    dv('MORT-6', 'Mortgage', 6, 'Relaxation of MODT registration', 'Original documents must be held by company; all legal formalities equivalent to registration to be fulfilled', 'L6'),
    dv('MORT-N', 'Mortgage', 'Note', 'More than one combined deviation among items 1–6 is not allowed', '—', 'NOT_PERMITTED', { status: 'PENDING_CLARIFICATION', clarification: 'AMB-07' }),
    dv('PS-1', 'Personal Surety', 1, 'Reduce one prescribed surety', 'Minimum two sureties; no property deviation allowed', 'L4'),
    dv('PS-2', 'Personal Surety', 2, 'Reduce two prescribed sureties', 'Minimum two sureties; no property deviation allowed', 'L5'),
    dv('PS-3', 'Personal Surety', 3, 'One fewer A/B guarantor than required', 'Minimum one A/B guarantor where prescribed; no property deviation', 'L2'),
    dv('PS-4', 'Personal Surety', 4, 'Two or more fewer A/B guarantors', 'Minimum one A/B guarantor where prescribed; no property deviation', 'L3', { status: 'PENDING_CLARIFICATION', clarification: 'AMB-06' }),
    dv('PS-5', 'Personal Surety', 5, 'Two or more fewer A/B guarantors', 'Minimum one A/B guarantor where prescribed', 'L5', { status: 'PENDING_CLARIFICATION', clarification: 'AMB-06' }),
    dv('PS-6', 'Personal Surety', 6, 'Unencumbered-value eligibility: one exception', 'Minimum one property', 'L5'),
    dv('PS-7', 'Personal Surety', 7, 'Reduce required property count by one', 'Minimum one property', 'L5'),
    dv('PS-8', 'Personal Surety', 8, 'Income-proof waiver', 'Personal visit by BM or above; Income Assessment & Declaration Statement (PMMD-06) signed by BM or above; no property-count deviation', 'L3'),
    dv('GEN-1', 'General', 1, 'CC3 or cheque-bounce surety relaxation', 'Waiver of the condition "Cheque Bounces (More than 2 instances) - Requires One Additional Surety"', 'L2'),
    dv('GEN-2', 'General', 2, 'PRL legal-notice relaxation', 'Waiver of the condition "PRL Legal Notice - Only Liquid Security or Two Additional Sureties"', 'L3'),
    dv('GEN-3', 'General', 3, 'Suit-filed case / loan written-off — one case', 'Exception permitted in one Guarantor only', 'L3'),
    dv('GEN-4', 'General', 4, 'Suit-filed case / loan written-off — additional exception', 'Not more than 50% of guarantors prescribed', 'L5'),
    dv('GEN-5', 'General', 5, 'Clean Liability – up to 10% of FL or ₹50,000, whichever is lower', 'Applicable only to Gold Security', 'L3', { cleanPct: 0.10, cleanCap: 50000 }),
    dv('GEN-6', 'General', 6, 'Clean Liability – up to 20% of FL or ₹1 lakh, whichever is lower', 'Applicable only to Gold Security', 'L5', { cleanPct: 0.20, cleanCap: 100000 }),
    dv('GEN-7', 'General', 7, 'Clean Liability – up to 20% of FL or ₹2 lakh, whichever is lower', 'Applicable only to Gold Security', 'L6', { cleanPct: 0.20, cleanCap: 200000 }),
    dv('GEN-8', 'General', 8, 'Change of Security After Prize Money Disbursement', 'Change from liquid security to personal sureties & mortgages shall not be accepted', 'L2')
  ];
  // Policy-mandated items that need deviation approval but have NO authority in the DOA matrix
  var undefinedAuthorityDeviations = [
    { code: 'POL-MORT-CAT', category: 'Mortgage', item: 'Property outside approved categories (POL §5.4(7)(iii)) — FSV must be ≥ 200% of FL', authority: 'NOT_DEFINED', ref: 'POL §5.4(7)(iii) p.11', clarification: 'AMB-08' },
    { code: 'POL-VOUCHER', category: 'Disbursement', item: 'Voucher date differs from actual remittance date (POL §4.4)', authority: 'NOT_DEFINED', ref: 'POL §4.4 p.7', clarification: 'AMB-09' },
    { code: 'POL-GOLD-PUR', category: 'Gold', item: 'Gold below 22 carat', authority: 'NOT_PERMITTED', ref: 'POL §5.4(1)(i) p.8' }
  ];

  /* --------------------------------------- Forms (ZIP) and Security-wise list (POL p.5–6) */
  var forms = [
    { code: 'GN-2', title: 'KYC & Income Documentation', file: 'GN-2 KYC & Income Documentation (GN-2).pdf', kind: 'checklist' },
    { code: 'PMFD-01', title: 'Fixed Deposit Authorisation & Pledge Request', file: 'PMFD-01 Fixed Deposit Authorisation & Pledge Request.pdf', kind: 'security' },
    { code: 'PMFD-02', title: 'FD Lien, Pledge & Payment Authorisation (two copies)', file: 'PMFD-02 FD Lien, Pledge & Payment Authorisation.pdf', kind: 'security' },
    { code: 'PMFD-03', title: 'FD Irrevocable Authorisation for Encashment', file: 'PMFD-03 FD rrevocable Authorisation for Enacashment.pdf', kind: 'security' },
    { code: 'PMLI-01', title: 'LI Assignment Form and Notice of Assignment', file: 'PMLI-01 LI Assignment Form and Notice of Assignment.pdf', kind: 'security' },
    { code: 'PMMD-01', title: 'Prize Money Release Request & Security Offer Letter', file: 'PMMD-01 Prize Money Release Request & Security Offer Letter.pdf', kind: 'general' },
    { code: 'PMMD-02', title: 'Scrutiny Note & Final Check List', file: 'PMMD-02 Scrutiny Note & Final Check List.pdf', kind: 'general' },
    { code: 'PMMD-03', title: 'Agreement cum Guarantee – Combined', file: 'PMMD-03 Agreement cum Guarantee - Combined.pdf', kind: 'general' },
    { code: 'PMMD-04', title: 'Subscriber Request, Chit Acknowledgement, Declaration & Undertaking', file: 'PMMD-04 Subscriber Request, Chit Acknowledgement, Declaration & Undertaking.pdf', kind: 'general' },
    { code: 'PMMD-05', title: 'Demand Promissory Note', file: 'PMMD-05 Demand Promissory Note.pdf', kind: 'general' },
    { code: 'PMMD-06', title: 'Income Assessment & Declaration Statement', file: 'PMMD-06 Income Assessment  Declaration Statement.pdf', kind: 'conditional' },
    { code: 'PMMD-07', title: 'Prize Money Field Investigation Report', file: 'PMMD-07 Prizemoney Field Investigation Report.pdf', kind: 'conditional' },
    { code: 'PMMD-08', title: 'Payment Voucher', file: 'PMMD-08 Payment Voucher.pdf', kind: 'general' },
    { code: 'PMMD-09', title: 'NOC (No Claim Certificate) from Prized Paid Subscriber', file: 'PMMD-09 NOC from Prized Paid Subcriber.pdf', kind: 'general' },
    { code: 'PMMP-01', title: 'Memorandum Recording Deposit of Title Deeds', file: 'PMMP-01 Memorandum Recording Deposit of Title Deeds.pdf', kind: 'security' },
    { code: 'PMMP-02', title: 'Extension of Memorandum Recording Deposit of Title Deeds', file: 'PMMP-02 Extension of Memorandum Recording Deposit of Title Deeds.pdf', kind: 'security' },
    { code: 'PMMP-03', title: 'Property Legal Verification & Clearance Report', file: 'PMMP-03 Property Legal Verification & Clearance Report.pdf', kind: 'security',
      sourceDefect: 'The supplied file "PMMP-03 Property Legal Verification & Clearance Report.pdf" actually contains the PMMP-02 template (Memorandum Recording Extension of Security). The real PMMP-03 template has not been supplied. No PMMP-03 document is generated from it — see AMB-01.' },
    { code: 'PMPG-01', title: 'Guarantee Bond Agreement', file: 'PMPG-01 Guarantee Bond Agreement.pdf', kind: 'security' },
    { code: 'PMPG-02', title: 'Surety Form – Personal Surety Application & Declaration', file: 'PMPG-02 Surety Form - Personal Surety Application & Declaration.pdf', kind: 'security' },
    { code: 'PMSP-01', title: 'Continuing Irrevocable Power of Attorney (Notarised)', file: 'PMSP-01 Continuing Irrevocable Power of Attorney.pdf', kind: 'security' }
  ];
  var generalForms7 = ['PMMD-01', 'PMMD-02', 'PMMD-03', 'PMMD-04', 'PMMD-05', 'PMMD-08', 'PMMD-09'];
  var generalForms9 = ['PMMD-01', 'PMMD-02', 'PMMD-03', 'PMMD-04', 'PMMD-05', 'PMMD-06', 'PMMD-07', 'PMMD-08', 'PMMD-09'];
  var securityForms = { // POL "Security Wise List of Forms" p.5–6
    GOLD: { general: generalForms7, specific: ['PMGP-01'], income: false },
    LI: { general: generalForms7, specific: ['PMLI-01'], income: false },
    BG: { general: generalForms7, specific: [], income: false },
    FD: { general: generalForms7, specific: ['PMFD-01', 'PMFD-02', 'PMFD-03'], income: false },
    CHIT: { general: generalForms7, specific: [], income: false },
    NCD: { general: generalForms7, specific: [], income: false },
    SHARES: { general: generalForms7, specific: ['PMSP-01'], income: false },
    MORTGAGE: { general: generalForms9, specific: ['PMMP-01', 'PMMP-02', 'PMMP-03'], income: true },
    SURETY: { general: generalForms9, specific: ['PMPG-01', 'PMPG-02'], income: true },
    GCD: { general: generalForms7, specific: [], income: false },
    FLDED: { general: generalForms7, specific: [], income: false }
  };

  /* --------------------------------------------- GN-2 Annexure A/B (POL p.15–18, ZIP GN-2) */
  function d(code, name, rule) { return { code: code, name: name, rule: rule || '' }; }
  var gn2 = {
    A1: { title: 'A1 – Individual: Identity / Age Proof', applies: 'Individual', rule: 'ANY_ONE', ruleText: 'Any one valid identity proof is mandatory.',
      docs: [d('A1-1', 'Aadhaar Card / Proof of Possession of Aadhaar'), d('A1-2', 'Passport'), d('A1-3', 'Voter ID Card'), d('A1-4', 'Driving Licence'), d('A1-5', 'NREGA Job Card duly signed by a State Government officer'), d('A1-6', 'Letter issued by National Population Register containing name and address'), d('A1-7', 'Birth Certificate / SSLC Certificate', 'Additional age proof, if required'), d('A1-8', 'PAN Card / Form 60, as applicable', 'Separately obtained as applicable')] },
    A2: { title: 'A2 – Individual: Present Address Proof', applies: 'Individual', rule: 'ANY_ONE', ruleText: 'Any one acceptable present address proof is mandatory.',
      docs: [d('A2-1', 'Aadhaar Card'), d('A2-2', 'Passport'), d('A2-3', 'Voter ID Card'), d('A2-4', 'Driving Licence'), d('A2-5', 'NREGA Job Card'), d('A2-6', 'Letter issued by National Population Register containing name and address'), d('A2-7', 'Electricity / Water / Piped Gas / Telephone / Postpaid Mobile Bill, not older than two months', 'Supplementary address proof'), d('A2-8', 'Property / Municipal Tax Receipt'), d('A2-9', 'Pension / Family Pension Payment Order containing address'), d('A2-10', 'Letter of allotment of accommodation issued by eligible employers'), d('A2-11', 'Registered Rent / Lease Agreement')] },
    A3: { title: 'A3 – Non-Individual: Identity / Constitution Proof', applies: 'NonIndividual', rule: 'CONSTITUTION',
      ruleText: 'PAN mandatory; constitution documents as applicable; KYC of proprietor / partners / signatories / beneficial owners mandatory.',
      docs: [d('A3-1', 'PAN Card of entity / proprietor, as applicable', 'MANDATORY'), d('A3-2', 'GST Registration Certificate'), d('A3-3', 'Udyam Registration Certificate'), d('A3-4', 'Shops and Establishments Registration Certificate / Trade Licence'), d('A3-5', 'Certificate of Incorporation / Registration', 'Company/LLP'), d('A3-6', 'Memorandum and Articles of Association', 'Company'), d('A3-7', 'Partnership Deed / Partnership Registration Certificate', 'Partnership'), d('A3-8', 'LLP Agreement', 'LLP'), d('A3-9', 'Trust Deed / Society Registration Certificate / Bye-laws', 'Trust/Society'), d('A3-10', 'Professional Registration Certificate issued by recognised statutory body'), d('A3-11', 'Board Resolution / Authorisation Letter / Power of Attorney', 'Company/LLP/Trust/Society/Partnership'), d('A3-12', 'KYC of Proprietor / Partners / Authorised Signatories / Beneficial Owners / Trustees', 'MANDATORY')] },
    A4: { title: 'A4 – Non-Individual: Business Address Proof', applies: 'NonIndividual', rule: 'ANY_ONE', ruleText: 'At least one acceptable address proof, subject to constitution-specific requirements.',
      docs: [d('A4-1', 'GST Registration Certificate containing business address'), d('A4-2', 'Udyam Registration Certificate containing business address'), d('A4-3', 'Shops and Establishments Registration Certificate / Trade Licence'), d('A4-4', 'Certificate of Incorporation / MCA Records establishing registered office address'), d('A4-5', 'Electricity / Water / Telephone / Piped Gas Bill of business premises'), d('A4-6', 'Registered Rent / Lease Agreement of business premises'), d('A4-7', 'Property Ownership Document / Property Tax Receipt'), d('A4-8', 'Business Bank Account Statement containing business address'), d('A4-9', 'Government-issued Licence / Registration Certificate containing business address')] },
    B1: { title: 'B1 – Salaried Employees', applies: 'Salaried', rule: 'MANDATORY_LIST', ruleText: 'Salary slips (or employer salary certificate as alternative) and salary bank statement mandatory.',
      docs: [d('B1-1', "Latest 3 Months' Salary Slips", 'MANDATORY_OR:B1-3'), d('B1-2', "Latest 3 Months' Salary Account Bank Statement", 'MANDATORY'), d('B1-3', 'Salary Certificate issued by Employer', 'Alternative to salary slips'), d('B1-4', 'Form 16 – Latest Financial Year', 'Wherever applicable'), d('B1-5', 'Income Tax Returns (ITR)', 'Wherever required'), d('B1-6', 'Employment Certificate / Service Certificate', 'Continuity of service'), d('B1-7', 'Employee Identity Card', 'Supporting'), d('B1-8', 'Appointment Letter / Confirmation Letter', 'Wherever required'), d('B1-9', 'EPF Statement / Service History', 'Supporting')] },
    B2: { title: 'B2 – Self-Employed / Business Owners / Professionals', applies: 'SelfEmployed', rule: 'MANDATORY_LIST', ruleText: 'ITR (3 yrs), Balance Sheet & P&L (3 yrs) and 6 months business bank statement are mandatory.',
      docs: [d('B2-1', 'Income Tax Returns with Computation of Income – Latest 3 Years', 'MANDATORY'), d('B2-2', 'Balance Sheet and Profit & Loss Account – Latest 3 Years', 'MANDATORY'), d('B2-3', "Latest 6 Months' Business Bank Account Statement", 'MANDATORY'), d('B2-4', 'GST Returns – Latest 12 Months', 'GST registered'), d('B2-5', 'GST Registration Certificate'), d('B2-6', 'Udyam Registration Certificate'), d('B2-7', 'Shops and Establishments Registration Certificate / Trade License'), d('B2-8', 'Professional Registration Certificate', 'Professionals'), d('B2-9', 'Partnership Deed indicating Profit-Sharing Ratio', 'Partner'), d('B2-10', 'Business Income Certificate issued by Chartered Accountant'), d('B2-11', 'Business Invoices / Sales and Purchase Records'), d('B2-12', 'Historical Registration / License / Tax Records')] },
    B3: { title: 'B3 – Rental Income', applies: 'Rental', rule: 'MANDATORY_LIST', ruleText: 'Rent agreement, 6 months bank statement and ownership document mandatory.',
      docs: [d('B3-1', 'Valid Rent / Lease Agreement', 'MANDATORY'), d('B3-2', "Latest 6 Months' Bank Statement reflecting Rental Credits", 'MANDATORY'), d('B3-3', 'Property Ownership Document', 'MANDATORY'), d('B3-4', 'Income Tax Returns reflecting Rental Income'), d('B3-5', 'Rental Receipts'), d('B3-6', 'Latest Property Tax Receipt')] },
    B4: { title: 'B4 – Agricultural Income', applies: 'Agriculture', rule: 'MANDATORY_LIST', ruleText: 'Land ownership / lease and 12 months bank statement mandatory.',
      docs: [d('B4-1', 'Agricultural Land Ownership Document / Valid Lease Agreement', 'MANDATORY'), d('B4-2', 'Latest Land Tax Receipt'), d('B4-3', 'Agricultural Income Certificate issued by Competent Authority'), d('B4-4', "Latest 12 Months' Bank Statement", 'MANDATORY'), d('B4-5', 'Agricultural Produce Sale Receipts / Procurement Records'), d('B4-6', 'Income Tax Returns reflecting Agricultural Income'), d('B4-7', 'Crop / Cultivation Certificate issued by Competent Authority')] },
    B5: { title: 'B5 – Other Sources of Income', applies: 'Other', rule: 'MANDATORY_LIST', ruleText: 'Bank statement mandatory wherever such income is considered.',
      docs: [d('B5-1', 'Fixed Deposit Interest Certificate'), d('B5-2', 'Dividend Statements / Investment Income Statements'), d('B5-3', 'Commission / Incentive Statements'), d('B5-4', 'Consultancy / Professional Fee Statements'), d('B5-5', 'Income Certificate issued by Competent Government Authority'), d('B5-6', 'Bank Statement reflecting Regular Income Credits', 'MANDATORY'), d('B5-7', 'Income Tax Returns reflecting Other Income')] },
    B6: { title: 'B6 – Non-Individual: Financial / Income Documents', applies: 'NonIndividual', rule: 'MANDATORY_LIST', ruleText: 'ITR, audited B/S and P&L (3 yrs), 6 months bank statement and existing chit commitments mandatory.',
      docs: [d('B6-1', 'Income Tax Returns – Latest 3 Years', 'MANDATORY'), d('B6-2', 'Audited Balance Sheet – Latest 3 Years', 'MANDATORY'), d('B6-3', 'Profit & Loss Account – Latest 3 Years', 'MANDATORY'), d('B6-4', 'Cash Flow Statement'), d('B6-5', "Latest 6 Months' Business Bank Account Statement", 'MANDATORY'), d('B6-6', 'GST Returns – Latest 12 Months'), d('B6-7', 'Existing Loan / Borrowing Schedule', 'Mandatory wherever borrowings exist'), d('B6-8', 'Latest Provisional Financial Statements'), d('B6-9', 'Details of Existing Chit Commitments', 'MANDATORY'), d('B6-10', 'Receivables and Payables Statement')] },
    B7: { title: 'B7 – Existing Financial Commitments / Liability Documents', applies: 'All', rule: 'MANDATORY_LIST', ruleText: 'Credit bureau report mandatory in all Personal Surety and MODT cases; chit commitments and other-commitment declaration mandatory.',
      docs: [d('B7-1', 'Credit Bureau Report', 'MANDATORY_IF_PS_OR_MODT'), d('B7-2', 'Existing Loan Account Statements'), d('B7-3', 'Existing Chit Instalment Commitments', 'MANDATORY'), d('B7-4', 'Credit Card Statements'), d('B7-5', 'Details of Other Financial Commitments', 'MANDATORY'), d('B7-6', 'Loan Closure Certificate / No Due Certificate', 'Wherever closure claimed'), d('B7-7', "Spouse's Income and Financial Commitment Documents", 'MANDATORY_IF_SPOUSE')] }
  };
  var customerTypes = ['Individual', 'Salaried', 'Business Owner', 'Self-Employed Professional', 'Agricultural Income', 'Rental Income', 'Proprietorship', 'Partnership', 'LLP', 'Private Limited Company', 'Trust', 'Society'];
  // which GN-2 sections apply to which customer type (Annexure A + B mapping)
  var customerTypeSections = {
    'Individual': ['A1', 'A2', 'B5', 'B7'],
    'Salaried': ['A1', 'A2', 'B1', 'B7'],
    'Business Owner': ['A1', 'A2', 'B2', 'B7'],
    'Self-Employed Professional': ['A1', 'A2', 'B2', 'B7'],
    'Agricultural Income': ['A1', 'A2', 'B4', 'B7'],
    'Rental Income': ['A1', 'A2', 'B3', 'B7'],
    'Proprietorship': ['A1', 'A2', 'A3', 'A4', 'B2', 'B7'],
    'Partnership': ['A3', 'A4', 'B6', 'B7'],
    'LLP': ['A3', 'A4', 'B6', 'B7'],
    'Private Limited Company': ['A3', 'A4', 'B6', 'B7'],
    'Trust': ['A3', 'A4', 'B6', 'B7'],
    'Society': ['A3', 'A4', 'B6', 'B7']
  };

  /* ---------------------------------------------- Expense Approval DOA (EXP p.2–4) */
  var expense = {
    status: 'DRAFT_PENDING_CONFIRMATION',
    note: 'All provisions are subject to formal approval (EXP p.2). Any expenditure not covered requires special approval from the CBO or higher, irrespective of amount.',
    substitutionWaiver: [
      { sl: 1, nature: 'At the time of substitution enrolment', limit: 'Maximum up to the interest due as on the date of substitution', limitType: 'INTEREST_DUE', authority: 'Branch Manager', withinDays: 0 },
      { sl: 2, nature: 'Additional waiver within 30 days of enrolment', limit: 'Max up to the instalment due at the time of enrolment', limitType: 'INSTALMENT_DUE', authority: 'Regional Manager', withinDays: 30 },
      { sl: 3, nature: 'Additional waiver within 45 days of enrolment', limit: 'Max up to the instalment due at the time of enrolment', limitType: 'INSTALMENT_DUE', authority: 'Zonal Manager', withinDays: 45 },
      { sl: 4, nature: 'Additional waiver within 90 days of enrolment', limit: 'Max up to the instalment due at the time of enrolment', limitType: 'INSTALMENT_DUE', authority: 'Chief Business Officer (CBO)', withinDays: 90 }
    ],
    nonPrizedWaiver: [
      { authority: 'Regional Manager', maxPerInstance: 10000, frequency: 1, freqText: 'Once per chit during its tenure' },
      { authority: 'Zonal Manager', maxPerInstance: 20000, frequency: 2, freqText: 'Twice per chit during its tenure' },
      { authority: 'Chief Business Officer', maxPerInstance: 50000, frequency: 3, freqText: 'Maximum thrice per chit during its tenure' }
    ],
    prizedPaidWaiver: [
      { authority: 'Regional Manager', pct: 0.10, ceiling: 10000 },
      { authority: 'Zonal Manager', pct: 0.20, ceiling: 20000 },
      { authority: 'Head – Collections', pct: 0.30, ceiling: 30000 },
      { authority: 'Chief Business Officer', pct: 0.40, ceiling: 50000 }
    ],
    prizedPaidConditions: 'Lower of percentage-based amount and monetary ceiling applies. Customer must clear all outstanding overdues. Only one waiver instance per chit during its entire tenure.',
    afterHoursRule: 'Payments credited after working hours on the due date: BM may reverse applicable charges without additional approval ONLY if the bank statement confirms the actual credit date is on or before the due date; BM must verify the credit date.',
    heads: [
      { sl: 1, head: 'Local Travel / Conveyance', limit: 'Within limits and conditions prescribed in the Expense Manual', authority: 'L1 Manager' },
      { sl: 2, head: 'Local Travel / Conveyance – Deviation', limit: 'Once in a financial year; limited to the lowest applicable slab prescribed in the manual', authority: 'Zonal Manager', oncePerFY: true },
      { sl: 3, head: 'Local Travel / Conveyance – Other Deviations', limit: 'Any other deviation or amount', authority: 'CBO' },
      { sl: 4, head: 'Premises Rent', limit: 'As prescribed in approved rental agreement', authority: 'Branch Manager' },
      { sl: 5, head: 'Rent Escalation / Other Landlord Charges', limit: 'As per approved contractual terms or separately approved charges', authority: 'Infrastructure Head' },
      { sl: 6, head: 'Agent Commission', limit: 'Lower of Rate specified in Agent Agreement or MChit system-calculated amount; consult Accounts Team before payment', authority: 'Branch Manager', lowerOf: true },
      { sl: 7, head: 'Registration & Filing Fees – SRO', limit: 'Government-prescribed schedule of charges', authority: 'Branch Manager' },
      { sl: 8, head: 'Registration & Filing Fees – Miscellaneous', limit: 'Location-specific fixed/agreed rates; one-time CBO approval on RM and Zonal Head recommendation', authority: 'Branch Manager' },
      { sl: 9, head: 'Any other Registrar Related Miscellaneous expense', limit: 'Any other spend at any stage at any office', authority: 'National Operation Head/CBO' },
      { sl: 10, head: 'Postage & Telegram', limit: 'Actual expense; BM records and monthly reconciliation, RM review before petty cash approval', authority: 'Branch Manager' },
      { sl: 11, head: 'Electricity Charges – Normal', limit: 'Actual billed amount under normal consumption', authority: 'Branch Manager / Unit Head', elecNormal: true },
      { sl: 12, head: 'Electricity Charges – Abnormal', limit: 'Bill exceeding 120% of average of previous three months', authority: 'Zonal Manager', elecAbnormal: true },
      { sl: 13, head: 'Retainer Fees', limit: 'As per approved engagement letter / agreement', authority: 'Zonal Manager' },
      { sl: 14, head: 'Petty Cash Approval', limit: 'RM must review the item-wise expenditure before approving', authority: 'Regional Manager' },
      { sl: 15, head: 'Any Infra Related Expense', limit: 'Any asset purchase more than Rs.1000', authority: 'Infrastructure Head', assetOver: 1000 },
      { sl: 16, head: 'Repairs & Maintenance', limit: 'Spend up to Rs.2000', authority: 'Regional Manager', repairMax: 2000 },
      { sl: 17, head: 'Repairs & Maintenance – Above Rs.2000', limit: 'Prior Sanction required before procurement', authority: 'Infrastructure Head', repairAbove: 2000 }
    ],
    branchMonthly: {
      heads: ['Printing & Stationery', 'Newspapers & Periodicals', 'Other Expenses (Tea/Coffee & Customer Entertainment)'],
      A: [25000, 500, 3000], B: [20000, 500, 2000], C: [15000, 0, 1500], D: [10000, 0, 1000], E: [8000, 0, 500],
      total: { A: 28500, B: 22500, C: 16500, D: 11000, E: 8500 },
      pettyCash: { A: 25000, B: 20000, C: 15000, D: 10000, E: 5000 },
      note: 'Limits are expense-head-specific and cannot be transferred between heads without approval. Approval authority: Branch Manager.'
    },
    branchClass: [
      { cat: 'A', text: 'Above ₹10 crore' }, { cat: 'B', text: '₹5 crore to ₹10 crore' }, { cat: 'C', text: 'Above ₹3 crore and below ₹5 crore' },
      { cat: 'D', text: '₹2 crore to ₹3 crore' }, { cat: 'E', text: 'Below ₹2 crore' }
    ],
    deceased: [
      { upToUnpaid: 2 * LAKH, upToPaidSecurity: 20 * LAKH, authority: 'Regional Credit Manager', bmVisit: false },
      { upToUnpaid: 10 * LAKH, upToPaidSecurity: 100 * LAKH, authority: 'National Credit Head', bmVisit: true },
      { upToUnpaid: null, upToPaidSecurity: null, authority: 'Refer to HO – National Operation Head', bmVisit: true }
    ],
    guidelines: ['Approval hierarchy: approvals within delegated limits; beyond limits escalate.', 'No splitting of bills/claims to circumvent limits.', 'Delegation does not authorise expenditure beyond approved budgets.', 'Deviations require recorded justification and prior approval.', 'Finance to report waivers, limit breaches, abnormal expenses and deviations monthly.', 'Employees shall not approve their own expenses.', 'Configure ceilings and approval routing in systems.', 'Matters outside CBO/functional-head powers escalate to CEO.']
  };

  /* -------------------------------- Ambiguities / conflicts needing company confirmation */
  var ambiguities = [
    { id: 'AMB-01', severity: 'High', docs: 'ZIP PMMP-03', issue: 'The file named "PMMP-03 Property Legal Verification & Clearance Report.pdf" contains the PMMP-02 template (Memorandum Recording Extension of Security). The real PMMP-03 template is missing.', handling: 'PMMP-03 is NOT generated. The Legal Verification module captures the policy-mandated checks of POL §5.4(7) and PMMD-02 §E3 as a system checklist, clearly labelled as not the official template.' },
    { id: 'AMB-02', severity: 'High', docs: 'POL §5.1 #5 vs PMMD-02 §E9', issue: 'Deposit with Group Company (MCSL/MFL) is an accepted security in POL (with its own note "verify before policy adoption"), but PMMD-02 says "Deposits with Group Companies excluded as this security option is abandoned".', handling: 'Security type kept with status PENDING_CLARIFICATION; selecting it raises a clarification flag and blocks straight-through approval.' },
    { id: 'AMB-03', severity: 'High', docs: 'POL §5.2 vs DOA GEN-2', issue: 'PRL Legal Notice: POL says "Only Secured Surety or Two Additional Sureties"; DOA says "Only Liquid Security or Two Additional Sureties".', handling: 'Engine applies POL wording (secured security fully covering FL, or two additional sureties) and shows the DOA wording alongside; pending clarification.' },
    { id: 'AMB-04', severity: 'Medium', docs: 'POL §8.1 note xii vs PMMD-02 §D6', issue: 'Business vintage: POL requires 5 years continuous business existence; PMMD-02 checklist asks for evidence of at least 10 years.', handling: 'Engine uses POL (5 years) as the governing policy; PMMD-02 wording shown on the checklist; pending clarification.' },
    { id: 'AMB-05', severity: 'Medium', docs: 'GN-2 B1 vs PMMD-02 §D5', issue: 'Salaried income docs: GN-2 asks 3 months salary bank statement & Form 16 latest FY; PMMD-02 asks 6 months bank statement & Form 16 latest 3 years.', handling: 'GN-2 (policy annexure) drives the dynamic checklist; PMMD-02 difference listed for confirmation.' },
    { id: 'AMB-06', severity: 'Medium', docs: 'DOA PS-4 / PS-5', issue: 'Items 4 and 5 are both titled "Two or more fewer A/B guarantors" with different prerequisites (L3 with "no property deviation"; L5 without).', handling: 'Engine routes to PS-4 (L3) when no property deviation is sought, and PS-5 (L5) when a property deviation is also present. Pending clarification.' },
    { id: 'AMB-07', severity: 'Medium', docs: 'DOA p.3 Note row', issue: '"More than one combined deviation among items 1–6 is not allowed" sits on its own row before the Personal Surety block; it is unclear whether it applies to Mortgage items 1–6 or Personal Surety items 1–6.', handling: 'Engine applies it to BOTH blocks (conservative) and labels the restriction as pending clarification.' },
    { id: 'AMB-08', severity: 'Medium', docs: 'POL §5.4(7)(iii) vs DOA', issue: 'POL allows property outside approved categories under deviation approval with FSV ≥ 200% of FL, but the DOA matrix has no authority for this deviation (only "Rural residential property up to 10 lakhs").', handling: 'Deviation is raised with authority NOT_DEFINED and cannot be approved until configured.' },
    { id: 'AMB-09', severity: 'Medium', docs: 'POL §4.4', issue: 'Voucher date ≠ remittance date is an exception needing approval of "the designated authority", which is not named in any document.', handling: 'Disbursement is blocked until voucher and remittance dates match; exception raised with authority NOT_DEFINED.' },
    { id: 'AMB-10', severity: 'Medium', docs: 'DOA §1', issue: 'Secured column: L6 Head–Credit "Above ₹100 lakh" and L7 CEO blank. Unclear whether CEO has any secured limit.', handling: 'Secured FL > ₹100 L routes to L6; CEO only via the Semi-secured/Unsecured column (> ₹100 L).' },
    { id: 'AMB-11', severity: 'Medium', docs: 'DOA §1 / POL §5.1', issue: 'Category of a mixed-security case (e.g. Gold + Personal Surety, Mortgage + Surety) for the approval-limit column is not defined.', handling: 'Conservative: if any part of FL relies on Mortgage or Personal Surety, the "Semi-secured & unsecured" column is used. Pending clarification.' },
    { id: 'AMB-12', severity: 'Medium', docs: 'POL §5.2', issue: 'Whether additional sureties for PRL, CC3 and cheque bounces are cumulative when more than one applies, and whether they apply when a guarantor (not the subscriber) has the flag.', handling: 'Engine adds them cumulatively for the subscriber only; guarantor flags are shown as warnings. Pending clarification.' },
    { id: 'AMB-13', severity: 'Low', docs: 'POL §8.1', issue: '"Government employees" — whether Public Sector (PSU) employees qualify for Category 1/2 (GN-2 lists them as a separate income category).', handling: 'Only "Government" and "Defence" employment count as Government by default; PSU treatment is a configurable flag pending clarification.' },
    { id: 'AMB-14', severity: 'Low', docs: 'POL §8.1 note xi', issue: 'Surety income-based limit: the "proposed guarantee amount" per guarantor is not defined (full FL jointly and severally, or FL ÷ number of guarantors).', handling: 'Engine uses the full FL (joint & several liability per PMMD-03 / PMPG-01). Pending clarification.' },
    { id: 'AMB-15', severity: 'Low', docs: 'POL p.5 / ZIP', issue: 'PMGP-01 Gold Security Application (Pledge Card) is listed as the Gold-specific document but is not in the ZIP of 20 forms.', handling: 'Shown in the required-forms list as "Template not supplied".' },
    { id: 'AMB-16', severity: 'Low', docs: 'POL p.5–6 vs ZIP', issue: 'POL forms list calls PMMD-02 "Surety Note & Final Check List"; the ZIP form is "Scrutiny Note & Final Check List". PMMD-02 itself carries a draft note asking to confirm form codes.', handling: 'Treated as the same form (PMMD-02 Scrutiny Note).' },
    { id: 'AMB-17', severity: 'Low', docs: 'PMMD-05 / PMMP-01 / PMMP-02 vs PMLI-01 / PMMD-03 / PMSP-01', issue: 'Registered office PIN code differs: 695034 in PMMD-05, PMMD-08, PMMP-01, PMMP-02; 695039 in PMLI-01, PMMD-03, PMSP-01.', handling: 'Reproduced exactly as in each template; flagged for legal correction.' },
    { id: 'AMB-18', severity: 'Low', docs: 'PMMD-02 §E8 vs POL p.6', issue: 'PMMD-02 says PMSP-01 is required for Demat securities "except for MFL NCDs"; POL lists PMSP-01 only for Demat Shares, not NCDs.', handling: 'PMSP-01 required for Demat Shares; for NCDs shown as "per PMMD-02 – confirm".' },
    { id: 'AMB-19', severity: 'Low', docs: 'POL §5.1 #8', issue: 'Mortgage row says "Wording of coverage criterion to be confirmed".', handling: 'Engine uses §5.4(7)(iii): FSV ≥ 150% of FL (200% outside approved categories).' },
    { id: 'AMB-20', severity: 'Low', docs: 'POL §8.1 General Condition', issue: 'Private / business sureties "shall normally" own property, with relaxation "based on applicable FOIR and specific criteria" — the relaxation criteria are not spelled out beyond the property counts.', handling: 'Non-property-owning private/business sureties are accepted only within the category property count, with a warning.' },
    { id: 'AMB-21', severity: 'Low', docs: 'EXP §6', issue: 'Branch classification boundary at ₹3 crore (C: above 3 and below 5; D: 2 to 3) — document itself asks for clarification. ₹5 crore and ₹10 crore boundaries also touch two bands.', handling: 'Classification computed as A >10, B 5–10, C >3–<5, D 2–3, E <2 crore with a boundary warning.' },
    { id: 'AMB-22', severity: 'Low', docs: 'EXP §1', issue: 'Substitution interest waiver: "Cumulative waiver treatment should be clarified before implementation" (stated in the document).', handling: 'Each waiver is evaluated independently against its own limit; cumulative total shown for information.' },
    { id: 'AMB-23', severity: 'Info', docs: 'DOA, EXP', issue: 'Both DOA matrices state their limits are proposals, not effective until formally approved.', handling: 'All DOA / Expense rules are DRAFT_PENDING_CONFIRMATION. Routing works for the demo but is labelled "Proposed – pending formal approval" and can only be activated by an admin recording a confirmation reference.' }
  ];

  /* ------------------------------- Flatten into versioned, editable rule records */
  function rule(id, desc, source, page, value, status, eff) {
    return { id: id, description: desc, source: source, page: page, effectiveDate: eff || EFF_POL, value: value, status: status || 'ACTIVE', version: 1, updatedBy: 'System (initial extraction)', updatedAt: '2026-12-19' };
  }
  var rules = [
    rule('POL-FOIR-FORMULA', 'SB FOIR = (Existing EMI & Chit obligations + proposed chit instalment) ÷ verified total monthly income × 100', 'POL', 'p.13 §8.1', '(EMI + chit obligations + proposed instalment) / income × 100'),
    rule('POL-FOIR-BAND-A', 'FOIR Band A upper limit (%)', 'POL', 'p.13 §8.1', 60),
    rule('POL-FOIR-BAND-B', 'FOIR Band B upper limit (%)', 'POL', 'p.13 §8.1', 90),
    rule('POL-FOIR-PS-MAX', 'Subscriber FOIR above which Personal Surety option is not permitted (%)', 'POL', 'p.14 note i', 250),
    rule('POL-FOIR-VARIABLE', 'Exclude incentives, bonuses, overtime and other variable earnings from FOIR income', 'POL', 'p.14 note iii', true),
    rule('POL-SPOUSE', 'Spouse income may be included in FOIR only with spouse commitments; spouse excluded from guarantor count', 'POL', 'p.14 note xiv', true),
    rule('POL-GOVT-NETPAY', 'Minimum monthly Net Pay for Government / Private employee surety (₹)', 'POL', 'p.13 §8.1', 25000),
    rule('POL-BIZ-INCOME', 'Minimum verified monthly income for business-person surety (₹)', 'POL', 'p.13 §8.1', 30000),
    rule('POL-RETIRE-GAP', 'Govt employee retirement at least N years beyond chit termination', 'POL', 'p.14 note x', 4),
    rule('POL-PVT-SERVICE', 'Private employee minimum continuous service (years)', 'POL', 'p.14 note xii', 3),
    rule('POL-BIZ-VINTAGE', 'Business owner minimum continuous business existence (years)', 'POL', 'p.14 note xii', 5, 'PENDING_CLARIFICATION'),
    rule('POL-SURETY-LIMIT', 'Surety total FL guaranteed ≤ N × verified annual income (incl. existing guarantees)', 'POL', 'p.14 note xi', 3),
    rule('POL-PROP-COVER', 'Property counted only if unencumbered value ≥ N% of FL (per person)', 'POL', 'p.14 note v', 150),
    rule('POL-PSU-AS-GOVT', 'Treat Public Sector employees as Government for Surety Category 1/2', 'POL', 'p.13 §8.1', false, 'PENDING_CLARIFICATION'),
    rule('POL-SURETY-MATRIX', 'Surety Matrix – guarantors / properties / A-B guarantor bands by category × FOIR × FL slab', 'POL', 'p.13 §8.1', 'See Surety Matrix table'),
    rule('POL-GOLD-PURITY', 'Minimum gold purity (carat)', 'POL', 'p.7 §5.1, p.8 §5.4(1)', 22),
    rule('POL-GOLD-RATE', 'Company-approved per-gram gold pledge rate (₹) — DEMO value, set by Company', 'POL', 'p.8 §5.4(1)(vi)', 6800, 'ACTIVE'),
    rule('POL-CHIT-FC', 'Chit passbook deduction: % of chit value (Foreman\'s Commission + GST)', 'POL', 'p.10 §5.4(5)', 5.9),
    rule('POL-SHARES-HAIRCUT', 'Demat shares eligible value as % of six-month average price', 'POL', 'p.10 §5.4(6B)', 50),
    rule('POL-SHARES-SINGLE', 'Single scrip maximum % of FL when FL > ₹2 lakh', 'POL', 'p.10 §5.4(6B)(ii)', 40),
    rule('POL-SHARES-MINSCRIP', 'Minimum scrips for full FL coverage', 'POL', 'p.7 §5.1 #7B', 3),
    rule('POL-SHARES-FLMIN', 'FL threshold for single-scrip concentration rule (₹)', 'POL', 'p.10 §5.4(6B)(ii)', 200000),
    rule('POL-BG-VALIDITY', 'BG valid at least N months beyond chit termination', 'POL', 'p.9 §5.4(3)(vii)', 3),
    rule('POL-NCD-INVOKE', 'Invoke NCD pledge at least N months before NCD maturity', 'POL', 'p.10 §5.4(6A)(v)', 3),
    rule('POL-MORT-FSV', 'Mortgage FSV minimum % of FL', 'POL', 'p.11 §5.4(7)(iii)', 150),
    rule('POL-MORT-FSV-OUT', 'Mortgage FSV minimum % of FL for property outside approved categories (under deviation)', 'POL', 'p.11 §5.4(7)(iii)', 200),
    rule('POL-MORT-GUAR', 'Mortgage: external property-holding guarantors (Band A/B = 1, Band C = 2)', 'POL', 'p.11 §5.4(7)(ii)', '1 / 2'),
    rule('POL-NEG-SCORING', 'Negative scoring: Suit/Write-off reject; PRL secured or +2; CC3 +1; Cheque bounce >2 +1', 'POL', 'p.8 §5.2', 'See table'),
    rule('POL-VOUCHER-DATE', 'Voucher date and actual remittance date must be the same', 'POL', 'p.7 §4.4', true),
    rule('POL-RECORD-RETENTION', 'Chit records retained for N years from chit termination (Sec. 45 Chit Funds Act)', 'POL', 'p.14 §6(ix)', 8),
    rule('POL-DUAL-CUSTODY', 'Original security documents indexed, verified and stored under dual custody', 'POL', 'p.14 §6(i)', true),
    rule('POL-SEC-GCD', 'Deposit with Group Company (MCSL/MFL) accepted at 100% of principal', 'POL', 'p.7 §5.1 #5', true, 'PENDING_CLARIFICATION'),
    rule('PMMD02-FLDED', 'Future Liability Deduction as a security option', 'ZIP PMMD-02', '§B #8, §E9', true, 'PENDING_CLARIFICATION')
  ];
  doaLevels.forEach(function (l) {
    rules.push(rule('DOA-STD-' + l.level, l.level + ' ' + l.designation + ' – FL approval limit (Secured / Semi-secured & Unsecured)', 'DOA', 'p.2 §1',
      { secured: l.securedMax, other: l.otherMax }, 'DRAFT_PENDING_CONFIRMATION', EFF_DOA));
  });
  deviationMatrix.forEach(function (x) {
    rules.push(rule('DOA-DEV-' + x.code, x.category + ' #' + x.sl + ': ' + x.item, 'DOA', x.ref.replace('DOA §2 ', '') + ' §2',
      { authority: x.authority, prerequisites: x.prerequisites }, x.status, EFF_DOA));
  });
  rules.push(rule('EXP-MATRIX', 'Expense Approval & Interest Waiver DOA (all sections)', 'EXP', 'p.2–4', 'See Expense module', 'DRAFT_PENDING_CONFIRMATION', EFF_DOA));

  /* ------------------------------------------------------------- Gap analysis */
  function gap(ref, req, existing, gapTxt, change, impl, test, where) {
    return { ref: ref, requirement: req, existing: existing, gap: gapTxt, change: change, status: impl, testId: test, where: where };
  }
  var gapAnalysis = [
    gap('POL §1.1 p.3', 'Subscriber classification Non-Prized / Prized-Unpaid / Prized-Paid', 'Not modelled', 'Missing', 'Added subscriberStatus on every PM application; becomes Prized-Paid on disbursement', 'Completed', 'T-01', 'pm-application.html'),
    gap('POL §3.1 / GN-2', 'KYC revalidation of subscriber, guarantors, sureties, property owners per GN-2', 'Single generic document checklist (MD-x codes)', 'GN-2 sections, customer-type mapping and per-party checklist missing', 'Dynamic GN-2 checklist by customer type and per party with upload / verify / reject / re-upload', 'Completed', 'T-02', 'pm-application.html#kyc'),
    gap('POL §8.1 p.13', 'FOIR = (EMI + chit obligations + proposed instalment) / verified income × 100; Bands A ≤60, B >60–≤90, C >90', 'FOIR used as obligations/income, cap 60%, legacy CAM scoring bands', 'Incorrect formula & bands; no proposed instalment; no band C; no spouse treatment', 'PolicyEngine.foir() with all components, spouse inclusion, variable-income exclusion', 'Completed', 'T-03..T-05', 'pm-calculators.html'),
    gap('POL §8.1 note i', 'FOIR > 250% → Personal Surety not permitted', 'Not implemented', 'Missing', 'Surety assessment returns NOT_ELIGIBLE with rule reference', 'Completed', 'T-06', 'pm-calculators.html'),
    gap('POL §5.1 / §5.4', 'Security-wise accepted values (Gold, LI, BG, FD, Group deposit, Chit, NCD, Shares, Mortgage, Surety)', 'LTV caps (Gold 75%, LIC 85%, FD 90%, Mortgage 60%, Shares 60%, Sub-Debt)', 'Incorrect percentages; Sub-Debt not in policy; formulas missing', 'Security calculators per policy formula; LTV caps replaced; Sub-Debt flagged legacy', 'Completed', 'T-07..T-15', 'pm-application.html#security'),
    gap('POL §5.4(5)', 'Chit passbook eligible value = paid (excl. dividend) − 5.9% chit value', 'Flat 80% LTV', 'Incorrect formula', 'Exact formula implemented', 'Completed', 'T-11', 'pm-calculators.html'),
    gap('POL §5.4(6B)', 'Shares: qty × 6-month avg × 50%; NIFTY 100; single scrip ≤ 40% FL; ≥ 3 scrips', 'Flat 60%', 'Incorrect', 'Exact formula + concentration + scrip-count checks', 'Completed', 'T-12, T-13', 'pm-application.html#security'),
    gap('POL §5.4(7)', 'Mortgage FSV ≥ 150% FL (200% non-approved); approved categories; guarantor requirement by FOIR band; legal checks', 'Mortgage at 60% LTV, no legal module', 'Missing legal verification, FSV logic, categories', 'Mortgage assessment + Property Legal Verification module', 'Completed', 'T-14, T-15', 'pm-legal.html'),
    gap('POL §8.1 p.13–14', 'Surety Matrix (3 categories × 3 bands × 4 FL slabs) and notes i–xiv', 'Guarantor count random 0–2; CAM weighted score', 'Missing entirely', 'Surety calculator with every matrix cell and note', 'Completed', 'T-16..T-24', 'pm-calculators.html'),
    gap('POL §5.2', 'Negative scoring: suit/write-off reject; PRL; CC3; cheque bounce', 'Negative CAM points (−100/−30/−10)', 'Wrong treatment (points instead of decision / additional surety)', 'Decision-based negative scoring with additional surety computation', 'Completed', 'T-25..T-28', 'pm-application.html#negative'),
    gap('DOA §1', 'Approval by FL; L1–L7; Secured vs Semi-secured/Unsecured columns', 'Amount-based L1–L5 (BM / Hub / RA+CH / CH+BA / MD)', 'Wrong basis (amount not FL) and levels', 'DOA routing by FL & security category (DRAFT – pending confirmation)', 'Completed', 'T-29..T-31', 'pm-approvals.html'),
    gap('DOA §2', 'Deviation approval matrix (Gold, LI, BG, FD, Demat, Mortgage, PS, General)', '8 generic deviations (CIBIL<700, tenure>60 etc.)', 'Not policy-based', 'Auto-detected policy deviations routed to DOA authority; combined-deviation restrictions enforced', 'Completed', 'T-32..T-36', 'pm-deviations.html'),
    gap('POL §4.3 p.5–6', 'Security-wise list of forms; 20 supporting forms', 'Generic sanction letter / agreement placeholders', 'Missing forms', 'Document generation for all 20 forms with auto-populated particulars, print/PDF; PMMP-03 defect flagged', 'Completed', 'T-37', 'pm-forms.html'),
    gap('ZIP PMMD-02', 'Final scrutiny checklist before disbursement', 'Credit final checker CAM review', 'Checklist missing', 'Auto-evaluated PMMD-02 sections A–G; disbursement blocked on any open item', 'Completed', 'T-38', 'pm-application.html#scrutiny'),
    gap('POL §4.4 / PMMD-08', 'Payment voucher; voucher date = remittance date', 'UTR generation only', 'Voucher calc and date control missing', 'PMMD-08 calculator; date mismatch blocks disbursement', 'Completed', 'T-39, T-40', 'pm-application.html#disbursement'),
    gap('POL §6', 'Safe custody: indexing, dual custody, inward/outward registers, release approval, physical verification', 'Courier tracking only', 'Missing', 'Safe Custody module with registers and movement history', 'Completed', 'T-41', 'pm-custody.html'),
    gap('EXP §1–8', 'Expense approval & interest waivers (separate from credit DOA)', 'Not present', 'Missing', 'Separate Expense & Waiver module (DRAFT – pending confirmation)', 'Completed', 'T-42..T-45', 'pm-expenses.html'),
    gap('Prompt §6', 'Management / Credit / Branch / Deviation dashboards with filters, export', 'Role dashboards on legacy statuses', 'PM-policy MIS missing', 'PM dashboards with filter, search, date range, sort, pagination, Excel export', 'Completed', 'T-46', 'pm-dashboard.html'),
    gap('Prompt §8', 'Central policy configuration with versioning', 'Admin master pages (static rows)', 'No rule IDs / source / version', 'Policy Configuration module with versioned rules; DRAFT rules need confirmation ref to activate', 'Completed', 'T-47', 'pm-policy-config.html')
  ];

  global.PM_POLICY = {
    version: '2027.1',
    effectiveDate: EFF_POL,
    LAKH: LAKH,
    foirBands: foirBands,
    suretyMatrix: suretyMatrix,
    flSlabs: flSlabs,
    securityTypes: securityTypes,
    negativeScoring: negativeScoring,
    doaLevels: doaLevels,
    deviationMatrix: deviationMatrix,
    undefinedAuthorityDeviations: undefinedAuthorityDeviations,
    forms: forms,
    securityForms: securityForms,
    gn2: gn2,
    customerTypes: customerTypes,
    customerTypeSections: customerTypeSections,
    expense: expense,
    ambiguities: ambiguities,
    rules: rules,
    gapAnalysis: gapAnalysis,
    approvedMortgageCategories: ['Commercial plot/building', 'Residential building', 'Approved residential plot (urban)', 'Plot with NH/SH frontage'],
    otherMortgageCategories: ['Rural residential property', 'Agricultural land', 'Other / unapproved plot']
  };
})(window);
