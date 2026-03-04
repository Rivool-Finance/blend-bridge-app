import { useState, useEffect, useCallback } from 'react';
import { usePrivy } from '@privy-io/react-auth';
import { getUserPosition } from '../services/api';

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

export function useUserPosition(stellarAddress: string | null, refreshKey?: number) {
  const { getAccessToken } = usePrivy();
  const [position, setPosition] = useState<UserPosition | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchPosition = useCallback(async () => {
    if (!stellarAddress) return;

    setLoading(true);
    setError(null);

    try {
      const token = await getAccessToken();
      if (!token) throw new Error('Not authenticated');

      const data = await getUserPosition(token, stellarAddress);
      setPosition(data);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to fetch position';
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [stellarAddress, getAccessToken]);

  useEffect(() => {
    fetchPosition();
  }, [fetchPosition, refreshKey]);

  return { position, loading, error, refetch: fetchPosition };
}
