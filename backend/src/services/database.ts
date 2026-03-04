import Database, { type Database as DatabaseType } from 'better-sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';
import { config } from '../config/env.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_DB_PATH = path.resolve(__dirname, '../../data/blend.db');

export function createDatabase(dbPath: string = DEFAULT_DB_PATH): DatabaseType {
  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      privy_user_id TEXT NOT NULL,
      stellar_address TEXT NOT NULL,
      network TEXT NOT NULL DEFAULT 'testnet',
      funded INTEGER DEFAULT 0,
      funded_at TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      UNIQUE(privy_user_id, network)
    )
  `);

  // Migrate: add network column if missing (old schema had UNIQUE on privy_user_id only)
  const userTableInfo = db.prepare("PRAGMA table_info(users)").all() as { name: string }[];
  const hasNetwork = userTableInfo.some((col) => col.name === 'network');
  if (!hasNetwork) {
    db.exec(`ALTER TABLE users ADD COLUMN network TEXT NOT NULL DEFAULT 'testnet'`);
    // Drop old unique index and create new composite one
    db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_users_privy_network ON users(privy_user_id, network)`);
  }

  // Migrate: recreate investments table if it lacks borrow/repay types (preserves existing data)
  const tableInfo = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='investments'").get() as { sql: string } | undefined;
  if (tableInfo && !tableInfo.sql.includes('borrow')) {
    db.exec(`
      CREATE TABLE investments_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        privy_user_id TEXT NOT NULL,
        stellar_address TEXT NOT NULL,
        tx_hash TEXT UNIQUE NOT NULL,
        asset_id TEXT NOT NULL,
        amount TEXT NOT NULL,
        type TEXT NOT NULL CHECK (type IN ('deposit', 'withdraw', 'borrow', 'repay')),
        status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'failed')),
        created_at TEXT DEFAULT (datetime('now')),
        FOREIGN KEY (privy_user_id) REFERENCES users(privy_user_id)
      )
    `);
    db.exec(`INSERT INTO investments_new SELECT * FROM investments`);
    db.exec(`DROP TABLE investments`);
    db.exec(`ALTER TABLE investments_new RENAME TO investments`);
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS investments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      privy_user_id TEXT NOT NULL,
      stellar_address TEXT NOT NULL,
      tx_hash TEXT UNIQUE NOT NULL,
      asset_id TEXT NOT NULL,
      amount TEXT NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('deposit', 'withdraw', 'borrow', 'repay')),
      status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'failed')),
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (privy_user_id) REFERENCES users(privy_user_id)
    )
  `);

  return db;
}

const db = createDatabase();

export function isUserFunded(privyUserId: string): boolean {
  const row = db.prepare(
    'SELECT funded FROM users WHERE privy_user_id = ? AND network = ?'
  ).get(privyUserId, config.stellarNetwork) as { funded: number } | undefined;
  return row?.funded === 1;
}

export function recordFunding(privyUserId: string, stellarAddress: string): void {
  const stmt = db.prepare(`
    INSERT INTO users (privy_user_id, stellar_address, network, funded, funded_at)
    VALUES (?, ?, ?, 1, datetime('now'))
    ON CONFLICT(privy_user_id, network) DO UPDATE SET
      funded = 1,
      funded_at = datetime('now'),
      stellar_address = excluded.stellar_address
  `);
  stmt.run(privyUserId, stellarAddress, config.stellarNetwork);
}

export interface InvestmentRecord {
  privyUserId: string;
  stellarAddress: string;
  txHash: string;
  assetId: string;
  amount: string;
  type: 'deposit' | 'withdraw' | 'borrow' | 'repay';
  status?: 'pending' | 'completed' | 'failed';
}

export function recordInvestment(record: InvestmentRecord): void {
  const stmt = db.prepare(`
    INSERT INTO investments (privy_user_id, stellar_address, tx_hash, asset_id, amount, type, status)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  stmt.run(
    record.privyUserId,
    record.stellarAddress,
    record.txHash,
    record.assetId,
    record.amount,
    record.type,
    record.status || 'completed'
  );
}

