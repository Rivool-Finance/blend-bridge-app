import { usePrivy } from '@privy-io/react-auth';
import { useEffect, useState } from 'react';
import { getPoolInfo as apiGetPoolInfo } from '../services/api';

interface ReserveInfo {
  assetId: string;
  supplyApy: number;
  borrowApy: number;
  totalSupply: number;
  totalLiabilities: number;
}

export interface PoolInfoData {
  totalSupply: number;
  totalBorrowed: number;
  reserves: ReserveInfo[];
}

export function useBlendPool(refreshKey?: number) {
  const { getAccessToken } = usePrivy();
  const [poolInfo, setPoolInfo] = useState<PoolInfoData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function fetchPool() {
      try {
        const token = await getAccessToken();
        if (!token || cancelled) return;

        const data = await apiGetPoolInfo(token);
        if (!cancelled) setPoolInfo(data);
      } catch (err: unknown) {
        if (!cancelled) {
          const message = err instanceof Error ? err.message : 'Failed to fetch pool info';
          setError(message);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    fetchPool();
    return () => { cancelled = true; };
  }, [getAccessToken, refreshKey]);

  return { poolInfo, loading, error };
}
