import { usePrivy } from '@privy-io/react-auth';
import { useState, useCallback } from 'react';
import { fundWallet as apiFundWallet } from '../services/api';

export function useFundWallet() {
  const { getAccessToken } = usePrivy();
  const [loading, setLoading] = useState(false);
  const [funded, setFunded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fund = useCallback(async (stellarAddress: string) => {
    setLoading(true);
    setError(null);

    try {
      const token = await getAccessToken();
      if (!token) throw new Error('Not authenticated');

      const data = await apiFundWallet(token, stellarAddress);
      setFunded(true);
      return data;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Funding failed';
      setError(message);
      throw err;
    } finally {
      setLoading(false);
    }
  }, [getAccessToken]);

  return { fund, loading, funded, error };
}
