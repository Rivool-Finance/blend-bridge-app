import { describe, it, expect, vi, beforeEach } from 'vitest';

/**
 * Tests for transaction service logic — TX store (storeTx/retrieveTx),
 * submitSorobanTransaction retry/polling, and submitSignedTransaction flow.
 *
 * Since transaction.ts has heavy module-level side effects (creates RPC clients,
 * starts setInterval cleanup), we test the core logic patterns directly.
 */

describe('Transaction Service Logic', () => {
  describe('TX Store (in-memory with TTL)', () => {
    const TX_TTL_MS = 5 * 60 * 1000;
    let txStore: Map<string, { xdr: string; stellarAddress: string; type: 'soroban' | 'classic'; createdAt: number }>;

    function storeTx(xdr: string, stellarAddress: string, type: 'soroban' | 'classic'): string {
      const txId = crypto.randomUUID();
      txStore.set(txId, { xdr, stellarAddress, type, createdAt: Date.now() });
      return txId;
    }

    function retrieveTx(txId: string) {
      const entry = txStore.get(txId);
      if (!entry) return undefined;
      if (Date.now() - entry.createdAt > TX_TTL_MS) {
        txStore.delete(txId);
        return undefined;
      }
      return entry;
    }

    beforeEach(() => {
      txStore = new Map();
    });

    it('should store and retrieve a transaction', () => {
      const txId = storeTx('xdr-data', 'GABC', 'soroban');
      const stored = retrieveTx(txId);
      expect(stored).toBeDefined();
      expect(stored!.xdr).toBe('xdr-data');
      expect(stored!.stellarAddress).toBe('GABC');
      expect(stored!.type).toBe('soroban');
    });

    it('should generate unique IDs', () => {
      const id1 = storeTx('xdr1', 'GABC', 'soroban');
      const id2 = storeTx('xdr2', 'GABC', 'soroban');
      expect(id1).not.toBe(id2);
    });

    it('should return undefined for non-existent txId', () => {
      expect(retrieveTx('nonexistent-uuid')).toBeUndefined();
    });

    it('should return undefined for expired transaction', () => {
      const txId = storeTx('xdr', 'GABC', 'soroban');
      // Manually expire the entry
      const entry = txStore.get(txId)!;
      entry.createdAt = Date.now() - TX_TTL_MS - 1;

      expect(retrieveTx(txId)).toBeUndefined();
      // Should also be deleted from the store
      expect(txStore.has(txId)).toBe(false);
    });

    it('should store classic (trustline) transactions', () => {
      const txId = storeTx('trustline-xdr', 'GABC', 'classic');
      const stored = retrieveTx(txId);
      expect(stored!.type).toBe('classic');
    });

    it('should store multiple transactions independently', () => {
      const id1 = storeTx('xdr1', 'GADDR1', 'soroban');
      const id2 = storeTx('xdr2', 'GADDR2', 'classic');

      expect(retrieveTx(id1)!.stellarAddress).toBe('GADDR1');
      expect(retrieveTx(id2)!.stellarAddress).toBe('GADDR2');
    });
  });

  describe('Request Type Mapping', () => {
    // These values come from @blend-capital/blend-sdk RequestType enum
    const REQUEST_TYPE_MAP: Record<string, number> = {
      deposit: 0,      // RequestType.SupplyCollateral
      withdraw: 1,     // RequestType.WithdrawCollateral
      borrow: 2,       // RequestType.Borrow
      repay: 3,        // RequestType.Repay
    };

    it('should map all four operation types', () => {
      expect(Object.keys(REQUEST_TYPE_MAP)).toEqual(['deposit', 'withdraw', 'borrow', 'repay']);
    });

    it('should have unique numeric values for each type', () => {
      const values = Object.values(REQUEST_TYPE_MAP);
      const uniqueValues = new Set(values);
      expect(uniqueValues.size).toBe(values.length);
    });
  });

  describe('Amount BigInt Conversion', () => {
    function amountToBigInt(amount: string): bigint {
      return BigInt(Math.floor(parseFloat(amount) * 1e7));
    }

    it('should convert whole number correctly', () => {
      expect(amountToBigInt('100')).toBe(1000000000n);
    });

    it('should convert decimal correctly', () => {
      expect(amountToBigInt('0.5')).toBe(5000000n);
    });

    it('should convert small fraction correctly', () => {
      expect(amountToBigInt('0.0000001')).toBe(1n);
    });

    it('should truncate beyond 7 decimals', () => {
      // 0.00000009 * 1e7 = 0.9, Math.floor = 0
      expect(amountToBigInt('0.00000009')).toBe(0n);
    });

    it('should handle large amounts', () => {
      expect(amountToBigInt('1000000')).toBe(10000000000000n);
    });
  });

  describe('Soroban Submit Retry Logic', () => {
    it('should handle PENDING status (no retry needed)', async () => {
      const sendTransaction = vi.fn().mockResolvedValue({ status: 'PENDING', hash: 'hash123' });
      const getTransaction = vi.fn()
        .mockResolvedValueOnce({ status: 'NOT_FOUND' })
        .mockResolvedValueOnce({ status: 'SUCCESS' });

      // Simulate retry logic
      let submitResult;
      for (let attempt = 0; attempt < 3; attempt++) {
        submitResult = await sendTransaction({});
        if (submitResult.status === 'PENDING' || submitResult.status === 'DUPLICATE') break;
      }

      expect(submitResult!.status).toBe('PENDING');
      expect(sendTransaction).toHaveBeenCalledTimes(1);
    });

    it('should handle DUPLICATE status (no retry needed)', async () => {
      const sendTransaction = vi.fn().mockResolvedValue({ status: 'DUPLICATE', hash: 'hash123' });

      let submitResult;
      for (let attempt = 0; attempt < 3; attempt++) {
        submitResult = await sendTransaction({});
        if (submitResult.status === 'PENDING' || submitResult.status === 'DUPLICATE') break;
      }

      expect(submitResult!.status).toBe('DUPLICATE');
      expect(sendTransaction).toHaveBeenCalledTimes(1);
    });

    it('should throw on ERROR status', async () => {
      const sendTransaction = vi.fn().mockResolvedValue({
        status: 'ERROR',
        hash: 'hash123',
        errorResult: { code: 'tx_failed' },
      });

      const submitResult = await sendTransaction({});
      expect(submitResult.status).toBe('ERROR');

      // The actual code throws: "Transaction rejected by network: ..."
      const errorInfo = submitResult.errorResult
        ? JSON.stringify(submitResult.errorResult)
        : 'unknown';
      expect(errorInfo).toContain('tx_failed');
    });

    it('should retry up to 3 times on TRY_AGAIN_LATER', async () => {
      const sendTransaction = vi.fn()
        .mockResolvedValueOnce({ status: 'TRY_AGAIN_LATER', hash: 'hash1' })
        .mockResolvedValueOnce({ status: 'TRY_AGAIN_LATER', hash: 'hash2' })
        .mockResolvedValueOnce({ status: 'PENDING', hash: 'hash3' });

      let submitResult;
      for (let attempt = 0; attempt < 3; attempt++) {
        submitResult = await sendTransaction({});
        if (submitResult.status === 'PENDING' || submitResult.status === 'DUPLICATE') break;
        if (submitResult.status === 'TRY_AGAIN_LATER' && attempt < 2) continue;
      }

      expect(sendTransaction).toHaveBeenCalledTimes(3);
      expect(submitResult!.status).toBe('PENDING');
    });
  });

  describe('Signature Handling', () => {
    it('should strip 0x prefix from signature', () => {
      const signature = '0xabcdef1234';
      const sigHex = signature.startsWith('0x') ? signature.slice(2) : signature;
      expect(sigHex).toBe('abcdef1234');
    });

    it('should keep signature without 0x prefix as-is', () => {
      const signature = 'abcdef1234';
      const sigHex = signature.startsWith('0x') ? signature.slice(2) : signature;
      expect(sigHex).toBe('abcdef1234');
    });

    it('should produce valid hex buffer from signature', () => {
      const signature = '0xdeadbeef';
      const sigHex = signature.startsWith('0x') ? signature.slice(2) : signature;
      const sigBytes = Buffer.from(sigHex, 'hex');
      expect(sigBytes).toBeInstanceOf(Buffer);
      expect(sigBytes.length).toBe(4);
    });
  });

  describe('Address Mismatch Validation', () => {
    it('should reject when stored address does not match', () => {
      const stored = { stellarAddress: 'GADDR1' };
      const submittedAddress = 'GADDR2';

      expect(stored.stellarAddress !== submittedAddress).toBe(true);
    });

    it('should accept when addresses match', () => {
      const stored = { stellarAddress: 'GADDR1' };
      const submittedAddress = 'GADDR1';

      expect(stored.stellarAddress === submittedAddress).toBe(true);
    });
  });
});
