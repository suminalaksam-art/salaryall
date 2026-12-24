# SalaryAll — Desktop Salary & Payroll Management System

Full-stack desktop payroll management system built with **Electron.js, React (Vite), Tailwind CSS, Node.js, Express.js, and SQLite (`sql.js`, 100% raw parameterized SQL)**, including **eSewa ePay v2 TEST MODE** salary disbursement, an automated **GitHub Actions + Electron Builder** release pipeline, and **In-App Auto-Updater (`electron-updater`)**.

## Architecture

- `backend/` — Express REST API with raw parameterized SQLite (`sql.js`) models, `bcrypt` (`bcryptjs`) hashing, JWT RBAC (`admin` / `employee`), IDOR protection, SQLite ACID transactions (`BEGIN IMMEDIATE`), progressive `tax_slabs`, Loss-of-Pay (LOP) calculation, `PDFKit` payslip PDF streaming, `esewa_transactions` verification trail, and `audit_logs`.
- `backend/database/` — `schema.sql` (25-table SQLite schema with `DECIMAL(12,2)` and foreign keys) and `seed.sql`. Existing databases are migrated automatically on startup without losing payment records.
- `frontend/` — React + Vite + Tailwind CSS + Recharts desktop UI with Admin & Employee portals, Server Settings modal, Payslip PDF preview modal, eSewa ePay v2 Test Mode disbursement flow, and the In-App Update Center.
- `desktop/` — Electron `main.js`, secure `preload.js` (`contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`), `electron-updater`, native Save As PDF dialog, and `electron-builder` installer configuration.
- `.github/workflows/release.yml` — Automated Windows & Linux installer publishing to GitHub Releases.

## Setup Instructions

### 1. Database (Automatic SQLite Setup)
The server automatically creates and migrates `backend/data/salaryall.db` on startup using `sql.js` — no separate MySQL server is required. Override the path with `SQLITE_DB_PATH` in `.env` if needed.

Existing databases whose `payments` table only allowed `('bank_transfer', 'cheque', 'cash')` are automatically rebuilt during startup to also allow `'esewa'`, preserving all historical payment rows and enforcing one payment per payroll entry.

### 2. Configure eSewa ePay v2 (Test Mode)
Copy `.env.example` to `.env` (gitignored) and add the eSewa sandbox variables on the server:

```env
ESEWA_PRODUCT_CODE=EPAYTEST
ESEWA_SECRET_KEY=<your-esewa-uat-secret-key>
ESEWA_FORM_URL=https://rc-epay.esewa.com.np/api/epay/main/v2/form
ESEWA_STATUS_URL=https://rc-epay.esewa.com.np/api/epay/transaction/status/
# Optional: override when testing behind a custom public URL or tunnel
# ESEWA_CALLBACK_BASE_URL=http://localhost:3000
```

> **Note:** No real money is charged in Test Mode. Keep `ESEWA_SECRET_KEY` strictly on the server in `.env` (never in frontend code or `VITE_*` variables).

### 3. Run Integrated Full-Stack Server (Port 3000)
```bash
npm install
npm run dev
```

### 4. Run Desktop Mode Locally (Backend + Frontend + Electron)
Install dependencies inside `backend/`, `frontend/`, and `desktop/`, then run:
```bash
npx concurrently "npm run backend:dev" "npm run frontend:dev" "npx wait-on http://localhost:5173 && ELECTRON_START_URL=http://localhost:5173 npm run desktop:dev"
```

## Testing eSewa ePay v2 (Test Mode)

1. Sign in as **Admin**, open **Payroll Run**, generate draft payroll for a period, and click **Finalize** so at least one salary is in `finalized` status.
2. Click **Disburse** on a finalized salary row. Bank Transfer, Cheque, and Cash remain available as before.
3. Click **Pay with eSewa (Test Mode)**.
   - The backend (`POST /api/payments/esewa/initiate`) reads the net salary strictly from SQLite (ignoring any amount from the browser), saves a unique `transaction_uuid` in `esewa_transactions`, and signs `total_amount=...,transaction_uuid=...,product_code=...` with HMAC-SHA256 (Base64).
   - eSewa opens in a **new window** so your in-memory login session stays active.
4. **Test a successful payment:** Complete the test login/payment in the eSewa sandbox window using eSewa's official test credentials. eSewa redirects to `/api/payments/esewa/success`, which:
   - Verifies the Base64 response HMAC-SHA256 signature.
   - Matches `transaction_uuid`, `product_code`, and `total_amount` against SQLite.
   - Calls eSewa's Transaction Status API and marks the salary `paid` (method `esewa`) **only** if status is `COMPLETE`.
   - Notifies the main window, which automatically refreshes the Payroll list.
5. **Test a failed or cancelled payment:** Click **Cancel / Back** on the eSewa sandbox page (or hit `/api/payments/esewa/failure?tx=<transaction_uuid>`). The `esewa_transactions` row is recorded as `cancelled` or `failed`, and the salary remains `finalized` (unpaid).
6. **Test double-payment protection:** Attempting to initiate or disburse a salary that is already `paid` (or replaying a completed callback) returns HTTP `409` or an idempotent "Already Verified" message without creating a duplicate row in `payments`.
7. **Test tampered callback protection:** Altering `total_amount` or `signature` in `/api/payments/esewa/success?data=...` rejects the callback with HTTP `400`, logs `ESEWA_SIGNATURE_INVALID` / `ESEWA_AMOUNT_MISMATCH`, and leaves the salary unpaid.

## Automated GitHub Releases (Windows & Linux)
1. Verify `desktop/package.json` `build.publish` points to your GitHub `owner` and `repo`.
2. In your GitHub repository, enable **Settings → Actions → General → Read and write permissions**.
3. Every push to `main`/`master` (and every `v*.*.*` tag push) automatically builds:
   - **Windows**: `.exe` NSIS installer + `latest.yml`
   - **Linux**: `.AppImage` and `.deb` + `latest-linux.yml`
4. Download the installers directly from **GitHub → Releases → Latest** (or from the **Actions** workflow artifacts on any commit). For a versioned release tag:
```bash
git tag v1.0.0
git push origin v1.0.0
```
