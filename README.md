# SalaryAll — Desktop Salary & Payroll Management System

Full-stack desktop payroll management system built with **Electron.js, React (Vite), Tailwind CSS, Node.js, Express.js, and MySQL (`mysql2/promise`, 100% raw parameterized SQL)**, including an automated **GitHub Actions + Electron Builder** release pipeline and **In-App Auto-Updater (`electron-updater`)**.

## Architecture

- `backend/` — Express REST API with raw parameterized `mysql2/promise` SQL models, `bcrypt` (`bcryptjs`) hashing, JWT RBAC (`admin` / `employee`), IDOR protection, MySQL transactions, progressive `tax_slabs`, Loss-of-Pay (LOP) calculation, `PDFKit` payslip PDF streaming, and `audit_logs`.
- `backend/database/` — `schema.sql` (16-table MySQL 8.0 DDL with `DECIMAL(12,2)`) and `seed.sql`.
- `frontend/` — React + Vite + Tailwind CSS + Recharts desktop UI with Admin & Employee portals, Server Settings modal, Payslip PDF preview modal, and the In-App Update Center.
- `desktop/` — Electron `main.js`, secure `preload.js` (`contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`), `electron-updater`, native Save As PDF dialog, and `electron-builder` NSIS installer configuration.
- `.github/workflows/release.yml` — Automated Windows NSIS `.exe` + `latest.yml` publishing to GitHub Releases on `v*.*.*` tags.

## Setup Instructions

### 1. Initialize MySQL Database
```bash
mysql -u root -p < backend/database/schema.sql
mysql -u root -p < backend/database/seed.sql
```
Copy `backend/.env.example` to `backend/.env` and configure `DB_HOST`, `DB_USER`, `DB_PASSWORD`, and `DB_NAME`.
*(When `DB_HOST` is unset in preview mode, the server runs with a transactional in-memory relational store.)*

### 2. Run Integrated Full-Stack Server (Port 3000)
```bash
npm install
npm run dev
```

### 3. Run Desktop Mode Locally (Backend + Frontend + Electron)
Install dependencies inside `backend/`, `frontend/`, and `desktop/`, then run:
```bash
npx concurrently "npm run backend:dev" "npm run frontend:dev" "npx wait-on http://localhost:5173 && ELECTRON_START_URL=http://localhost:5173 npm run desktop:dev"
```

### 4. Automated GitHub Releases (Windows, Linux & macOS After Every Commit)
1. Verify `desktop/package.json` `build.publish` points to your GitHub `owner` and `repo`.
2. In your GitHub repository, enable **Settings → Actions → General → Read and write permissions**.
3. Every push to `main`/`master` (and every `v*.*.*` tag push) automatically builds:
   - **Windows**: `.exe` NSIS installer + `latest.yml`
   - **Linux**: `.AppImage` and `.deb` + `latest-linux.yml`
   - **macOS**: `.dmg` and `.zip` (`x64` & `arm64`) + `latest-mac.yml`
4. Download the installers directly from **GitHub → Releases → Latest** (or from the **Actions** workflow artifacts on any commit). For a versioned release tag:
```bash
git tag v1.0.0
git push origin v1.0.0
```
