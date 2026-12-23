# SalaryAll — Nepal-Focused Salary & Payroll Management System

**Academic Project:** BCA Semester II  
**Target Organizations:** Medium-sized companies in Nepal (~50–200 employees)

## 1. Problem Statement
Many small and medium-sized companies in Nepal still manage employee salaries using disconnected spreadsheets. Manual calculations frequently cause errors in progressive Income Tax (TDS), Social Security Fund (SSF 11% + 20%), Employees Provident Fund (EPF 10% + 10%), Citizen Investment Trust (CIT), Dashain festival bonuses, unpaid leave deductions (LOP), and salary advances (Peski). Spreadsheets also lack role-based privacy, Bikram Sambat (BS) fiscal year tracking, and proper audit trails.

## 2. Objectives
- Provide a unified, desktop-capable payroll system with strict **Admin** and **Employee** role separation.
- Support Nepal-specific requirements: NPR currency, BS & AD date formats, Nepal fiscal year, PAN, IRD progressive TDS slabs (single/married), SSF, EPF, CIT, Dashain bonus, overtime, and Peski recovery.
- Keep tax and statutory rules **effective-dated and configurable** rather than permanently hardcoded.
- Offer **bilingual English and Nepali (`नेपाली`)** interface labels.
- Enforce **strict parameterized SQLite 3 queries** with **no ORM**.

## 3. Technology Stack
- **Desktop Wrapper:** Electron (`desktop/main.js`, `desktop/preload.js`)
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, Lucide Icons, Poppins typography
- **Backend:** Node.js, Express, Zod input validation, bcryptjs password hashing, JSON Web Tokens (JWT), express-rate-limit, PDFKit (PDF payslips)
- **Database:** SQLite 3 via `sql.js` (`backend/data/salaryall.db`) with `PRAGMA foreign_keys = ON` and native parameterized queries (no ORM)

## 4. Existing Architecture & Key Modules
- `backend/config/db.js` — SQLite initialization, additive migrations, ACID transaction wrapper
- `backend/database/schema.sql` — 23 normalized relational tables
- `backend/database/seed.sql` — Default departments, designations, leave types, company profile, salary components, and effective-dated Nepal IRD tax slabs
- `backend/controllers/` — `authController.js`, `employeeController.js`, `attendanceLeaveController.js`, `orgController.js`, `payrollController.js`
- `backend/models/` — Parameterized SQL data access layer (`authModel.js`, `employeeModel.js`, `attendanceLeaveModel.js`, `orgModel.js`, `payrollModel.js`)
- `backend/services/` — `payrollService.js` (Nepal calculation engine), `nepaliCalendar.js`, `pdfService.js`, `auditService.js`
- `frontend/src/context/` — `AuthContext.tsx`, `LanguageContext.tsx`, `UpdateContext.tsx`
- `frontend/src/pages/` — `LoginPage.tsx`, `AdminDashboardPage.tsx`, `AdminEmployeesPage.tsx`, `AdminAttendanceLeavesPage.tsx`, `AdminPayrollPage.tsx`, `AdminPayslipsReportsPage.tsx`, `AdminOrgPage.tsx`, `EmployeePortalPage.tsx`

## 5. Authentication & Role Verification Workflow
1. User opens the common login screen (`LoginPage.tsx`).
2. User chooses **Admin** or **Employee**.
3. User enters **Email or Employee ID** (e.g., `EMP-001`) and Password.
4. Backend (`POST /api/auth/login`) looks up the user via `WHERE LOWER(u.email) = ? OR UPPER(e.employee_code) = ?`.
5. Backend verifies the password hash with `bcryptjs`.
6. Backend checks that the user's actual database `role` matches `selectedRole`:
   - Matching role → issues JWT containing `{ userId, email, role, employeeId }` and logs `USER_LOGIN`.
   - Mismatched role → returns HTTP `403`, logs `LOGIN_ROLE_MISMATCH`, and instructs the user to switch tabs.
7. Frontend routes Admin users to the Admin Dashboard and Employee users to the Employee Portal.
8. Forgot password submits to `POST /api/auth/forgot-password`, logs the request in `password_reset_requests` without revealing whether an account exists, and allows Admins to reset passwords via `PATCH /api/employees/:id/reset-password`.

## 6. Database Enhancements (23 Tables)
Preserved all 18 original tables and added 5 additive tables plus effective-dated columns:
- **`companies`** — Normalized company profile, PAN, SSF code, fiscal year, currency (`NPR`), language (`en`/`ne`), and date format (`BS`/`AD`/`BOTH`).
- **`salary_components`** — Catalog of configurable earnings, deductions, and employer contributions.
- **`payroll_details`** — Itemized line items linked to each `payroll` record (Basic, Allowances, Overtime, Bonuses, TDS, SSF/EPF Employee & Employer, CIT, LOP, Peski, Other Deductions).
- **`tax_rules`** — Effective-dated Nepal income tax rules (`fiscal_year`, `effective_from`, `effective_to`, marital status, rate).
- **`password_reset_requests`** — Institutional password reset request tracking without SMTP.
- Added columns to `tax_slabs` (`fiscal_year`, `effective_from`, `effective_to`) and `payroll_settings` (`language`, `date_format`).

## 7. API Endpoints Summary
- **Auth:** `GET /api/auth/setup-status`, `POST /api/auth/bootstrap-admin`, `POST /api/auth/login`, `POST /api/auth/forgot-password`, `GET /api/auth/me`, `PUT /api/auth/change-password`
- **Organization & Settings:** `GET /api/companies/current`, `GET/PUT /api/settings`, `GET/POST/DELETE /api/departments`, `GET/POST /api/designations`, `GET/POST/PUT/DELETE /api/tax-slabs`, `GET /api/password-reset-requests`, `GET /api/audit-logs`
- **Employees & Salary:** `GET/POST /api/employees`, `GET/PUT /api/employees/:id`, `PATCH /api/employees/:id/status`, `PATCH /api/employees/:id/reset-password`, `GET/POST /api/salary-structures`, `GET /api/salary-components`
- **Attendance & Leave:** `GET/POST /api/attendance`, `GET /api/leaves/meta`, `GET/POST /api/leaves`, `PATCH /api/leaves/:id/review`, `PATCH /api/leaves/:id/cancel`
- **Payroll, Payments & Reports:** `GET /api/payroll`, `GET /api/payroll/:id/details`, `POST /api/payroll/generate`, `PUT /api/payroll/:id/adjust`, `PATCH /api/payroll/finalize`, `GET/POST /api/payments`, `GET /api/payslips`, `GET /api/payslips/:id`, `GET /api/payslips/:id/pdf`, `GET /api/payslips/bulk/pdf`, `GET /api/reports/dashboard`, `GET /api/reports/payroll.csv`

## 8. Final Report & Presentation Slide Outline
- **Report Chapters:** (1) Introduction & Problem Statement, (2) Literature Review & Nepal Payroll Compliance, (3) System Analysis & Feasibility, (4) Architecture & Database Design (ER + Schema), (5) Implementation & Security Controls, (6) Testing & Results, (7) Conclusion & Future Scope.
- **Suggested Slide Deck (10 Slides):** Title → Problem Statement → Objectives → Tech Stack → System Architecture → ER Diagram → Nepal Payroll Rules (SSF/EPF/CIT/TDS) → Admin & Employee Portal Walkthrough → Security & RBAC Testing → Conclusion & Q&A.
