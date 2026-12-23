-- SQLite Seed Data for SalaryPayroll Management System (Nepal Compliance Ready)

INSERT OR IGNORE INTO departments (name, description) VALUES
  ('Engineering', 'Software architecture, platform engineering, and infrastructure'),
  ('Product', 'Product management, UX research, and interface design'),
  ('Finance', 'Corporate accounting, treasury, and IRD/SSF payroll compliance'),
  ('People Operations', 'Talent acquisition, employee relations, and HR operations'),
  ('Operations', 'Business logistics, facilities, and vendor governance');

INSERT OR IGNORE INTO designations (title, level_order) VALUES
  ('Junior Associate', 1),
  ('Software Engineer', 2),
  ('Senior Engineer', 3),
  ('Staff Engineer', 4),
  ('Product Designer', 3),
  ('Financial Controller', 4),
  ('HR Manager', 3),
  ('Operations Lead', 3);

INSERT OR IGNORE INTO leave_types (name, default_days_per_year, is_paid) VALUES
  ('Annual Leave', 18, 1),
  ('Sick Leave', 12, 1),
  ('Casual Leave', 6, 1),
  ('Unpaid Leave', 30, 0);

INSERT OR IGNORE INTO payroll_settings (id) VALUES (1);

INSERT OR IGNORE INTO companies (id, name, pan_number, ssf_code, fiscal_year, currency_code, language, date_format)
SELECT 1, company_name, company_pan, company_ssf_code, fiscal_year, 'NPR', language, date_format
FROM payroll_settings
WHERE id = 1;

INSERT OR IGNORE INTO salary_components (code, name, component_type, calculation_mode, default_value, is_statutory, is_active) VALUES
  ('BASIC', 'Basic Salary', 'earning', 'fixed', 0.00, 1, 1),
  ('HOUSING', 'Housing Allowance', 'earning', 'fixed', 5000.00, 0, 1),
  ('TRANSPORT', 'Transport Allowance', 'earning', 'fixed', 2500.00, 0, 1),
  ('MEDICAL', 'Medical Allowance', 'earning', 'fixed', 1500.00, 0, 1),
  ('OTHER_ALLOW', 'Other Allowances', 'earning', 'fixed', 0.00, 0, 1),
  ('OVERTIME', 'Overtime Pay (1.5x)', 'earning', 'formula', 1.50, 0, 1),
  ('DASHAIN', 'Dashain Festival Allowance', 'earning', 'percentage_basic', 100.00, 0, 1),
  ('TDS', 'Income Tax (TDS)', 'deduction', 'formula', 0.00, 1, 1),
  ('SSF_EMP', 'SSF Employee Contribution', 'deduction', 'percentage_basic', 11.00, 1, 1),
  ('SSF_ER', 'SSF Employer Contribution', 'employer_contribution', 'percentage_basic', 20.00, 1, 1),
  ('EPF_EMP', 'EPF Employee Contribution', 'deduction', 'percentage_basic', 10.00, 1, 1),
  ('EPF_ER', 'EPF Employer Contribution', 'employer_contribution', 'percentage_basic', 10.00, 1, 1),
  ('CIT', 'Citizen Investment Trust (CIT)', 'deduction', 'fixed', 0.00, 0, 1),
  ('LOP', 'Unpaid Leave Deduction (LOP)', 'deduction', 'formula', 0.00, 0, 1),
  ('ADVANCE', 'Salary Advance (Peski) Recovery', 'deduction', 'fixed', 0.00, 0, 1),
  ('OTHER_DED', 'Other Deductions', 'deduction', 'fixed', 0.00, 0, 1);

-- Nepal IRD Progressive Annual TDS Slabs — FY 2083/84 (Stored by Fiscal Year)
-- First NPR 10 lakh: 1% (0% for SSF contributors)
-- Next NPR 5 lakh (10L–15L): 10%
-- Next NPR 10 lakh (15L–25L): 20%
-- Next NPR 15 lakh (25L–40L): 27%
-- Above NPR 40 lakh: 29%
INSERT OR IGNORE INTO tax_slabs (slab_name, marital_status, min_annual_income, max_annual_income, tax_rate_percent, fiscal_year, effective_from, effective_to, is_active) VALUES
  ('FY 2083/84 · Single · First 10 Lakh (1% / 0% SSF)', 'single', 0.00, 1000000.00, 1.00, '2083/84', '2026-07-17', NULL, 1),
  ('FY 2083/84 · Single · Next 5 Lakh (10%)', 'single', 1000000.01, 1500000.00, 10.00, '2083/84', '2026-07-17', NULL, 1),
  ('FY 2083/84 · Single · Next 10 Lakh (20%)', 'single', 1500000.01, 2500000.00, 20.00, '2083/84', '2026-07-17', NULL, 1),
  ('FY 2083/84 · Single · Next 15 Lakh (27%)', 'single', 2500000.01, 4000000.00, 27.00, '2083/84', '2026-07-17', NULL, 1),
  ('FY 2083/84 · Single · Above 40 Lakh (29%)', 'single', 4000000.01, NULL, 29.00, '2083/84', '2026-07-17', NULL, 1),
  ('FY 2083/84 · Married · First 10 Lakh (1% / 0% SSF)', 'married', 0.00, 1000000.00, 1.00, '2083/84', '2026-07-17', NULL, 1),
  ('FY 2083/84 · Married · Next 5 Lakh (10%)', 'married', 1000000.01, 1500000.00, 10.00, '2083/84', '2026-07-17', NULL, 1),
  ('FY 2083/84 · Married · Next 10 Lakh (20%)', 'married', 1500000.01, 2500000.00, 20.00, '2083/84', '2026-07-17', NULL, 1),
  ('FY 2083/84 · Married · Next 15 Lakh (27%)', 'married', 2500000.01, 4000000.00, 27.00, '2083/84', '2026-07-17', NULL, 1),
  ('FY 2083/84 · Married · Above 40 Lakh (29%)', 'married', 4000000.01, NULL, 29.00, '2083/84', '2026-07-17', NULL, 1);

INSERT OR IGNORE INTO tax_rules (
  rule_code, rule_name, marital_status, fiscal_year, effective_from, effective_to,
  min_annual_income, max_annual_income, tax_rate_percent, is_active
)
SELECT
  'SLAB-' || id, slab_name, marital_status, fiscal_year, effective_from, effective_to,
  min_annual_income, max_annual_income, tax_rate_percent, is_active
FROM tax_slabs;

