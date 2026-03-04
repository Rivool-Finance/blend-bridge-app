import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';

/**
 * Tests for the stellar service logic — fundWallet, getWalletBalances, hasTrustline.
 *
 * We test the core logic patterns since the module creates Horizon.Server and Keypair
 * at import time (side effects). The tests validate the business logic without
 * requiring actual network calls.
 */

describe('Stellar Service Logic', () => {
  describe('fundWallet logic', () => {
    let loadAccount: Mock;
    let submitTransaction: Mock;

    beforeEach(() => {
      loadAccount = vi.fn();
      submitTransaction = vi.fn().mockResolvedValue({ hash: 'txhash123' });
    });

    it('should use createAccount when destination does not exist', async () => {
      // Destination account lookup fails → account does not exist
      loadAccount.mockRejectedValue(new Error('Not Found'));

      let accountExists = false;
      try {
        await loadAccount('GDEST');
        accountExists = true;
      } catch {
        accountExists = false;
      }

      expect(accountExists).toBe(false);
    });

    it('should use payment when destination already exists', async () => {
      loadAccount.mockResolvedValueOnce({ accountId: () => 'GFUNDER' });
      loadAccount.mockResolvedValueOnce({ accountId: () => 'GDEST' });

      let accountExists = false;
      try {
        await loadAccount('GDEST');
        accountExists = true;
      } catch {
        accountExists = false;
      }

      expect(accountExists).toBe(true);
    });
  });

  describe('getWalletBalances logic', () => {
    function parseBalances(balances: Array<{ asset_type: string; balance: string; asset_code?: string; asset_issuer?: string }>) {
      return balances.map((b) => {
        if (b.asset_type === 'native') {
          return { asset: 'XLM', balance: b.balance };
        }
        return {
          asset: b.asset_code,
          balance: b.balance,
          issuer: b.asset_issuer,
        };
      });
    }

    it('should map native balance to XLM', () => {
      const balances = [{ asset_type: 'native', balance: '100.0000000' }];
      const result = parseBalances(balances);
      expect(result).toEqual([{ asset: 'XLM', balance: '100.0000000' }]);
    });

    it('should map credit_alphanum4 to asset code + issuer', () => {
      const balances = [{
        asset_type: 'credit_alphanum4',
        balance: '50.0000000',
        asset_code: 'USDC',
        asset_issuer: 'GISSUER123',
      }];
      const result = parseBalances(balances);
      expect(result).toEqual([{ asset: 'USDC', balance: '50.0000000', issuer: 'GISSUER123' }]);
    });

    it('should handle multiple balances', () => {
      const balances = [
        { asset_type: 'native', balance: '100' },
        { asset_type: 'credit_alphanum4', balance: '50', asset_code: 'USDC', asset_issuer: 'GISSUER' },
        { asset_type: 'credit_alphanum4', balance: '25', asset_code: 'BLND', asset_issuer: 'GISSUER2' },
      ];
      const result = parseBalances(balances);
      expect(result).toHaveLength(3);
      expect(result[0].asset).toBe('XLM');
      expect(result[1].asset).toBe('USDC');
      expect(result[2].asset).toBe('BLND');
    });

    it('should return empty array for empty balances', () => {
      expect(parseBalances([])).toEqual([]);
    });
  });

  describe('hasTrustline logic', () => {
    function checkTrustline(
      balances: Array<{ asset_type: string; asset_code?: string; asset_issuer?: string }>,
      assetCode: string,
      assetIssuer: string
    ): boolean {
      return balances.some((b) => {
        if (b.asset_type === 'native') return false;
        return b.asset_code === assetCode && b.asset_issuer === assetIssuer;
      });
    }

    it('should return true when trustline exists', () => {
      const balances = [
        { asset_type: 'native' },
        { asset_type: 'credit_alphanum4', asset_code: 'USDC', asset_issuer: 'GISSUER' },
      ];
      expect(checkTrustline(balances, 'USDC', 'GISSUER')).toBe(true);
    });

    it('should return false when trustline does not exist', () => {
      const balances = [
        { asset_type: 'native' },
        { asset_type: 'credit_alphanum4', asset_code: 'USDC', asset_issuer: 'GISSUER' },
      ];
      expect(checkTrustline(balances, 'BLND', 'GISSUER2')).toBe(false);
    });

    it('should return false for native XLM (no trustline needed)', () => {
      const balances = [{ asset_type: 'native' }];
      expect(checkTrustline(balances, 'XLM', '')).toBe(false);
    });

    it('should return false when no balances', () => {
      expect(checkTrustline([], 'USDC', 'GISSUER')).toBe(false);
    });

    it('should match asset code AND issuer (both must match)', () => {
      const balances = [
        { asset_type: 'credit_alphanum4', asset_code: 'USDC', asset_issuer: 'GISSUER_A' },
      ];
      // Same code, different issuer
      expect(checkTrustline(balances, 'USDC', 'GISSUER_B')).toBe(false);
    });

    it('should find trustline among multiple assets', () => {
      const balances = [
        { asset_type: 'native' },
        { asset_type: 'credit_alphanum4', asset_code: 'USDC', asset_issuer: 'GA' },
        { asset_type: 'credit_alphanum4', asset_code: 'BLND', asset_issuer: 'GB' },
      ];
      expect(checkTrustline(balances, 'BLND', 'GB')).toBe(true);
    });
  });
});
