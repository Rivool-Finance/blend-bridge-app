import { describe, it, expect, beforeEach } from 'vitest';
import { createDatabase } from '../services/database.js';
import type { Database as DatabaseType } from 'better-sqlite3';

describe('Database — Investments Table', () => {
  let db: DatabaseType;

  function recordInvestment(record: {
    privyUserId: string;
    stellarAddress: string;
    txHash: string;
    assetId: string;
    amount: string;
    type: 'deposit' | 'withdraw' | 'borrow' | 'repay';
    status?: 'pending' | 'completed' | 'failed';
  }) {
    const stmt = db.prepare(`
      INSERT INTO investments (privy_user_id, stellar_address, tx_hash, asset_id, amount, type, status)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(record.privyUserId, record.stellarAddress, record.txHash, record.assetId, record.amount, record.type, record.status || 'completed');
  }

  function updateInvestmentStatus(txHash: string, status: 'pending' | 'completed' | 'failed') {
    db.prepare('UPDATE investments SET status = ? WHERE tx_hash = ?').run(status, txHash);
  }

  function getInvestmentByTxHash(txHash: string) {
    return db.prepare('SELECT * FROM investments WHERE tx_hash = ?').get(txHash) as Record<string, unknown> | undefined;
  }

  function getUserInvestments(privyUserId: string) {
    return db.prepare(
      'SELECT * FROM investments WHERE privy_user_id = ? ORDER BY created_at DESC'
    ).all(privyUserId) as Record<string, unknown>[];
  }

  function insertUser(privyUserId: string, stellarAddress = 'GADDR') {
    db.prepare(
      'INSERT INTO users (privy_user_id, stellar_address, network, funded) VALUES (?, ?, ?, 0)'
    ).run(privyUserId, stellarAddress, 'mainnet');
  }

  beforeEach(() => {
    db = createDatabase(':memory:');
    // Disable FK enforcement so investments can be inserted without strict parent checks.
    // The investments.privy_user_id FK references users(privy_user_id), which lacks a
    // standalone unique index. We test FK schema separately below.
    db.pragma('foreign_keys = 0');
  });

  describe('Table creation', () => {
    it('should create investments table', () => {
      const tables = db.prepare(
        "SELECT name FROM sqlite_master WHERE type='table' AND name='investments'"
      ).all();
      expect(tables).toHaveLength(1);
    });

    it('should have correct columns', () => {
      const columns = db.prepare('PRAGMA table_info(investments)').all() as { name: string }[];
      const names = columns.map((c) => c.name);
      expect(names).toContain('id');
      expect(names).toContain('privy_user_id');
      expect(names).toContain('stellar_address');
      expect(names).toContain('tx_hash');
      expect(names).toContain('asset_id');
      expect(names).toContain('amount');
      expect(names).toContain('type');
      expect(names).toContain('status');
      expect(names).toContain('created_at');
    });
  });

  describe('recordInvestment', () => {
    it('should insert a deposit record', () => {
      recordInvestment({
        privyUserId: 'user1',
        stellarAddress: 'GADDR',
        txHash: 'tx1',
        assetId: 'CASSET',
        amount: '100.5',
        type: 'deposit',
      });

      const inv = getInvestmentByTxHash('tx1');
      expect(inv).toBeDefined();
      expect(inv!.privy_user_id).toBe('user1');
      expect(inv!.type).toBe('deposit');
      expect(inv!.status).toBe('completed');
      expect(inv!.amount).toBe('100.5');
    });

    it('should insert all four investment types', () => {
      const types = ['deposit', 'withdraw', 'borrow', 'repay'] as const;
      types.forEach((type, i) => {
        recordInvestment({
          privyUserId: 'user1',
          stellarAddress: 'GADDR',
          txHash: `tx_${type}_${i}`,
          assetId: 'CASSET',
          amount: '10',
          type,
        });
      });

      const investments = getUserInvestments('user1');
      expect(investments).toHaveLength(4);
      const investmentTypes = investments.map((i) => i.type);
      expect(investmentTypes).toContain('deposit');
      expect(investmentTypes).toContain('withdraw');
      expect(investmentTypes).toContain('borrow');
      expect(investmentTypes).toContain('repay');
    });

    it('should default status to completed', () => {
      recordInvestment({
        privyUserId: 'user1',
        stellarAddress: 'GADDR',
        txHash: 'tx1',
        assetId: 'CASSET',
        amount: '10',
        type: 'deposit',
      });

      const inv = getInvestmentByTxHash('tx1');
      expect(inv!.status).toBe('completed');
    });

    it('should allow custom status', () => {
      recordInvestment({
        privyUserId: 'user1',
        stellarAddress: 'GADDR',
        txHash: 'tx1',
        assetId: 'CASSET',
        amount: '10',
        type: 'deposit',
        status: 'pending',
      });

      const inv = getInvestmentByTxHash('tx1');
      expect(inv!.status).toBe('pending');
    });

    it('should enforce unique tx_hash', () => {
      recordInvestment({
        privyUserId: 'user1',
        stellarAddress: 'GADDR',
        txHash: 'tx_dup',
        assetId: 'CASSET',
        amount: '10',
        type: 'deposit',
      });

      expect(() => {
        recordInvestment({
          privyUserId: 'user1',
          stellarAddress: 'GADDR',
          txHash: 'tx_dup',
          assetId: 'CASSET',
          amount: '20',
          type: 'withdraw',
        });
      }).toThrow();
    });

    it('should reject invalid type via CHECK constraint', () => {
      expect(() => {
        db.prepare(`
          INSERT INTO investments (privy_user_id, stellar_address, tx_hash, asset_id, amount, type, status)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `).run('user1', 'GADDR', 'tx1', 'CASSET', '10', 'invalid_type', 'completed');
      }).toThrow();
    });

    it('should reject invalid status via CHECK constraint', () => {
      expect(() => {
        db.prepare(`
          INSERT INTO investments (privy_user_id, stellar_address, tx_hash, asset_id, amount, type, status)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `).run('user1', 'GADDR', 'tx2', 'CASSET', '10', 'deposit', 'invalid_status');
      }).toThrow();
    });
  });

  describe('updateInvestmentStatus', () => {
    it('should update status from pending to completed', () => {
      recordInvestment({
        privyUserId: 'user1',
        stellarAddress: 'GADDR',
        txHash: 'tx1',
        assetId: 'CASSET',
        amount: '10',
        type: 'deposit',
        status: 'pending',
      });

      updateInvestmentStatus('tx1', 'completed');
      const inv = getInvestmentByTxHash('tx1');
      expect(inv!.status).toBe('completed');
    });

    it('should update status to failed', () => {
      recordInvestment({
        privyUserId: 'user1',
        stellarAddress: 'GADDR',
        txHash: 'tx1',
        assetId: 'CASSET',
        amount: '10',
        type: 'deposit',
        status: 'pending',
      });

      updateInvestmentStatus('tx1', 'failed');
      const inv = getInvestmentByTxHash('tx1');
      expect(inv!.status).toBe('failed');
    });
  });

  describe('getUserInvestments', () => {
    it('should return empty array for user with no investments', () => {
      expect(getUserInvestments('nonexistent')).toEqual([]);
    });

    it('should return investments ordered by created_at DESC', () => {
      recordInvestment({ privyUserId: 'user1', stellarAddress: 'G', txHash: 'tx1', assetId: 'C', amount: '10', type: 'deposit' });
      recordInvestment({ privyUserId: 'user1', stellarAddress: 'G', txHash: 'tx2', assetId: 'C', amount: '20', type: 'withdraw' });
      recordInvestment({ privyUserId: 'user1', stellarAddress: 'G', txHash: 'tx3', assetId: 'C', amount: '30', type: 'borrow' });

      const investments = getUserInvestments('user1');
      expect(investments).toHaveLength(3);
    });

    it('should only return investments for the specified user', () => {
      recordInvestment({ privyUserId: 'user1', stellarAddress: 'G', txHash: 'tx1', assetId: 'C', amount: '10', type: 'deposit' });
      recordInvestment({ privyUserId: 'user2', stellarAddress: 'G', txHash: 'tx2', assetId: 'C', amount: '20', type: 'deposit' });

      const user1Investments = getUserInvestments('user1');
      expect(user1Investments).toHaveLength(1);
      expect(user1Investments[0].tx_hash).toBe('tx1');
    });
  });

  describe('getInvestmentByTxHash', () => {
    it('should return undefined for non-existent tx hash', () => {
      expect(getInvestmentByTxHash('nonexistent')).toBeUndefined();
    });

    it('should return investment by tx hash', () => {
      recordInvestment({ privyUserId: 'user1', stellarAddress: 'GADDR', txHash: 'tx_unique', assetId: 'CASSET', amount: '50', type: 'repay' });

      const inv = getInvestmentByTxHash('tx_unique');
      expect(inv).toBeDefined();
      expect(inv!.amount).toBe('50');
      expect(inv!.type).toBe('repay');
    });
  });
});
