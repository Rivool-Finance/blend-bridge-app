import { createContext, useContext, useEffect, useState, useCallback, useRef, type ReactNode } from 'react';
import { usePrivy } from '@privy-io/react-auth';
import { useStellarWallet } from '../hooks/useStellarWallet';
import { useFundWallet } from '../hooks/useFundWallet';
import { getWalletBalances } from '../services/api';

interface WalletContextValue {
  stellarAddress: string | null;
  signRawHash: (params: { hash: string }) => Promise<{ signature: string }>;
  isInitializing: boolean;
  refreshKey: number;
  triggerRefresh: () => void;
}

const WalletContext = createContext<WalletContextValue | null>(null);

export function WalletProvider({ children }: { children: ReactNode }) {
  const { getAccessToken } = usePrivy();
  const { stellarAddress, isCreating, ensureStellarWallet, signRawHash } = useStellarWallet();
  const { fund, loading: fundingLoading } = useFundWallet();
  const [initDone, setInitDone] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const initStartedRef = useRef(false);

  const triggerRefresh = useCallback(() => {
    setRefreshKey((k) => k + 1);
  }, []);

  useEffect(() => {
    if (initStartedRef.current) return;
    initStartedRef.current = true;

    async function initWallet() {
      const address = await ensureStellarWallet();
      if (!address) return;

      try {
        const token = await getAccessToken();
        if (token) {
          const balances = await getWalletBalances(token, address);
          const xlm = balances.find((b) => b.asset === 'XLM');
          const hasXlm = xlm && parseFloat(xlm.balance) > 0;

          if (!hasXlm) {
            await fund(address);
          }
        }
      } catch {
        // Init errors are non-fatal — wallet will retry on next render
      }
      setInitDone(true);
      setRefreshKey((k) => k + 1);
    }

    initWallet();
  }, [ensureStellarWallet, fund, getAccessToken]);

  const isInitializing = isCreating || (fundingLoading && !initDone);

  if (isCreating) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen gap-3">
        <div className="w-6 h-6 border-2 border-brand border-t-transparent rounded-full animate-spin" />
        <p className="text-sm text-muted">Creating your Stellar wallet...</p>
      </div>
    );
  }

  if (fundingLoading && !initDone) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen gap-3">
        <div className="w-6 h-6 border-2 border-brand border-t-transparent rounded-full animate-spin" />
        <p className="text-sm text-muted">Funding your wallet with XLM...</p>
      </div>
    );
  }

  return (
    <WalletContext.Provider
      value={{ stellarAddress, signRawHash, isInitializing, refreshKey, triggerRefresh }}
    >
      {children}
    </WalletContext.Provider>
  );
}

export function useWallet(): WalletContextValue {
  const ctx = useContext(WalletContext);
  if (!ctx) throw new Error('useWallet must be used within WalletProvider');
  return ctx;
}
