-- SalaryAll: Complete SQLite 3 Database Schema (23 Tables)
-- Monetary precision: DECIMAL(12, 2) | Foreign keys enforced via PRAGMA foreign_keys = ON

-- 1. departments
CREATE TABLE IF NOT EXISTS departments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  description TEXT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 2. designations
CREATE TABLE IF NOT EXISTS designations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL UNIQUE,
  level_order INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 3. users
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'employee' CHECK (role IN ('admin', 'employee')),
  is_active INTEGER NOT NULL DEFAULT 1,
  last_login TEXT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 4. employees
CREATE TABLE IF NOT EXISTS employees (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL UNIQUE,
  employee_code TEXT NOT NULL UNIQUE,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  phone TEXT NULL,
  address TEXT NULL,
  date_of_birth TEXT NULL,
  hire_date TEXT NOT NULL,
  department_id INTEGER NOT NULL,
  designation_id INTEGER NOT NULL,
  employment_status TEXT NOT NULL DEFAULT 'active' CHECK (employment_status IN ('active', 'on_leave', 'terminated')),
  marital_status TEXT NOT NULL DEFAULT 'single' CHECK (marital_status IN ('single', 'married')),
  pan_number TEXT NULL,
  ssf_number TEXT NULL,
  epf_number TEXT NULL,
  cit_number TEXT NULL,
  enroll_ssf INTEGER NOT NULL DEFAULT 1,
  enroll_epf INTEGER NOT NULL DEFAULT 0,
  cit_monthly_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  bank_name TEXT NULL,
  bank_branch TEXT NULL,
  bank_account_number TEXT NULL,
  tax_id_number TEXT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT,
  FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE RESTRICT,
  FOREIGN KEY (designation_id) REFERENCES designations(id) ON DELETE RESTRICT
);

-- 5. leave_types
CREATE TABLE IF NOT EXISTS leave_types (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  default_days_per_year INTEGER NOT NULL DEFAULT 12,
  is_paid INTEGER NOT NULL DEFAULT 1
);

-- 6. leave_balances
CREATE TABLE IF NOT EXISTS leave_balances (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id INTEGER NOT NULL,
  leave_type_id INTEGER NOT NULL,
  leave_year INTEGER NOT NULL,
  allocated_days DECIMAL(5, 2) NOT NULL DEFAULT 0.00,
  used_days DECIMAL(5, 2) NOT NULL DEFAULT 0.00,
  UNIQUE (employee_id, leave_type_id, leave_year),
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
  FOREIGN KEY (leave_type_id) REFERENCES leave_types(id) ON DELETE RESTRICT
);

-- 7. leave_requests
CREATE TABLE IF NOT EXISTS leave_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id INTEGER NOT NULL,
  leave_type_id INTEGER NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  total_days DECIMAL(5, 2) NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled')),
  reviewed_by INTEGER NULL,
  reviewed_at TEXT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
  FOREIGN KEY (leave_type_id) REFERENCES leave_types(id) ON DELETE RESTRICT,
  FOREIGN KEY (reviewed_by) REFERENCES users(id) ON DELETE SET NULL
);

-- 8. attendance
CREATE TABLE IF NOT EXISTS attendance (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id INTEGER NOT NULL,
  attendance_date TEXT NOT NULL,
  check_in TEXT NULL,
  check_out TEXT NULL,
  status TEXT NOT NULL DEFAULT 'present' CHECK (status IN ('present', 'absent', 'half_day', 'late', 'holiday', 'on_leave')),
  overtime_hours DECIMAL(5, 2) NOT NULL DEFAULT 0.00,
  overtime_status TEXT NOT NULL DEFAULT 'none' CHECK (overtime_status IN ('none', 'pending', 'approved', 'rejected')),
  overtime_approved_by INTEGER NULL,
  overtime_approved_at TEXT NULL,
  overtime_remarks TEXT NULL,
  overtime_payroll_id INTEGER NULL,
  remarks TEXT NULL,
  UNIQUE (employee_id, attendance_date),
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
  FOREIGN KEY (overtime_approved_by) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (overtime_payroll_id) REFERENCES payroll(id) ON DELETE SET NULL
);

