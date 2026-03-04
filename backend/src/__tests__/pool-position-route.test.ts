import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';

vi.mock('../services/blend.js', () => ({
  getPoolInfo: vi.fn(),
  getUserPosition: vi.fn(),
}));

import { getPoolInfo, getUserPosition } from '../services/blend.js';

const mockedGetPoolInfo = getPoolInfo as unknown as Mock;
const mockedGetUserPosition = getUserPosition as unknown as Mock;

const VALID_ADDRESS = 'GAAZI4TCR3TY5OJHCTJC2A4QSY6CJWJH5IAJTGKIN2ER7LBNVKOCCWN7';

// Simulate pool route handler logic (with 60s cache)
let cachedPoolInfo: unknown | null = null;
let cacheTimestamp = 0;
const CACHE_TTL_MS = 60_000;

async function handleGetPoolInfo() {
  try {
    const now = Date.now();
    if (cachedPoolInfo && now - cacheTimestamp < CACHE_TTL_MS) {
      return { status: 200, body: cachedPoolInfo };
    }

    const poolInfo = await mockedGetPoolInfo();
    cachedPoolInfo = poolInfo;
    cacheTimestamp = now;

    return { status: 200, body: poolInfo };
  } catch {
    return { status: 500, body: { error: 'Failed to fetch pool info' } };
  }
}

// Simulate position route handler logic
async function handleGetPosition(stellarAddress: string) {
  try {
    if (!/^G[A-Z2-7]{55}$/.test(stellarAddress)) {
      return { status: 400, body: { error: 'Invalid Stellar address format' } };
    }

    const position = await mockedGetUserPosition(stellarAddress);
    return { status: 200, body: position };
  } catch {
    return { status: 500, body: { error: 'Failed to fetch user position' } };
  }
}

describe('Pool Route Handler', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    cachedPoolInfo = null;
    cacheTimestamp = 0;
  });

  it('should return pool info on success', async () => {
    const mockPool = {
      totalSupply: 1000000,
      totalBorrowed: 500000,
      reserves: [{ assetId: 'CUSDC', supplyApy: 0.05, borrowApy: 0.08, totalSupply: 1000000, totalLiabilities: 500000 }],
    };
    mockedGetPoolInfo.mockResolvedValue(mockPool);

    const result = await handleGetPoolInfo();
    expect(result.status).toBe(200);
    expect(result.body).toEqual(mockPool);
  });

  it('should return cached pool info within TTL', async () => {
    const mockPool = { totalSupply: 100, totalBorrowed: 50, reserves: [] };
    mockedGetPoolInfo.mockResolvedValue(mockPool);

    // First call — fetches
    await handleGetPoolInfo();
    expect(mockedGetPoolInfo).toHaveBeenCalledTimes(1);

    // Second call — uses cache
    const result = await handleGetPoolInfo();
    expect(result.status).toBe(200);
    expect(result.body).toEqual(mockPool);
    expect(mockedGetPoolInfo).toHaveBeenCalledTimes(1); // still only 1 call
  });

  it('should refresh cache after TTL expires', async () => {
    const pool1 = { totalSupply: 100, totalBorrowed: 50, reserves: [] };
    const pool2 = { totalSupply: 200, totalBorrowed: 100, reserves: [] };
    mockedGetPoolInfo.mockResolvedValueOnce(pool1).mockResolvedValueOnce(pool2);

    await handleGetPoolInfo();

    // Expire cache
    cacheTimestamp = Date.now() - CACHE_TTL_MS - 1;

    const result = await handleGetPoolInfo();
    expect(result.status).toBe(200);
    expect(result.body).toEqual(pool2);
    expect(mockedGetPoolInfo).toHaveBeenCalledTimes(2);
  });

  it('should return 500 if getPoolInfo throws', async () => {
    mockedGetPoolInfo.mockRejectedValue(new Error('RPC error'));

    const result = await handleGetPoolInfo();
    expect(result.status).toBe(500);
    expect(result.body).toEqual({ error: 'Failed to fetch pool info' });
  });
});

describe('Position Route Handler', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should return 400 for invalid Stellar address', async () => {
    const result = await handleGetPosition('invalid');
    expect(result.status).toBe(400);
    expect(result.body).toEqual({ error: 'Invalid Stellar address format' });
  });

  it('should return 400 for address missing G prefix', async () => {
    const result = await handleGetPosition('HAAZI4TCR3TY5OJHCTJC2A4QSY6CJWJH5IAJTGKIN2ER7LBNVKOCCWN7');
    expect(result.status).toBe(400);
  });

  it('should return user position on success', async () => {
    const mockPosition = {
      totalSupplied: 1000,
      totalBorrowed: 500,
      netValue: 500,
      positions: [
        { assetId: 'CUSDC', supplyBalance: 1000, borrowBalance: 500, supplyApy: 0.05, borrowApy: 0.08 },
      ],
    };
    mockedGetUserPosition.mockResolvedValue(mockPosition);

    const result = await handleGetPosition(VALID_ADDRESS);
    expect(result.status).toBe(200);
    expect(result.body).toEqual(mockPosition);
    expect(mockedGetUserPosition).toHaveBeenCalledWith(VALID_ADDRESS);
  });

  it('should return empty position for user with no positions', async () => {
    const emptyPosition = { totalSupplied: 0, totalBorrowed: 0, netValue: 0, positions: [] };
    mockedGetUserPosition.mockResolvedValue(emptyPosition);

    const result = await handleGetPosition(VALID_ADDRESS);
    expect(result.status).toBe(200);
    expect(result.body).toEqual(emptyPosition);
  });

  it('should return 500 if getUserPosition throws', async () => {
    mockedGetUserPosition.mockRejectedValue(new Error('RPC error'));

    const result = await handleGetPosition(VALID_ADDRESS);
    expect(result.status).toBe(500);
    expect(result.body).toEqual({ error: 'Failed to fetch user position' });
  });
});
