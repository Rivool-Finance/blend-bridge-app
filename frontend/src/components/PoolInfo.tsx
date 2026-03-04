import { useBlendData } from '../contexts/BlendDataContext';
import { getAssetName } from '../utils/assets';

function formatAmount(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(2)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(2)}K`;
  return value.toFixed(2);
}

export function PoolInfo() {
  const { poolInfo, isLoadingPool: loading, poolError: error } = useBlendData();

  if (loading) {
    return (
      <div className="bg-surface rounded-xl p-6 border border-divider">
        <div className="flex items-center gap-2">
          <div className="w-4 h-4 border-2 border-brand border-t-transparent rounded-full animate-spin" />
          <p className="text-sm text-muted">Loading pool data...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-surface rounded-xl p-6 border border-danger/30">
        <p className="text-sm text-danger">Error: {error}</p>
      </div>
    );
  }

  if (!poolInfo) return null;

  return (
    <div className="bg-surface rounded-xl border border-divider h-full">
      <div className="p-5 border-b border-divider flex items-center justify-between">
        <h2 className="text-sm font-bold text-foreground">Blend Pool</h2>
        <span className="text-xs text-muted bg-surface-muted px-2 py-1 rounded-md">Fixed Pool V2</span>
      </div>

      <div className="p-5 space-y-5">
        {/* Summary stats */}
        <div className="grid grid-cols-2 gap-3">
          <div className="bg-surface-muted rounded-lg p-3">
            <p className="text-xs text-muted mb-1">Total Supplied</p>
            <p className="text-lg font-bold text-foreground">${poolInfo.totalSupply.toFixed(2)}</p>
          </div>
          <div className="bg-surface-muted rounded-lg p-3">
            <p className="text-xs text-muted mb-1">Total Borrowed</p>
            <p className="text-lg font-bold text-foreground">${poolInfo.totalBorrowed.toFixed(2)}</p>
          </div>
        </div>

        {/* Reserves */}
        <div>
          <p className="text-xs font-semibold text-muted uppercase tracking-wide mb-3">Reserves</p>
          <div className="space-y-2">
            {poolInfo.reserves.map((reserve) => (
              <div
                key={reserve.assetId}
                className="bg-surface-muted rounded-lg px-4 py-3 hover:bg-surface-alt transition-colors"
              >
                <div className="flex justify-between items-center mb-2">
                  <span className="text-sm font-semibold text-foreground">
                    {getAssetName(reserve.assetId)}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <p className="text-[0.65rem] text-muted uppercase tracking-wide">Supply</p>
                    <p className="text-sm font-bold text-foreground">
                      {formatAmount(reserve.totalSupply)} {getAssetName(reserve.assetId)}
                    </p>
                    <p className="text-xs text-success font-semibold">
                      {(reserve.supplyApy * 100).toFixed(2)}% APY
                    </p>
                  </div>
                  <div>
                    <p className="text-[0.65rem] text-muted uppercase tracking-wide">Borrow</p>
                    <p className="text-sm font-bold text-foreground">
                      {formatAmount(reserve.totalLiabilities)} {getAssetName(reserve.assetId)}
                    </p>
                    <p className="text-xs text-danger font-semibold">
                      {(reserve.borrowApy * 100).toFixed(2)}% APY
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