-- 9. salary_structures
CREATE TABLE IF NOT EXISTS salary_structures (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id INTEGER NOT NULL,
  basic_salary DECIMAL(12, 2) NOT NULL,
  housing_allowance DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  transport_allowance DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  medical_allowance DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  other_allowances DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  provident_fund_percent DECIMAL(5, 2) NOT NULL DEFAULT 10.00,
  effective_from TEXT NOT NULL,
  is_current INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
);

-- 10. tax_slabs
CREATE TABLE IF NOT EXISTS tax_slabs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slab_name TEXT NOT NULL UNIQUE,
  marital_status TEXT NOT NULL DEFAULT 'single' CHECK (marital_status IN ('single', 'married')),
  min_annual_income DECIMAL(12, 2) NOT NULL,
  max_annual_income DECIMAL(12, 2) NULL,
  tax_rate_percent DECIMAL(5, 2) NOT NULL,
  fiscal_year TEXT NOT NULL DEFAULT '2083/84',
  effective_from TEXT NOT NULL DEFAULT '2026-07-17',
  effective_to TEXT NULL,
  is_active INTEGER NOT NULL DEFAULT 1
);

-- 11. payroll
CREATE TABLE IF NOT EXISTS payroll (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id INTEGER NOT NULL,
  pay_month INTEGER NOT NULL,
  pay_year INTEGER NOT NULL,
  bs_year INTEGER NULL,
  bs_month INTEGER NULL,
  working_days INTEGER NOT NULL DEFAULT 26,
  unpaid_leave_days DECIMAL(5, 2) NOT NULL DEFAULT 0.00,
  basic_salary DECIMAL(12, 2) NOT NULL,
  total_allowances DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  overtime_hours DECIMAL(5, 2) NOT NULL DEFAULT 0.00,
  overtime_hourly_rate DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  overtime_multiplier DECIMAL(4, 2) NOT NULL DEFAULT 1.50,
  overtime_pay DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  total_bonuses DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  gross_salary DECIMAL(12, 2) NOT NULL,
  tax_deduction DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  unpaid_leave_deduction DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  ssf_employee DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  ssf_employer DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  epf_employee DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  epf_employer DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  cit_deduction DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  advance_deduction DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  other_deductions DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  net_salary DECIMAL(12, 2) NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'finalized', 'paid')),
  generated_by INTEGER NOT NULL,
  finalized_at TEXT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (employee_id, pay_month, pay_year),
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE RESTRICT,
  FOREIGN KEY (generated_by) REFERENCES users(id) ON DELETE RESTRICT
);

-- 12. bonuses
CREATE TABLE IF NOT EXISTS bonuses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id INTEGER NOT NULL,
  payroll_id INTEGER NULL,
  title TEXT NOT NULL,
  amount DECIMAL(12, 2) NOT NULL,
  bonus_date TEXT NOT NULL,
  remarks TEXT NULL,
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
  FOREIGN KEY (payroll_id) REFERENCES payroll(id) ON DELETE SET NULL
);

-- 13. deductions
CREATE TABLE IF NOT EXISTS deductions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id INTEGER NOT NULL,
  payroll_id INTEGER NULL,
  title TEXT NOT NULL,
  amount DECIMAL(12, 2) NOT NULL,
  deduction_date TEXT NOT NULL,
  remarks TEXT NULL,
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
  FOREIGN KEY (payroll_id) REFERENCES payroll(id) ON DELETE SET NULL
);

