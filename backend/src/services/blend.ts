import { PoolV2, PoolEstimate, PoolUser, PositionsEstimate } from '@blend-capital/blend-sdk';
import { config } from '../config/env.js';

const network = {
  rpc: config.stellarRpcUrl,
  passphrase:
    config.stellarNetwork === 'testnet'
      ? 'Test SDF Network ; September 2015'
      : 'Public Global Stellar Network ; September 2015',
};

let cachedPool: PoolV2 | null = null;
let poolCacheTime = 0;
const POOL_CACHE_TTL = 30_000;

async function getPool(): Promise<PoolV2> {
  const now = Date.now();
  if (cachedPool && now - poolCacheTime < POOL_CACHE_TTL) {
    return cachedPool;
  }
  cachedPool = await PoolV2.load(network, config.blendPoolId);
  poolCacheTime = now;
  return cachedPool;
}

export interface ReserveInfo {
  assetId: string;
  supplyApy: number;
  borrowApy: number;
  totalSupply: number;
  totalLiabilities: number;
}

export interface PoolInfo {
  totalSupply: number;
  totalBorrowed: number;
  reserves: ReserveInfo[];
}

export async function getPoolInfo(): Promise<PoolInfo> {
  const pool = await PoolV2.load(network, config.blendPoolId);
  const poolOracle = await pool.loadOracle();
  const poolEstimate = PoolEstimate.build(pool.reserves, poolOracle);

  const reserves: ReserveInfo[] = [];
  for (const [assetId, reserve] of pool.reserves) {
    reserves.push({
      assetId,
      supplyApy: reserve.estSupplyApy,
      borrowApy: reserve.estBorrowApy,
      totalSupply: reserve.totalSupplyFloat(),
      totalLiabilities: reserve.totalLiabilitiesFloat(),
    });
  }

  return {
    totalSupply: poolEstimate.totalSupply,
    totalBorrowed: poolEstimate.totalBorrowed,
    reserves,
  };
}

export interface UserPositionInfo {
  assetId: string;
  supplyBalance: number;
  borrowBalance: number;
  supplyApy: number;
  borrowApy: number;
}

export interface UserPosition {
  totalSupplied: number;
  totalBorrowed: number;
  netValue: number;
  positions: UserPositionInfo[];
}

export async function getUserPosition(stellarAddress: string): Promise<UserPosition> {
  const pool = await getPool();
  const poolOracle = await pool.loadOracle();

  let poolUser: PoolUser | undefined;
  try {
    poolUser = await PoolUser.load(network, config.blendPoolId, pool, stellarAddress);
  } catch {
    // User has no position
    return {
      totalSupplied: 0,
      totalBorrowed: 0,
      netValue: 0,
      positions: [],
    };
  }

  const positionsEstimate = PositionsEstimate.build(pool, poolOracle, poolUser.positions);

  const positions: UserPositionInfo[] = [];

  for (const [assetId, reserve] of pool.reserves) {
    const supplyFloat = poolUser.getCollateralFloat(reserve);
    const borrowFloat = poolUser.getLiabilitiesFloat(reserve);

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

  return {
    totalSupplied: positionsEstimate.totalSupplied,
    totalBorrowed: positionsEstimate.totalBorrowed,
    netValue: positionsEstimate.totalSupplied - positionsEstimate.totalBorrowed,
    positions,
  };
}
