import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import initSqlJs from 'sql.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BACKEND_ROOT = path.resolve(__dirname, '..');

let sqliteDb = null;
let resolvedDbPath = '';
let inTransactionDepth = 0;
let txQueue = Promise.resolve();

function normalizeParams(params = []) {
  return params.map((p) => (p === undefined ? null : p));
}

function persistDatabase() {
  if (!sqliteDb || !resolvedDbPath) return;
  const dir = path.dirname(resolvedDbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const binary = Buffer.from(sqliteDb.export());
  const tmpPath = `${resolvedDbPath}.tmp`;
  fs.writeFileSync(tmpPath, binary);
  fs.renameSync(tmpPath, resolvedDbPath);
}

function getDb() {
  if (!sqliteDb) {
    throw new Error('SQLite database has not been initialized. Call initDatabase() first.');
  }
  return sqliteDb;
}

function getExistingColumns(db, tableName) {
  const res = db.exec(`PRAGMA table_info(${tableName});`);
  const cols = new Set();
  const rows = res[0]?.values || [];
  for (const row of rows) {
    cols.add(String(row[1]));
  }
  return cols;
}

function ensureColumn(db, tableName, colName, alterSql) {
  const cols = getExistingColumns(db, tableName);
  if (!cols.has(colName)) {
    db.run(`ALTER TABLE ${tableName} ADD COLUMN ${alterSql};`);
  }
}

function migrateLegacyTables(db) {
  // Employees Nepal statutory & marital fields
  ensureColumn(db, 'employees', 'marital_status', "marital_status TEXT NOT NULL DEFAULT 'single'");
  ensureColumn(db, 'employees', 'pan_number', 'pan_number TEXT NULL');
  ensureColumn(db, 'employees', 'ssf_number', 'ssf_number TEXT NULL');
  ensureColumn(db, 'employees', 'epf_number', 'epf_number TEXT NULL');
  ensureColumn(db, 'employees', 'cit_number', 'cit_number TEXT NULL');
  ensureColumn(db, 'employees', 'enroll_ssf', 'enroll_ssf INTEGER NOT NULL DEFAULT 1');
  ensureColumn(db, 'employees', 'enroll_epf', 'enroll_epf INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'employees', 'cit_monthly_amount', 'cit_monthly_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00');
  ensureColumn(db, 'employees', 'bank_branch', 'bank_branch TEXT NULL');

  // Tax slabs Single vs Married discriminator & effective dating
  ensureColumn(db, 'tax_slabs', 'marital_status', "marital_status TEXT NOT NULL DEFAULT 'single'");
  ensureColumn(db, 'tax_slabs', 'fiscal_year', "fiscal_year TEXT NOT NULL DEFAULT '2083/84'");
  ensureColumn(db, 'tax_slabs', 'effective_from', "effective_from TEXT NOT NULL DEFAULT '2025-07-16'");
  ensureColumn(db, 'tax_slabs', 'effective_to', 'effective_to TEXT NULL');

  // Payroll settings language & date format preferences
  ensureColumn(db, 'payroll_settings', 'language', "language TEXT NOT NULL DEFAULT 'en'");
  ensureColumn(db, 'payroll_settings', 'date_format', "date_format TEXT NOT NULL DEFAULT 'BOTH'");

  // Payroll BS period & statutory deduction columns
  ensureColumn(db, 'payroll', 'bs_year', 'bs_year INTEGER NULL');
  ensureColumn(db, 'payroll', 'bs_month', 'bs_month INTEGER NULL');
  ensureColumn(db, 'payroll', 'overtime_hours', 'overtime_hours DECIMAL(5, 2) NOT NULL DEFAULT 0.00');
  ensureColumn(db, 'payroll', 'overtime_hourly_rate', 'overtime_hourly_rate DECIMAL(12, 2) NOT NULL DEFAULT 0.00');
  ensureColumn(db, 'payroll', 'overtime_multiplier', 'overtime_multiplier DECIMAL(4, 2) NOT NULL DEFAULT 1.50');
  ensureColumn(db, 'payroll', 'ssf_employee', 'ssf_employee DECIMAL(12, 2) NOT NULL DEFAULT 0.00');
  ensureColumn(db, 'payroll', 'ssf_employer', 'ssf_employer DECIMAL(12, 2) NOT NULL DEFAULT 0.00');
  ensureColumn(db, 'payroll', 'epf_employee', 'epf_employee DECIMAL(12, 2) NOT NULL DEFAULT 0.00');
  ensureColumn(db, 'payroll', 'epf_employer', 'epf_employer DECIMAL(12, 2) NOT NULL DEFAULT 0.00');
  ensureColumn(db, 'payroll', 'cit_deduction', 'cit_deduction DECIMAL(12, 2) NOT NULL DEFAULT 0.00');
  ensureColumn(db, 'payroll', 'advance_deduction', 'advance_deduction DECIMAL(12, 2) NOT NULL DEFAULT 0.00');

  // Attendance overtime approval & payroll linkage columns
  ensureColumn(db, 'attendance', 'overtime_status', "overtime_status TEXT NOT NULL DEFAULT 'none'");
  ensureColumn(db, 'attendance', 'overtime_approved_by', 'overtime_approved_by INTEGER NULL');
  ensureColumn(db, 'attendance', 'overtime_approved_at', 'overtime_approved_at TEXT NULL');
  ensureColumn(db, 'attendance', 'overtime_remarks', 'overtime_remarks TEXT NULL');
  ensureColumn(db, 'attendance', 'overtime_payroll_id', 'overtime_payroll_id INTEGER NULL');
  db.run(
    "UPDATE attendance SET overtime_status = 'pending' WHERE overtime_hours > 0 AND (overtime_status IS NULL OR overtime_status = 'none');"
  );
  db.run(
    'CREATE INDEX IF NOT EXISTS idx_attendance_ot_lookup ON attendance (employee_id, overtime_status, overtime_payroll_id);'
  );

  // Leave request review remarks for Admin-Employee transparency
  ensureColumn(db, 'leave_requests', 'review_remarks', 'review_remarks TEXT NULL');

  // Salary revision traceability (previous values + Admin who made the change)
  ensureColumn(db, 'salary_structures', 'updated_by', 'updated_by INTEGER NULL');
  ensureColumn(db, 'salary_structures', 'previous_basic_salary', 'previous_basic_salary DECIMAL(12, 2) NULL');
  ensureColumn(db, 'salary_structures', 'previous_allowances_total', 'previous_allowances_total DECIMAL(12, 2) NULL');
  ensureColumn(db, 'salary_structures', 'change_remarks', 'change_remarks TEXT NULL');

  // Remove old legacy USD demo tax slabs if present so NPR IRD slabs are clean
  db.run(
    "DELETE FROM tax_slabs WHERE slab_name IN ('Exempt Bracket', 'Standard Bracket', 'Middle Bracket', 'Executive Bracket');"
  );

  // Replace only the outdated default FY 2083/84 slabs (5L/6L up to 36%) with updated FY 2083/84 slabs (10L/15L/25L/40L up to 29%).
  // Never touches other fiscal years, custom admin slabs, or finalized payslips.
  db.run(`
    DELETE FROM tax_rules
    WHERE rule_name IN (
      'Single · Slab 1 (Social Security 1%)',
      'Single · Slab 2 (10%)',
      'Single · Slab 3 (20%)',
      'Single · Slab 4 (30%)',
      'Single · Slab 5 (36%)',
      'Married · Slab 1 (Social Security 1%)',
      'Married · Slab 2 (10%)',
      'Married · Slab 3 (20%)',
      'Married · Slab 4 (30%)',
      'Married · Slab 5 (36%)'
    );
  `);
  db.run(`
    DELETE FROM tax_slabs
    WHERE fiscal_year = '2083/84'
      AND slab_name IN (
        'Single · Slab 1 (Social Security 1%)',
        'Single · Slab 2 (10%)',
        'Single · Slab 3 (20%)',
        'Single · Slab 4 (30%)',
        'Single · Slab 5 (36%)',
        'Married · Slab 1 (Social Security 1%)',
        'Married · Slab 2 (10%)',
        'Married · Slab 3 (20%)',
        'Married · Slab 4 (30%)',
        'Married · Slab 5 (36%)'
      );
  `);

  db.run(
    'CREATE INDEX IF NOT EXISTS idx_tax_slabs_fy_active ON tax_slabs(fiscal_year, is_active, marital_status, min_annual_income);'
  );

  // Backfill companies row from existing payroll_settings (id=1)
  db.run(`
    INSERT OR IGNORE INTO companies (id, name, pan_number, ssf_code, fiscal_year, language, date_format)
    SELECT 1, company_name, company_pan, company_ssf_code, fiscal_year, language, date_format
    FROM payroll_settings
    WHERE id = 1;
  `);

  // Migrate payments CHECK constraint to include 'esewa' without losing any existing rows
  migratePaymentsTableForEsewa(db);

  // Add unique constraint index on payments(payroll_id) if no historical duplicates exist
  const dupRes = db.exec(
    'SELECT payroll_id FROM payments GROUP BY payroll_id HAVING COUNT(*) > 1 LIMIT 1;'
  );
  if (!dupRes[0]?.values?.length) {
    db.run('CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_payroll_unique ON payments (payroll_id);');
  }

  db.run('CREATE INDEX IF NOT EXISTS idx_esewa_tx_payroll ON esewa_transactions (payroll_id, status);');
  db.run('CREATE INDEX IF NOT EXISTS idx_esewa_tx_uuid ON esewa_transactions (transaction_uuid);');
  db.run('CREATE INDEX IF NOT EXISTS idx_disbursements_payroll_status ON disbursements (payroll_id, status);');
  db.run('CREATE INDEX IF NOT EXISTS idx_disbursements_employee ON disbursements (employee_id, created_at);');
  db.run('CREATE INDEX IF NOT EXISTS idx_disbursements_batch ON disbursements (batch_id);');
  db.run("CREATE UNIQUE INDEX IF NOT EXISTS idx_disbursements_unique_paid ON disbursements (payroll_id) WHERE status = 'paid';");
  db.run("CREATE UNIQUE INDEX IF NOT EXISTS idx_disbursements_unique_processing ON disbursements (payroll_id) WHERE status = 'processing';");
}

function migratePaymentsTableForEsewa(db) {
  const res = db.exec("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'payments';");
  const tableSql = String(res[0]?.values?.[0]?.[0] || '');
  if (!tableSql || tableSql.includes("'esewa'")) return;

  // SQLite requires rebuilding the table to widen a CHECK constraint while preserving all rows/IDs
  db.run('PRAGMA foreign_keys = OFF;');
  db.run('BEGIN IMMEDIATE TRANSACTION;');
  try {
    db.run(`
      CREATE TABLE payments_new (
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
    `);
    db.run(`
      INSERT INTO payments_new (
        id, payroll_id, amount_paid, payment_method, transaction_reference, payment_date, paid_by, created_at
      )
      SELECT
        id, payroll_id, amount_paid, payment_method, transaction_reference, payment_date, paid_by, created_at
      FROM payments;
    `);
    db.run('DROP TABLE payments;');
    db.run('ALTER TABLE payments_new RENAME TO payments;');
    db.run('COMMIT;');
  } catch (err) {
    try {
      db.run('ROLLBACK;');
    } catch {
      // Ignore rollback error
    }
    throw err;
  } finally {
    db.run('PRAGMA foreign_keys = ON;');
  }
}

export async function initDatabase() {
  if (sqliteDb) return;

  const configuredPath = process.env.SQLITE_DB_PATH?.trim();
  resolvedDbPath = configuredPath
    ? path.resolve(BACKEND_ROOT, configuredPath)
    : path.resolve(BACKEND_ROOT, 'data', 'salaryall.db');

  const dataDir = path.dirname(resolvedDbPath);
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  const SQL = await initSqlJs();
  const isNewFile = !fs.existsSync(resolvedDbPath);

  if (isNewFile) {
    sqliteDb = new SQL.Database();
  } else {
    const fileBuffer = fs.readFileSync(resolvedDbPath);
    sqliteDb = new SQL.Database(fileBuffer);
  }

  sqliteDb.run('PRAGMA foreign_keys = ON;');

  const schemaSql = fs.readFileSync(path.join(BACKEND_ROOT, 'database', 'schema.sql'), 'utf8');
  const seedSql = fs.readFileSync(path.join(BACKEND_ROOT, 'database', 'seed.sql'), 'utf8');

  // Run schema first, migrate any existing pre-existing tables BEFORE seed.sql inserts into new columns
  sqliteDb.exec(schemaSql);
  migrateLegacyTables(sqliteDb);
  sqliteDb.exec(seedSql);
  // Sync effective-dated tax_rules from tax_slabs idempotently after seeding new FY slabs
  sqliteDb.run(`
    INSERT OR REPLACE INTO tax_rules (
      rule_code, rule_name, marital_status, fiscal_year, effective_from, effective_to,
      min_annual_income, max_annual_income, tax_rate_percent, is_active
    )
    SELECT
      'SLAB-' || id, slab_name, marital_status, fiscal_year, effective_from, effective_to,
      min_annual_income, max_annual_income, tax_rate_percent, is_active
    FROM tax_slabs;
  `);
  persistDatabase();

  console.log(`[db] SQLite ready at ${resolvedDbPath}`);
}

export function getDatabasePath() {
  return resolvedDbPath;
}

export function queryAll(sql, params = []) {
  const db = getDb();
  const stmt = db.prepare(sql);
  try {
    stmt.bind(normalizeParams(params));
    const rows = [];
    while (stmt.step()) {
      rows.push(stmt.getAsObject());
    }
    return rows;
  } finally {
    stmt.free();
  }
}

export function queryOne(sql, params = []) {
  const rows = queryAll(sql, params);
  return rows[0] || null;
}

export function execute(sql, params = []) {
  const db = getDb();
  const stmt = db.prepare(sql);
  try {
    stmt.bind(normalizeParams(params));
    stmt.step();
  } finally {
    stmt.free();
  }

  const affectedRows = db.getRowsModified();
  const rowIdResult = db.exec('SELECT last_insert_rowid() AS id');
  const insertId = Number(rowIdResult[0]?.values?.[0]?.[0] || 0);

  if (inTransactionDepth === 0) {
    persistDatabase();
  }

  return { insertId, affectedRows };
}

/**
 * Runs a callback inside an ACID SQLite transaction (BEGIN IMMEDIATE ... COMMIT / ROLLBACK),
 * serialized through an in-process queue so concurrent async calls never overlap transactions.
 */
export function withTransaction(work) {
  const run = async () => {
    const db = getDb();
    db.run('BEGIN IMMEDIATE TRANSACTION;');
    inTransactionDepth += 1;
    try {
      const result = await work({
        mode: 'sqlite',
        queryAll,
        queryOne,
        execute,
      });
      db.run('COMMIT;');
      inTransactionDepth -= 1;
      if (inTransactionDepth === 0) {
        persistDatabase();
      }
      return result;
    } catch (err) {
      inTransactionDepth = Math.max(0, inTransactionDepth - 1);
      try {
        db.run('ROLLBACK;');
      } catch {
        // Ignore rollback failure if SQLite already auto-rolled back
      }
      throw err;
    }
  };

  const next = txQueue.then(run, run);
  txQueue = next.catch(() => {});
  return next;
}