-- 14. payments
CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  payroll_id INTEGER NOT NULL,
  amount_paid DECIMAL(12, 2) NOT NULL,
  payment_method TEXT NOT NULL DEFAULT 'bank_transfer' CHECK (payment_method IN ('bank_transfer', 'cheque', 'cash', 'esewa')),
  transaction_reference TEXT NOT NULL,
  payment_date TEXT NOT NULL,
  paid_by INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (payroll_id) REFERENCES payroll(id) ON DELETE RESTRICT,
  FOREIGN KEY (paid_by) REFERENCES users(id) ON DELETE RESTRICT
);

-- 14b. esewa_transactions (eSewa ePay v2 initiation & verification audit trail)
CREATE TABLE IF NOT EXISTS esewa_transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  payroll_id INTEGER NOT NULL,
  transaction_uuid TEXT NOT NULL UNIQUE,
  product_code TEXT NOT NULL,
  expected_amount DECIMAL(12, 2) NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'complete', 'failed', 'cancelled', 'verification_failed')),
  ref_id TEXT NULL,
  esewa_status TEXT NULL,
  raw_response TEXT NULL,
  initiated_by INTEGER NOT NULL,
  payment_id INTEGER NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (payroll_id) REFERENCES payroll(id) ON DELETE RESTRICT,
  FOREIGN KEY (initiated_by) REFERENCES users(id) ON DELETE RESTRICT,
  FOREIGN KEY (payment_id) REFERENCES payments(id) ON DELETE SET NULL
);

-- 14c. disbursement_batches (Bulk salary disbursement batch summaries)
CREATE TABLE IF NOT EXISTS disbursement_batches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  batch_reference TEXT NOT NULL UNIQUE,
  payment_method TEXT NOT NULL DEFAULT 'bank_transfer' CHECK (payment_method IN ('bank_transfer', 'cheque', 'cash', 'esewa')),
  provider_name TEXT NOT NULL,
  mode TEXT NOT NULL DEFAULT 'simulated' CHECK (mode IN ('simulated', 'live')),
  total_employees INTEGER NOT NULL DEFAULT 0,
  total_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  success_count INTEGER NOT NULL DEFAULT 0,
  failed_count INTEGER NOT NULL DEFAULT 0,
  cancelled_count INTEGER NOT NULL DEFAULT 0,
  processing_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'processing' CHECK (status IN ('processing', 'completed', 'partial', 'failed', 'cancelled')),
  initiated_by INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (initiated_by) REFERENCES users(id) ON DELETE RESTRICT
);

-- 14d. disbursements (Per-attempt salary disbursement ledger & audit history)
CREATE TABLE IF NOT EXISTS disbursements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  batch_id INTEGER NULL,
  payroll_id INTEGER NOT NULL,
  employee_id INTEGER NOT NULL,
  payment_id INTEGER NULL,
  amount DECIMAL(12, 2) NOT NULL,
  payment_method TEXT NOT NULL DEFAULT 'bank_transfer' CHECK (payment_method IN ('bank_transfer', 'cheque', 'cash', 'esewa')),
  provider_name TEXT NOT NULL,
  mode TEXT NOT NULL DEFAULT 'simulated' CHECK (mode IN ('simulated', 'live')),
  bank_name TEXT NULL,
  bank_branch TEXT NULL,
  bank_account_masked TEXT NULL,
  bank_details_ref TEXT NULL,
  transaction_reference TEXT NOT NULL UNIQUE,
  provider_reference TEXT NULL,
  payment_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'processing' CHECK (status IN ('finalized', 'processing', 'paid', 'failed', 'cancelled')),
  failure_reason TEXT NULL,
  retry_of_id INTEGER NULL,
  attempt_number INTEGER NOT NULL DEFAULT 1,
  raw_response TEXT NULL,
  initiated_by INTEGER NOT NULL,
  settled_at TEXT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (batch_id) REFERENCES disbursement_batches(id) ON DELETE SET NULL,
  FOREIGN KEY (payroll_id) REFERENCES payroll(id) ON DELETE RESTRICT,
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE RESTRICT,
  FOREIGN KEY (payment_id) REFERENCES payments(id) ON DELETE SET NULL,
  FOREIGN KEY (retry_of_id) REFERENCES disbursements(id) ON DELETE SET NULL,
  FOREIGN KEY (initiated_by) REFERENCES users(id) ON DELETE RESTRICT
);

