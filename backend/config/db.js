import mysql from 'mysql2/promise';
import { createMemoryStore } from './memoryStore.js';

let mysqlPool = null;
let useMemoryMode = true;
const memory = createMemoryStore();

export async function initDatabase() {
  const host = process.env.DB_HOST?.trim();
  const user = process.env.DB_USER?.trim();
  const database = process.env.DB_NAME?.trim() || 'salary_management';

  if (host && user) {
    try {
      mysqlPool = mysql.createPool({
        host,
        port: Number(process.env.DB_PORT || 3306),
        user,
        password: process.env.DB_PASSWORD || '',
        database,
        waitForConnections: true,
        connectionLimit: 10,
        queueLimit: 0,
        decimalNumbers: true,
      });
      const conn = await mysqlPool.getConnection();
      await conn.ping();
      conn.release();
      useMemoryMode = false;
      console.log(`[db] Connected to MySQL (${host}/${database})`);
      return;
    } catch (err) {
      console.warn(
        `[db] MySQL connection unavailable (${err.message}). Running with transactional in-memory store.`
      );
      mysqlPool = null;
      useMemoryMode = true;
    }
  } else {
    useMemoryMode = true;
  }
}

export function isUsingMemoryStore() {
  return useMemoryMode || !mysqlPool;
}

export function getMemoryStore() {
  return memory;
}

export function getPool() {
  return mysqlPool;
}

/**
 * Runs a callback inside a real MySQL transaction when connected to MySQL,
 * or inside a snapshot-protected atomic transaction when using the in-memory store.
 */
export async function withTransaction(work) {
  if (!isUsingMemoryStore() && mysqlPool) {
    const connection = await mysqlPool.getConnection();
    try {
      await connection.beginTransaction();
      const result = await work({ mode: 'mysql', connection });
      await connection.commit();
      return result;
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  }

  // Atomic in-memory transaction with rollback
  const snap = memory.snapshot();
  try {
    return await work({ mode: 'memory', memory });
  } catch (err) {
    memory.restore(snap);
    throw err;
  }
}
