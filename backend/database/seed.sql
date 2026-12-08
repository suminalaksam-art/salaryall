-- Seed Data for SalaryAll Payroll Management System
-- Note: The initial Administrator account is provisioned securely on first launch
-- via the Setup Admin screen (POST /api/auth/bootstrap-admin) or ADMIN_INITIAL_PASSWORD env var.

USE salary_management;

INSERT INTO departments (name, description) VALUES
  ('Engineering', 'Software architecture, platform engineering, and infrastructure'),
  ('Product', 'Product management, UX research, and interface design'),
  ('Finance', 'Corporate accounting, treasury, and payroll compliance'),
  ('People Operations', 'Talent acquisition, employee relations, and HR operations'),
  ('Operations', 'Business logistics, facilities, and vendor governance')
ON DUPLICATE KEY UPDATE description = VALUES(description);

INSERT INTO designations (title, level_order) VALUES
  ('Junior Associate', 1),
  ('Software Engineer', 2),
  ('Senior Engineer', 3),
  ('Staff Engineer', 4),
  ('Product Designer', 3),
  ('Financial Controller', 4),
  ('HR Manager', 3),
  ('Operations Lead', 3)
ON DUPLICATE KEY UPDATE level_order = VALUES(level_order);

INSERT INTO leave_types (name, default_days_per_year, is_paid) VALUES
  ('Annual Leave', 18, 1),
  ('Sick Leave', 10, 1),
  ('Casual Leave', 6, 1),
  ('Unpaid Leave', 30, 0)
ON DUPLICATE KEY UPDATE default_days_per_year = VALUES(default_days_per_year), is_paid = VALUES(is_paid);

-- Progressive Annual Income Tax Slabs
INSERT INTO tax_slabs (slab_name, min_annual_income, max_annual_income, tax_rate_percent, is_active) VALUES
  ('Exempt Bracket', 0.00, 12000.00, 0.00, 1),
  ('Standard Bracket', 12000.01, 45000.00, 10.00, 1),
  ('Middle Bracket', 45000.01, 95000.00, 20.00, 1),
  ('Executive Bracket', 95000.01, NULL, 30.00, 1);
