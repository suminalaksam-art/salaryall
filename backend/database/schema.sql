-- SalaryAll: Complete SQLite 3 Database Schema (16 Tables)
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
  bank_name TEXT NULL,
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
  remarks TEXT NULL,
  UNIQUE (employee_id, attendance_date),
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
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
  provident_fund_percent DECIMAL(5, 2) NOT NULL DEFAULT 5.00,
  effective_from TEXT NOT NULL,
  is_current INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
);

-- 10. tax_slabs
CREATE TABLE IF NOT EXISTS tax_slabs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slab_name TEXT NOT NULL UNIQUE,
  min_annual_income DECIMAL(12, 2) NOT NULL,
  max_annual_income DECIMAL(12, 2) NULL,
  tax_rate_percent DECIMAL(5, 2) NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1
);

-- 11. payroll
CREATE TABLE IF NOT EXISTS payroll (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id INTEGER NOT NULL,
  pay_month INTEGER NOT NULL,
  pay_year INTEGER NOT NULL,
  working_days INTEGER NOT NULL DEFAULT 22,
  unpaid_leave_days DECIMAL(5, 2) NOT NULL DEFAULT 0.00,
  basic_salary DECIMAL(12, 2) NOT NULL,
  total_allowances DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  overtime_pay DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  total_bonuses DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  gross_salary DECIMAL(12, 2) NOT NULL,
  tax_deduction DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  unpaid_leave_deduction DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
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
  payment_method TEXT NOT NULL DEFAULT 'bank_transfer' CHECK (payment_method IN ('bank_transfer', 'cheque', 'cash')),
  transaction_reference TEXT NOT NULL,
  payment_date TEXT NOT NULL,
  paid_by INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (payroll_id) REFERENCES payroll(id) ON DELETE RESTRICT,
  FOREIGN KEY (paid_by) REFERENCES users(id) ON DELETE RESTRICT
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