-- 15. payslips
CREATE TABLE IF NOT EXISTS payslips (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  payroll_id INTEGER NOT NULL UNIQUE,
  payslip_number TEXT NOT NULL UNIQUE,
  pdf_file_path TEXT NULL,
  generated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (payroll_id) REFERENCES payroll(id) ON DELETE CASCADE
);

-- 16. audit_logs
CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NULL,
  action TEXT NOT NULL,
  entity_name TEXT NOT NULL,
  entity_id INTEGER NULL,
  details TEXT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
);

-- 17. payroll_settings (Nepal Fiscal Year, BS Calendar, SSF/EPF/CIT, Dashain Bonus, Bank Format)
CREATE TABLE IF NOT EXISTS payroll_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  company_name TEXT NOT NULL DEFAULT 'SalaryPayroll Nepal Pvt. Ltd.',
  company_pan TEXT NOT NULL DEFAULT '601234567',
  company_ssf_code TEXT NOT NULL DEFAULT 'SSF-NP-00142',
  fiscal_year TEXT NOT NULL DEFAULT '2083/84',
  calendar_mode TEXT NOT NULL DEFAULT 'BS' CHECK (calendar_mode IN ('BS', 'AD')),
  current_bs_year INTEGER NOT NULL DEFAULT 2083,
  current_bs_month INTEGER NOT NULL DEFAULT 8,
  working_days_per_month INTEGER NOT NULL DEFAULT 26,
  overtime_multiplier DECIMAL(4, 2) NOT NULL DEFAULT 1.50,
  ssf_employee_percent DECIMAL(5, 2) NOT NULL DEFAULT 11.00,
  ssf_employer_percent DECIMAL(5, 2) NOT NULL DEFAULT 20.00,
  epf_employee_percent DECIMAL(5, 2) NOT NULL DEFAULT 10.00,
  epf_employer_percent DECIMAL(5, 2) NOT NULL DEFAULT 10.00,
  cit_max_annual_limit DECIMAL(12, 2) NOT NULL DEFAULT 300000.00,
  dashain_bonus_enabled INTEGER NOT NULL DEFAULT 1,
  dashain_bonus_month_bs INTEGER NOT NULL DEFAULT 6,
  dashain_bonus_multiplier DECIMAL(4, 2) NOT NULL DEFAULT 1.00,
  default_allowance_housing DECIMAL(12, 2) NOT NULL DEFAULT 5000.00,
  default_allowance_transport DECIMAL(12, 2) NOT NULL DEFAULT 2500.00,
  default_allowance_medical DECIMAL(12, 2) NOT NULL DEFAULT 1500.00,
  default_bank_format TEXT NOT NULL DEFAULT 'Nepal SBI',
  language TEXT NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'ne')),
  date_format TEXT NOT NULL DEFAULT 'BOTH' CHECK (date_format IN ('BS', 'AD', 'BOTH')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 18. salary_advances (Peski & Staff Loans)
CREATE TABLE IF NOT EXISTS salary_advances (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  advance_type TEXT NOT NULL DEFAULT 'peski' CHECK (advance_type IN ('peski', 'loan')),
  total_amount DECIMAL(12, 2) NOT NULL,
  monthly_installment DECIMAL(12, 2) NOT NULL,
  remaining_balance DECIMAL(12, 2) NOT NULL,
  issue_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'settled', 'paused')),
  remarks TEXT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
);

