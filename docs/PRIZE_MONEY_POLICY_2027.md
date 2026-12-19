# Prize Money Disbursement — Policy 2027 module

All application, customer, guarantor, bank and custody records in this module are **DEMO DATA**.
They are fictitious and are flagged as such on every screen.

This module brings the prototype in line with four source documents:

- **Credit & Prize Money Disbursement Policy**, w.e.f. 01/01/2027 (cited as **POL**)
- **Credit / Prize Money DOA Matrix**, 15/12/2026 (cited as **DOA**)
- **Expense Approval & Interest Waiver DOA Matrix** (cited as **EXP**)
- **The 20 supporting forms** in the ZIP

The existing LOS screens, workflow engine, data store and navigation are unchanged and keep working. The Prize Money module is added alongside them. It appears in every role's sidebar under **"Prize Money · Policy 2027"**.

> **The DOA and Expense matrices are proposals.** Both documents say so: they take effect only once formally approved. In this system every DOA and Expense rule is therefore stored with status `DRAFT_PENDING_CONFIRMATION`, and every routing screen shows an orange "Proposed DOA – DRAFT" banner. A System Admin can make a rule ACTIVE only by entering a formal confirmation reference (see Policy Configuration below).

## Architecture

Everything is static. There is no build step, so the Render static site deploys it as-is.

| File | Purpose |
|---|---|
| `assets/js/pm-policy.js` | `PM_POLICY` holds all rule data extracted from the documents: FOIR bands, the Surety Ready Reckoner (3 categories × 3 bands × 4 FL slabs), security types, negative scoring, DOA L1–L7, deviation matrix, GN-2 sections, forms catalogue, expense matrix, versioned rules, ambiguities and gap analysis. |
| `assets/js/pm-engine.js` | `PolicyEngine`: pure calculations. Covers FOIR, Future Liability, security values, mortgage, surety, negative scoring, coverage, deviation detection, DOA routing, GN-2 KYC, required forms, the PMMD-08 voucher and PMMD-02 scrutiny. Values are read at run time through `rv(ruleId)`, so edits in Policy Configuration take effect immediately. |
| `assets/js/pm-expense.js` | `ExpenseEngine`: expense and waiver routing. Deliberately separate from the credit DOA. |
| `assets/js/pm-store.js` | `PMStore`: storage in localStorage (`pm_apps`), the 22 demo scenarios, and the workflow `act()` with its role and policy guards. Writes to the shared LOS audit log and notifications. |
| `assets/js/pm-forms-text.js` | Text of 19 official forms, extracted unaltered from the PDFs. PMMP-03 is excluded (see AMB-01). |
| `assets/js/pm-ui.js`, `assets/css/pm.css` | Page shell (the same sidebar and header as the LOS pages), a demo role switcher, and a table component with search, sort, pagination and Excel export. |
| `assets/js/pm-app-page.js` | The application workspace (`pm-application.html`). |
| `assets/js/pm-pages.js` | Controllers for all other `pm-*.html` pages. |

## Screens

| Page | What it does |
|---|---|
| `pm-dashboard.html` | **Dashboards:** Management, Credit, Branch and Deviation. Filters by branch, region, zone, status and date range, plus search. Tables have sort, pagination and Excel export. |
| `pm-applications.html` | All applications. Includes "New application" (Maker only) and "Reset demo data". |
| `pm-application.html?id=` | **The workspace, organised as tabs 1–12:** Customer & Chit · KYC (GN-2) · Income & FOIR · Security · Personal Surety · Negative Scoring · Mortgage & Legal · Documents · Deviations · DOA Approval · PMMD-02 Scrutiny & PMMD-08 Disbursement · Safe Custody · Audit. |
| `pm-approvals.html` | The current role's approval queue, plus the deviations within that role's authority. |
| `pm-deviations.html` | Deviation register, plus the DOA §2 matrix as extracted. |
| `pm-calculators.html` | Stand-alone FOIR calculator, Surety Ready Reckoner lookup and security value calculator. |
| `pm-forms.html` | Forms catalogue. With `?id=&form=` it fills in the particulars and shows the official text for print or PDF. |
| `pm-legal.html` | **Property legal verification checklist** (Legal Officer role). This is a system checklist built from POL §5.4(7) and PMMD-02 §E3. It is not the official PMMP-03. |
| `pm-custody.html` | Safe custody: inward-pending list, register, temporary outward, return, physical verification, and release request/approval (maker–checker). Every movement requires dual custodians. |
| `pm-expenses.html` | Expense and interest-waiver requests. Routes by EXP; the requester cannot approve their own request. Includes the branch-class tool. |
| `pm-policy-config.html` | Versioned rules showing ID, source, page, effective date, value, status, version and updated-by. Editing creates a new version. Activating a DRAFT rule requires a confirmation reference. Keeps a change history. |
| `pm-gap-analysis.html` | Policy mapping and gap analysis, the ambiguity register, and the security-wise forms mapping. |
| `pm-tests.html` | **In-browser functional test suite (50 tests).** It runs against a temporary copy of the demo data and then restores the user's data. |

