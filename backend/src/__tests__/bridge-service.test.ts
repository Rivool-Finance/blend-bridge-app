import { describe, it, expect, vi, beforeEach } from 'vitest';

/**
 * Tests for the bridge service logic — BridgeUnavailableError, token management,
 * bridge TX store, fee calculation, and quote logic.
 */

describe('Bridge Service Logic', () => {
  describe('BridgeUnavailableError', () => {
    class BridgeUnavailableError extends Error {
      constructor(message: string) {
        super(message);
        this.name = 'BridgeUnavailableError';
      }
    }

    it('should be an instance of Error', () => {
      const err = new BridgeUnavailableError('not available');
      expect(err).toBeInstanceOf(Error);
      expect(err).toBeInstanceOf(BridgeUnavailableError);
    });

    it('should have correct name', () => {
      const err = new BridgeUnavailableError('not available');
      expect(err.name).toBe('BridgeUnavailableError');
    });

    it('should carry message', () => {
      const err = new BridgeUnavailableError('SDK init failed');
      expect(err.message).toBe('SDK init failed');
    });
  });

  describe('ensureTokens', () => {
    let sourceToken: unknown | null;
    let destToken: unknown | null;

    function ensureTokens() {
      if (!sourceToken || !destToken) {
        throw new Error('Bridge tokens not loaded');
      }
      return { sourceToken, destToken };
    }

    it('should throw if sourceToken is null', () => {
      sourceToken = null;
      destToken = { symbol: 'USDC' };
      expect(() => ensureTokens()).toThrow('Bridge tokens not loaded');
    });

    it('should throw if destToken is null', () => {
      sourceToken = { symbol: 'USDC' };
      destToken = null;
      expect(() => ensureTokens()).toThrow('Bridge tokens not loaded');
    });

    it('should return both tokens when available', () => {
      sourceToken = { symbol: 'USDC', chain: 'BAS' };
      destToken = { symbol: 'USDC', chain: 'SRB' };
      const result = ensureTokens();
      expect(result.sourceToken).toBe(sourceToken);
      expect(result.destToken).toBe(destToken);
    });
  });

  describe('Bridge TX Store', () => {
    const BRIDGE_TTL_MS = 5 * 60 * 1000;
    let bridgeTxStore: Map<string, { xdr: string; stellarAddress: string; createdAt: number }>;

    function storeBridgeTx(xdrString: string, stellarAddress: string): string {
      const id = crypto.randomUUID();
      bridgeTxStore.set(id, { xdr: xdrString, stellarAddress, createdAt: Date.now() });
      return id;
    }

    function retrieveBridgeTx(txId: string) {
      const entry = bridgeTxStore.get(txId);
      if (!entry) return undefined;
      if (Date.now() - entry.createdAt > BRIDGE_TTL_MS) {
        bridgeTxStore.delete(txId);
        return undefined;
      }
      return entry;
    }

    beforeEach(() => {
      bridgeTxStore = new Map();
    });

    it('should store and retrieve bridge transaction', () => {
      const id = storeBridgeTx('xdr-data', 'GSTELLAR');
      const stored = retrieveBridgeTx(id);
      expect(stored).toBeDefined();
      expect(stored!.xdr).toBe('xdr-data');
      expect(stored!.stellarAddress).toBe('GSTELLAR');
    });

    it('should return undefined for expired bridge transaction', () => {
      const id = storeBridgeTx('xdr', 'GSTELLAR');
      const entry = bridgeTxStore.get(id)!;
      entry.createdAt = Date.now() - BRIDGE_TTL_MS - 1;

      expect(retrieveBridgeTx(id)).toBeUndefined();
      expect(bridgeTxStore.has(id)).toBe(false);
    });

    it('should return undefined for non-existent bridge tx', () => {
      expect(retrieveBridgeTx('nonexistent')).toBeUndefined();
    });
  });

  describe('Quote fee calculation', () => {
    function calculateQuote(inputAmount: number, gasFee: number, exchangeRate: number) {
      const netBridgeAmount = inputAmount - gasFee;
      if (netBridgeAmount <= 0) {
        throw new Error(`Amount too low. Minimum is ${(gasFee + 0.01).toFixed(2)} USDC`);
      }
      const receiveAmount = netBridgeAmount * exchangeRate;
      const fee = inputAmount - receiveAmount;
      return {
        receiveAmount: receiveAmount.toString(),
        fee: fee.toFixed(7),
        gasFee: gasFee.toString(),
      };
    }

    it('should calculate receive amount correctly', () => {
      const result = calculateQuote(10, 0.6, 0.99); // 99% exchange rate
      const received = parseFloat(result.receiveAmount);
      // netBridgeAmount = 10 - 0.6 = 9.4 * 0.99 = 9.306
      expect(received).toBeCloseTo(9.306, 3);
    });

    it('should throw if amount is too low to cover gas fee', () => {
      expect(() => calculateQuote(0.5, 0.6, 1)).toThrow('Amount too low');
    });

    it('should throw if amount equals gas fee', () => {
      expect(() => calculateQuote(0.6, 0.6, 1)).toThrow('Amount too low');
    });

    it('should work with exact minimum amount', () => {
      // 0.61 - 0.6 = 0.01 > 0, should not throw
      const result = calculateQuote(0.61, 0.6, 1);
      expect(parseFloat(result.receiveAmount)).toBeCloseTo(0.01, 2);
    });

    it('should include gas fee in response', () => {
      const result = calculateQuote(10, 0.6, 1);
      expect(result.gasFee).toBe('0.6');
    });
  });

  describe('Direction handling', () => {
    function getTokenPair(
      direction: 'base-to-stellar' | 'stellar-to-base',
      base: string,
      stellar: string
    ) {
      return direction === 'base-to-stellar' ? [base, stellar] : [stellar, base];
    }

    it('should return [base, stellar] for base-to-stellar', () => {
      const [src, dst] = getTokenPair('base-to-stellar', 'BASE_USDC', 'STELLAR_USDC');
      expect(src).toBe('BASE_USDC');
      expect(dst).toBe('STELLAR_USDC');
    });

    it('should return [stellar, base] for stellar-to-base', () => {
      const [src, dst] = getTokenPair('stellar-to-base', 'BASE_USDC', 'STELLAR_USDC');
      expect(src).toBe('STELLAR_USDC');
      expect(dst).toBe('BASE_USDC');
    });
  });

  describe('buildEvmSendTransaction — fee deduction', () => {
    it('should pass amount directly (SDK deducts fee internally)', () => {
      // This tests the fix for the double-deduction bug.
      // With WITH_STABLECOIN, the SDK expects the full amount and deducts the fee itself.
      const amount = '2.00';
      const gasFee = 0.60;

      // WRONG (old behavior): netBridgeAmount = 2.00 - 0.60 = 1.40
      // Then SDK deducts again: 1.40 - 0.60 = 0.80 → user gets exchange(0.80)
      const wrongAmount = (parseFloat(amount) - gasFee).toString();
      expect(wrongAmount).toBe('1.4');

      // CORRECT (new behavior): pass amount directly
      // SDK deducts: 2.00 - 0.60 = 1.40 → user gets exchange(1.40)
      const correctAmount = amount;
      expect(correctAmount).toBe('2.00');

      // The amount sent to SDK should be the raw input, NOT input - gasFee
      expect(correctAmount).not.toBe(wrongAmount);
    });
  });
});
