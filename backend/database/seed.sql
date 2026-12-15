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

-- Nepal IRD Progressive Annual TDS Slabs (Single & Married)
INSERT OR IGNORE INTO tax_slabs (slab_name, marital_status, min_annual_income, max_annual_income, tax_rate_percent, is_active) VALUES
  ('Single · Slab 1 (Social Security 1%)', 'single', 0.00, 500000.00, 1.00, 1),
  ('Single · Slab 2 (10%)', 'single', 500000.01, 700000.00, 10.00, 1),
  ('Single · Slab 3 (20%)', 'single', 700000.01, 1000000.00, 20.00, 1),
  ('Single · Slab 4 (30%)', 'single', 1000000.01, 2000000.00, 30.00, 1),
  ('Single · Slab 5 (36%)', 'single', 2000000.01, NULL, 36.00, 1),
  ('Married · Slab 1 (Social Security 1%)', 'married', 0.00, 600000.00, 1.00, 1),
  ('Married · Slab 2 (10%)', 'married', 600000.01, 800000.00, 10.00, 1),
  ('Married · Slab 3 (20%)', 'married', 800000.01, 1100000.00, 20.00, 1),
  ('Married · Slab 4 (30%)', 'married', 1100000.01, 2000000.00, 30.00, 1),
  ('Married · Slab 5 (36%)', 'married', 2000000.01, NULL, 36.00, 1);
