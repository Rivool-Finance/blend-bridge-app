import { describe, it, expect, beforeEach } from 'vitest';
import { createDatabase } from '../services/database.js';
import type { Database as DatabaseType } from 'better-sqlite3';

describe('Database Service', () => {
  let db: DatabaseType;

  const TEST_NETWORK = 'mainnet';

  function isUserFunded(privyUserId: string): boolean {
    const row = db.prepare(
      'SELECT funded FROM users WHERE privy_user_id = ? AND network = ?'
    ).get(privyUserId, TEST_NETWORK) as { funded: number } | undefined;
    return row?.funded === 1;
  }

  function recordFunding(privyUserId: string, stellarAddress: string): void {
    const stmt = db.prepare(`
      INSERT INTO users (privy_user_id, stellar_address, network, funded, funded_at)
      VALUES (?, ?, ?, 1, datetime('now'))
      ON CONFLICT(privy_user_id, network) DO UPDATE SET
        funded = 1,
        funded_at = datetime('now'),
        stellar_address = excluded.stellar_address
    `);
    stmt.run(privyUserId, stellarAddress, TEST_NETWORK);
  }

  function getUser(privyUserId: string) {
    return db.prepare('SELECT * FROM users WHERE privy_user_id = ?').get(privyUserId) as {
      id: number;
      privy_user_id: string;
      stellar_address: string;
      funded: number;
      funded_at: string | null;
      created_at: string;
    } | undefined;
  }

  beforeEach(() => {
    db = createDatabase(':memory:');
  });

  describe('createDatabase', () => {
    it('should create users table', () => {
      const tables = db.prepare(
        "SELECT name FROM sqlite_master WHERE type='table' AND name='users'"
      ).all();
      expect(tables).toHaveLength(1);
    });

    it('should have correct columns', () => {
      const columns = db.prepare('PRAGMA table_info(users)').all() as { name: string }[];
      const columnNames = columns.map((c) => c.name);
      expect(columnNames).toContain('id');
      expect(columnNames).toContain('privy_user_id');
      expect(columnNames).toContain('stellar_address');
      expect(columnNames).toContain('network');
      expect(columnNames).toContain('funded');
      expect(columnNames).toContain('funded_at');
      expect(columnNames).toContain('created_at');
    });
  });

  describe('isUserFunded', () => {
    it('should return false for non-existent user', () => {
      expect(isUserFunded('user_nonexistent')).toBe(false);
    });

    it('should return false for unfunded user', () => {
      db.prepare(
        'INSERT INTO users (privy_user_id, stellar_address, network, funded) VALUES (?, ?, ?, 0)'
      ).run('user_1', 'GABC123', TEST_NETWORK);
      expect(isUserFunded('user_1')).toBe(false);
    });

    it('should return true for funded user', () => {
      recordFunding('user_1', 'GABC123');
      expect(isUserFunded('user_1')).toBe(true);
    });
  });

  describe('recordFunding', () => {
    it('should insert a new funded user', () => {
      recordFunding('user_1', 'GABCDEFG');
      const user = getUser('user_1');

      expect(user).toBeDefined();
      expect(user!.privy_user_id).toBe('user_1');
      expect(user!.stellar_address).toBe('GABCDEFG');
      expect(user!.funded).toBe(1);
      expect(user!.funded_at).toBeTruthy();
      expect(user!.created_at).toBeTruthy();
    });

    it('should update existing user on conflict (idempotent)', () => {
      recordFunding('user_1', 'GADDRESS1');
      recordFunding('user_1', 'GADDRESS2');

      const users = db.prepare('SELECT * FROM users WHERE privy_user_id = ?').all('user_1');
      expect(users).toHaveLength(1);

      const user = getUser('user_1');
      expect(user!.stellar_address).toBe('GADDRESS2');
      expect(user!.funded).toBe(1);
    });

    it('should handle multiple different users', () => {
      recordFunding('user_1', 'GADDR1');
      recordFunding('user_2', 'GADDR2');
      recordFunding('user_3', 'GADDR3');

      expect(isUserFunded('user_1')).toBe(true);
      expect(isUserFunded('user_2')).toBe(true);
      expect(isUserFunded('user_3')).toBe(true);

      const allUsers = db.prepare('SELECT * FROM users').all();
      expect(allUsers).toHaveLength(3);
    });
  });

  describe('getUser', () => {
    it('should return undefined for non-existent user', () => {
      expect(getUser('nonexistent')).toBeUndefined();
    });

    it('should return full user record', () => {
      recordFunding('user_1', 'GABCDEF');
      const user = getUser('user_1');

      expect(user).toBeDefined();
      expect(user!.id).toBeTypeOf('number');
      expect(user!.privy_user_id).toBe('user_1');
      expect(user!.stellar_address).toBe('GABCDEF');
      expect(user!.funded).toBe(1);
    });
  });

  describe('unique constraint', () => {
    it('should enforce unique privy_user_id + network', () => {
      db.prepare(
        'INSERT INTO users (privy_user_id, stellar_address, network) VALUES (?, ?, ?)'
      ).run('user_1', 'GADDR1', TEST_NETWORK);

      expect(() => {
        db.prepare(
          'INSERT INTO users (privy_user_id, stellar_address, network) VALUES (?, ?, ?)'
        ).run('user_1', 'GADDR2', TEST_NETWORK);
      }).toThrow();
    });

    it('should allow same user on different networks', () => {
      db.prepare(
        'INSERT INTO users (privy_user_id, stellar_address, network) VALUES (?, ?, ?)'
      ).run('user_1', 'GADDR1', 'testnet');
      db.prepare(
        'INSERT INTO users (privy_user_id, stellar_address, network) VALUES (?, ?, ?)'
      ).run('user_1', 'GADDR2', 'mainnet');

      const users = db.prepare('SELECT * FROM users WHERE privy_user_id = ?').all('user_1');
      expect(users).toHaveLength(2);
    });
  });
});
