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

  sqliteDb.exec(schemaSql);
  sqliteDb.exec(seedSql);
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