-- 19. companies (Company Profile & Regional Settings)
CREATE TABLE IF NOT EXISTS companies (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  name TEXT NOT NULL DEFAULT 'SalaryAll Nepal Pvt. Ltd.',
  pan_number TEXT NOT NULL DEFAULT '601234567',
  ssf_code TEXT NOT NULL DEFAULT 'SSF-NP-00142',
  address TEXT NULL DEFAULT 'Kathmandu, Nepal',
  phone TEXT NULL,
  email TEXT NULL,
  fiscal_year TEXT NOT NULL DEFAULT '2083/84',
  currency_code TEXT NOT NULL DEFAULT 'NPR',
  language TEXT NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'ne')),
  date_format TEXT NOT NULL DEFAULT 'BOTH' CHECK (date_format IN ('BS', 'AD', 'BOTH')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 20. salary_components (Configurable Earnings & Deductions Catalog)
CREATE TABLE IF NOT EXISTS salary_components (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  component_type TEXT NOT NULL CHECK (component_type IN ('earning', 'deduction', 'employer_contribution')),
  calculation_mode TEXT NOT NULL DEFAULT 'fixed' CHECK (calculation_mode IN ('fixed', 'percentage_basic', 'formula')),
  default_value DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  is_statutory INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 21. payroll_details (Itemized Earnings, Deductions & Employer Contribution Lines)
CREATE TABLE IF NOT EXISTS payroll_details (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  payroll_id INTEGER NOT NULL,
  component_code TEXT NOT NULL,
  component_name TEXT NOT NULL,
  component_type TEXT NOT NULL CHECK (component_type IN ('earning', 'deduction', 'employer_contribution')),
  amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  remarks TEXT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (payroll_id) REFERENCES payroll(id) ON DELETE CASCADE
);

-- 22. tax_rules (Effective-Dated Nepal Income Tax & Statutory Rules)
CREATE TABLE IF NOT EXISTS tax_rules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  rule_code TEXT NOT NULL UNIQUE,
  rule_name TEXT NOT NULL,
  marital_status TEXT NOT NULL DEFAULT 'single' CHECK (marital_status IN ('single', 'married')),
  fiscal_year TEXT NOT NULL DEFAULT '2083/84',
  effective_from TEXT NOT NULL DEFAULT '2025-07-16',
  effective_to TEXT NULL,
  min_annual_income DECIMAL(12, 2) NOT NULL,
  max_annual_income DECIMAL(12, 2) NULL,
  tax_rate_percent DECIMAL(5, 2) NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 23. password_reset_requests (Institutional Password Reset Workflow without SMTP)
CREATE TABLE IF NOT EXISTS password_reset_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  identifier TEXT NOT NULL,
  user_id INTEGER NULL,
  selected_role TEXT NULL CHECK (selected_role IN ('admin', 'employee')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'resolved', 'dismissed')),
  requested_at TEXT NOT NULL DEFAULT (datetime('now')),
  resolved_by INTEGER NULL,
  resolved_at TEXT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (resolved_by) REFERENCES users(id) ON DELETE SET NULL
);

-- 24. notifications (Real Admin-Employee Sync Alerts & Announcements)
CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NULL,
  target_role TEXT NULL CHECK (target_role IN ('admin', 'employee', 'all')),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'general' CHECK (category IN ('leave', 'salary', 'payslip', 'payment', 'profile', 'attendance', 'general')),
  entity_type TEXT NULL,
  entity_id INTEGER NULL,
  is_read INTEGER NOT NULL DEFAULT 0,
  created_by INTEGER NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON notifications (user_id, is_read);
CREATE INDEX IF NOT EXISTS idx_notifications_target_role ON notifications (target_role, is_read);
CREATE INDEX IF NOT EXISTS idx_leave_requests_emp_status ON leave_requests (employee_id, status);
CREATE INDEX IF NOT EXISTS idx_attendance_emp_date ON attendance (employee_id, attendance_date);
CREATE INDEX IF NOT EXISTS idx_payroll_emp_period ON payroll (employee_id, pay_year, pay_month);
CREATE INDEX IF NOT EXISTS idx_esewa_tx_payroll ON esewa_transactions (payroll_id, status);
CREATE INDEX IF NOT EXISTS idx_esewa_tx_uuid ON esewa_transactions (transaction_uuid);