### New demo roles

These roles appear on the login page and in the header role switcher:

- L1 Branch Manager
- L2 Regional Manager
- L3 Regional Credit Manager
- L4 Zonal Manager
- L5 CBO
- L6 Head Credit
- L7 CEO
- Legal Officer
- Safe Custody Officer
- HO Functional Head

The roles that already existed are reused in the new workflow:

- **Maker:** Branch Initiator
- **Checker:** Credit Final Checker
- **Disbursement:** Disbursement Team

## Workflow

**Maker** (BI) → **Checker** (FC) → **Recommender** (L1 BM) → *[L2/L3 recommender, on deviation cases where the approver is L3 or above]* → **Approver**, at the higher of:

- the DOA §1 level for the Future Liability and the security column, or
- the highest deviation authority

→ **Disbursement** (DISB).

When the approver is L1, the BM approves directly.

### Hard stops

**Submit** is blocked when any of these is true:

- required fields are missing
- no security has been offered
- GN-2 documents are not uploaded
- the income check is missing (Mortgage and Personal Surety cases)
- a policy block exists
- a deviation has no justification or mitigation

**Checker forward** is blocked when any of these is still outstanding:

- GN-2 documents are not verified (a rejected document must be re-uploaded)
- securities are not verified
- guarantors are not verified
- property legal verification is not cleared

**Approve** is blocked when any of these applies:

- a deviation is pending — deviations cannot be bypassed
- a deviation is not permitted
- a deviation has no authority defined in the DOA
- the approver's level is below the required level

**Disburse** is blocked when any of these applies:

- the voucher date differs from the remittance date (POL §4.4; the authority for this exception is undefined — AMB-09)
- there is no UTR
- any PMMD-02 scrutiny item is still open

Return and reject both require remarks. Escalation moves the approval one level up. Every action is written to the approval history, the application audit trail and the shared LOS audit log.

## Functional test report

Run `pm-tests.html` in the browser. The last run on 19/12/2026 passed **50 / 50**.

The tests cover:

- FOIR formula and bands
- the 250% Personal Surety block
- security formulas: Gold, LI, BG, FD, Chit, Shares, Mortgage
- surety matrix cells and FL slabs
- guarantor eligibility
- PS-1 and PS-7 deviations
- negative scoring
- DOA levels and that routing is marked draft
- that deviations cannot be bypassed
- role guards
- the return and resubmit loop
- KYC upload, reject and verify gating
- PMMD-02 scrutiny gating
- the voucher-date block
- disbursement → Prized-Paid
- dual custody
- expense routing
- configuration overrides
- the PMMP-03 defect

The following were also exercised manually in the UI:

- create an application → missing-data blockers
- add an FD security
- upload KYC → submit
- Checker reject → return → Maker re-upload → resubmit → verify → L1 approval queue
- the L5 deviation approval gate on the MORT-3 case → approval
- L1 approval → Disbursement:
  - voucher date ≠ remittance date is blocked
  - with matching dates, disbursement succeeds
- expense waiver approval by the Zonal Manager
- dashboard Excel export

Every PM page and workspace tab, and all 44 pre-existing pages, were loaded and checked for script errors. The one pre-existing error, a missing `switchTab` in `recommending-authority.html`, was fixed.

### Not covered

- Real file storage: uploads record only the file name and size, in localStorage.
- Server-side enforcement: this is a static prototype, so role checks run in the browser.
- Actual PDF generation: forms are printed or saved through the browser's print dialog.

## Ambiguities and conflicts

There are 23 items, AMB-01 to AMB-23. The full text is in `pm-gap-analysis.html` and `PM_POLICY.ambiguities`. The main ones:

- **AMB-01:** the ZIP file "PMMP-03" actually contains the PMMP-02 template. PMMP-03 is not generated.
- **AMB-02:** the Group-company deposit is accepted in POL but described as "abandoned" in PMMD-02. Held pending clarification.
- **AMB-03:** PRL is "Secured" in POL but "Liquid" in DOA.
- **AMB-08, AMB-09:** no DOA authority is defined for a non-approved mortgage category or for the voucher-date exception.
- **AMB-10, AMB-11:** L7 has no secured limit, and the DOA column for mixed security is not defined.
- **AMB-12:** it is not stated whether negative-scoring additional sureties are cumulative.
- **AMB-15:** the PMGP-01 pledge card is not in the ZIP and is recorded by manual confirmation.
- **AMB-21:** branch-class boundaries at ₹3 / 5 / 10 crore.
- **AMB-23:** the DOA is a proposal, not an approved policy.
