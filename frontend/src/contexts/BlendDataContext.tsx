import { createContext, useContext, type ReactNode } from 'react';
import { useBlendPool, type PoolInfoData } from '../hooks/useBlendPool';
import { useUserPosition, type UserPosition } from '../hooks/useUserPosition';
import { useWallet } from './WalletContext';

interface BlendDataContextValue {
  poolInfo: PoolInfoData | null;
  isLoadingPool: boolean;
  poolError: string | null;
  position: UserPosition | null;
  isLoadingPosition: boolean;
  positionError: string | null;
  refetchPosition: () => void;
}

const BlendDataContext = createContext<BlendDataContextValue | null>(null);

export function BlendDataProvider({ children }: { children: ReactNode }) {
  const { stellarAddress, refreshKey } = useWallet();

  const { poolInfo, loading: isLoadingPool, error: poolError } = useBlendPool(refreshKey);
  const { position, loading: isLoadingPosition, error: positionError, refetch: refetchPosition } = useUserPosition(stellarAddress, refreshKey);

  return (
    <BlendDataContext.Provider value={{ poolInfo, isLoadingPool, poolError, position, isLoadingPosition, positionError, refetchPosition }}>
      {children}
    </BlendDataContext.Provider>
  );
}

export function useBlendData(): BlendDataContextValue {
  const ctx = useContext(BlendDataContext);
  if (!ctx) throw new Error('useBlendData must be used within BlendDataProvider');
  return ctx;
}
