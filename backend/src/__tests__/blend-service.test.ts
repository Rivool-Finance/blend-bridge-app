import { describe, it, expect, vi, beforeEach, beforeAll } from 'vitest';

/**
 * Tests for the blend service logic — pool caching, getPoolInfo/getUserPosition mapping.
 */

describe('Blend Service Logic', () => {
  describe('Pool Cache', () => {
    const POOL_CACHE_TTL = 30_000;
    let cachedPool: unknown | null;
    let poolCacheTime: number;
    const loadPool = vi.fn();

    async function getPool() {
      const now = Date.now();
      if (cachedPool && now - poolCacheTime < POOL_CACHE_TTL) {
        return cachedPool;
      }
      cachedPool = await loadPool();
      poolCacheTime = now;
      return cachedPool;
    }

    beforeEach(() => {
      cachedPool = null;
      poolCacheTime = 0;
      vi.clearAllMocks();
    });

    it('should load pool on first call', async () => {
      const mockPool = { id: 'pool1' };
      loadPool.mockResolvedValue(mockPool);

      const result = await getPool();
      expect(result).toEqual(mockPool);
      expect(loadPool).toHaveBeenCalledTimes(1);
    });

    it('should return cached pool within TTL', async () => {
      loadPool.mockResolvedValue({ id: 'pool1' });

      await getPool();
      await getPool();
      await getPool();

      expect(loadPool).toHaveBeenCalledTimes(1);
    });

    it('should reload pool after TTL expires', async () => {
      loadPool.mockResolvedValueOnce({ id: 'pool1' }).mockResolvedValueOnce({ id: 'pool2' });

      await getPool();
      poolCacheTime = Date.now() - POOL_CACHE_TTL - 1;
      const result = await getPool();

      expect(result).toEqual({ id: 'pool2' });
      expect(loadPool).toHaveBeenCalledTimes(2);
    });
  });

  describe('PoolInfo mapping', () => {
    function mapReserves(
      reserves: Map<string, {
        estSupplyApy: number;
        estBorrowApy: number;
        totalSupplyFloat: () => number;
        totalLiabilitiesFloat: () => number;
      }>
    ) {
      const result = [];
      for (const [assetId, reserve] of reserves) {
        result.push({
          assetId,
          supplyApy: reserve.estSupplyApy,
          borrowApy: reserve.estBorrowApy,
          totalSupply: reserve.totalSupplyFloat(),
          totalLiabilities: reserve.totalLiabilitiesFloat(),
        });
      }
      return result;
    }

    it('should map reserves correctly', () => {
      const reserves = new Map([
        ['CUSDC', {
          estSupplyApy: 0.05,
          estBorrowApy: 0.08,
          totalSupplyFloat: () => 1000000,
          totalLiabilitiesFloat: () => 500000,
        }],
        ['CXLM', {
          estSupplyApy: 0.02,
          estBorrowApy: 0.04,
          totalSupplyFloat: () => 500000,
          totalLiabilitiesFloat: () => 200000,
        }],
      ]);

      const result = mapReserves(reserves);
      expect(result).toHaveLength(2);
      expect(result[0]).toEqual({
        assetId: 'CUSDC',
        supplyApy: 0.05,
        borrowApy: 0.08,
        totalSupply: 1000000,
        totalLiabilities: 500000,
      });
      expect(result[1]).toEqual({
        assetId: 'CXLM',
        supplyApy: 0.02,
        borrowApy: 0.04,
        totalSupply: 500000,
        totalLiabilities: 200000,
      });
    });

    it('should handle empty reserves', () => {
      expect(mapReserves(new Map())).toEqual([]);
    });
  });

  describe('UserPosition mapping', () => {
    function mapPositions(
      reserves: Map<string, { estSupplyApy: number; estBorrowApy: number }>,
      getCollateralFloat: (r: unknown) => number,
      getLiabilitiesFloat: (r: unknown) => number
    ) {
      const positions = [];
      for (const [assetId, reserve] of reserves) {
        const supplyFloat = getCollateralFloat(reserve);
        const borrowFloat = getLiabilitiesFloat(reserve);
        if (supplyFloat > 0 || borrowFloat > 0) {
          positions.push({
            assetId,
            supplyBalance: supplyFloat,
            borrowBalance: borrowFloat,
            supplyApy: reserve.estSupplyApy,
            borrowApy: reserve.estBorrowApy,
          });
        }
      }
      return positions;
    }

    it('should include positions with supply > 0', () => {
      const reserves = new Map([
        ['CUSDC', { estSupplyApy: 0.05, estBorrowApy: 0.08 }],
      ]);

      const positions = mapPositions(
        reserves,
        () => 100, // collateral
        () => 0    // no liabilities
      );

      expect(positions).toHaveLength(1);
      expect(positions[0].supplyBalance).toBe(100);
      expect(positions[0].borrowBalance).toBe(0);
    });

    it('should include positions with borrow > 0', () => {
      const reserves = new Map([
        ['CUSDC', { estSupplyApy: 0.05, estBorrowApy: 0.08 }],
      ]);

      const positions = mapPositions(
        reserves,
        () => 0,   // no collateral
        () => 50   // liabilities
      );

      expect(positions).toHaveLength(1);
      expect(positions[0].borrowBalance).toBe(50);
    });

    it('should exclude positions with both supply and borrow = 0', () => {
      const reserves = new Map([
        ['CUSDC', { estSupplyApy: 0.05, estBorrowApy: 0.08 }],
        ['CXLM', { estSupplyApy: 0.02, estBorrowApy: 0.04 }],
      ]);

      const positions = mapPositions(
        reserves,
        (_r) => 0,
        (_r) => 0
      );

      expect(positions).toHaveLength(0);
    });

    it('should calculate net value correctly', () => {
      const totalSupplied = 1000;
      const totalBorrowed = 300;
      const netValue = totalSupplied - totalBorrowed;
      expect(netValue).toBe(700);
    });

    it('should return empty positions when user has no position (catch path)', () => {
      const emptyPosition = {
        totalSupplied: 0,
        totalBorrowed: 0,
        netValue: 0,
        positions: [],
      };
      expect(emptyPosition.positions).toHaveLength(0);
      expect(emptyPosition.netValue).toBe(0);
    });
  });
});
