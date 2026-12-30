# Attendance & Payroll: Spec and Build Plan

Date: 2026-12-30. Status: demo built; draft for client review.

**Update:** this is now a product for many companies, with the first client as company 1. Section 9 describes that design and the demo, and takes precedence where it differs from earlier sections.

## 1. Purpose
A web app for small companies to record attendance, calculate monthly pay from it, and give an auditor accurate read-only access.

**Working assumption (client to confirm in writing):** the difference between gross and take-home is genuinely deducted and deposited (PF, ESI, etc.). If not, stop and have a CA correct the payroll first.

**Goals**
- Mark a day's attendance quickly, on phone or desktop.
- Calculate gross, deductions and net pay from attendance.
- Produce payslips, registers and proof of payment.

**Not in version 1:** biometric devices, employee logins, automatic bank payments, direct EPFO/ESIC filing.

**Must never happen:** two versions of payroll, or an auditor figure that differs from what was paid.

## 2. Approaches considered
| Approach | Trade-off |
|---|---|
| Buy (Zoho Payroll, greytHR, SalaryBox) | Fastest, vendor maintains it; less control |
| Customise Frappe HR | Many features ready; heavier to host and learn |
| **Custom Next.js app (chosen)** | Fits the exact workflow; we own compliance updates and maintenance |

## 3. Roles
| Data | Admin | Auditor (user login) |
|---|---|---|
| Attendance | Edit | View, assigned months |
| Gross, each deduction, employer contributions, net paid | Edit until locked | View, assigned months |
| Payment and deposit proof | Upload | View, assigned months |
| Corrections to locked payroll | Create | View, assigned months |
| Aadhaar / bank account | Full | Last 4 digits |
| Phone, address, internal notes | Edit | Labelled "Restricted" |
| Users, settings, access log | Manage | No access |

- `/admin/login` and `/login` use one auth system. Every permission is checked on the server.
- Auditor accounts are created by the admin, expire, and cannot change data.
- If a payroll-related item is withheld, the page says so. Payment mismatches cannot be hidden.

## 4. Monthly flow
1. Admin marks attendance: present, absent, half day, paid leave, weekly off, holiday, overtime.
2. App creates a draft payroll and flags missing days.
3. Admin reviews and approves. Approval locks the attendance, rates and results.
4. Admin records salary payments and PF/ESI deposits with reference numbers and proof.
5. App compares payable with paid/deposited and shows any difference to both roles.
6. Later corrections are new, dated entries with a reason. Originals are kept.

## 5. Calculation
- Earned gross = monthly gross x payable days / configured day basis + overtime
- Net payable = earned gross - employee PF - employee ESI - other itemised deductions
- Employer cost = earned gross + employer PF + employer ESI + other employer charges

Employer contributions are shown separately and are not deducted from the worker. "Miscellaneous" is not a valid deduction label: each needs a type and reason, and the CA confirms which are allowed.

**Illustration only:** full attendance, gross Rs 18,000, PF at 12% on Rs 15,000 = Rs 1,800, ESI at 0.75% = Rs 135. Net = **Rs 16,065**.

Rates, ceilings, wage definition, rounding and day basis are settings with effective dates. Nothing goes live until the CA signs off on them.

## 6. Architecture
Browser -> Next.js app (UI + server API) -> PostgreSQL, plus private file storage for proofs.

- TypeScript, Next.js, Prisma, PostgreSQL, Auth.js, Tailwind CSS
- Vitest for calculations, Playwright for login and permission tests
- Payroll engine is a pure module, separate from UI and database
- Money stored as integer paise
- Admin 2FA, login rate limits, encrypted Aadhaar/bank fields, HTTPS, access log
- Daily backups with a tested restore

**Main tables:** User, AuditorAccess, Employee, SalaryStructure, Attendance, StatutoryRate, PayrollRun, PayrollItem, PayrollLine, Payment, StatutoryDeposit, Adjustment, AuditLog.

## 7. Build plan
| # | Build | Done when |
|---|---|---|
| 1 | Project setup, database, both logins, roles, 2FA | Auditor is refused on every admin route and API |
| 2 | Employees and effective-dated salary structures | A raise does not alter past months |
| 3 | Attendance grid, leave, overtime | A full month can be entered and gaps are flagged |
| 4 | Payroll engine and dated rates | Results match CA-approved sample cases |
| 5 | Draft, approve, lock, adjustments | Locked records cannot be edited |
| 6 | Payments, deposits, proof, reconciliation | A mismatch is visible to admin and auditor |
| 7 | Auditor portal, payslips, Excel/PDF registers | Auditor totals equal admin totals; other months are blocked |
| 8 | Backups, security review, deployment, one parallel month | Restore works and the parallel month agrees |

Test cases for step 4: mid-month joining, half days, zero attendance, overtime, mid-month raise, rate change, amounts at each ceiling, and rounding.

## 8. Needed from the client
1. Written confirmation of the assumption in section 1.
2. Number of employees, state, and whether they are monthly or daily paid.
3. Three recent months of attendance and payroll, with personal details removed.
4. Matching PF/ESI challans.
5. CA contact to approve rates, deductions and sample calculations.
6. Leave, overtime, weekly-off and rounding rules.

## 9. Multi-company product and demo
**Approach:** one app and one database for all companies. Rejected: a code copy per client (every fix repeated). A separate deployment from the same code remains possible for a client who insists.

- Every record carries a company ID. PostgreSQL row-level security limits each request to the signed-in user's company.
- Company settings cover name, colour, weekly off, shift hours, and overtime rate. PF/ESI rates and ceilings are set once in the owner panel, by starting month, and are read-only for clients. Client differences go in settings, not in separate code.
- **Not configurable for any client:** the auditor reads the same payroll records as the admin.
- Database rules refuse edits to approved payroll, payments, deposits and locked attendance. Auditor requests run in read-only transactions.

**Demo includes:** two fictional companies, both logins, workers, dated pay changes, attendance and overtime, draft/approve/lock, payments and deposits, reconciliation, payslip PDF, auditor access dates, settings.

**Owner panel:** a separate login at `/owner/login` lists companies with worker counts, adds a company with its admin, pauses or resumes it, and resets passwords. Its database role has no access to workers, attendance or pay. Temporary passwords must be changed at first sign-in. Company admins can add auditors but not other admins.

**Corrections:** the admin corrects an attendance day, overtime or pay rate in an approved month, or cancels a mistaken payment or deposit. Each needs a reason. Pay is recalculated with that month's locked rates. The original, the correction, who made it and when are all kept and shown to the auditor.

**Technical changes from section 6:** plain SQL instead of Prisma, and database sessions instead of Auth.js, because row-level security and the locks live in the database. Plain CSS instead of Tailwind.

**Simplifications to settle with a CA**
- PF is calculated on all earned pay except overtime, up to the ceiling. There is no basic/allowance split, EPS split or EPF admin charge.
- ESI eligibility uses the current pay rate (daily rate x 26), not contribution periods.
- Monthly pay is divided by calendar days.
- Professional tax, TDS, bonus, gratuity and minimum wage checks are not covered.

**Required before any real data**
- CA approval of rules and sample cases, and the client's written confirmation from section 1
- Admin and owner 2FA. (Login limits, random online passwords and HTTPS-only cookies are done; see deploy.md)
- A way to recover overpaid wages, and to add a worker left out of an approved month
- A change log for attendance and settings, proof uploads, database passwords, backups with a tested restore
