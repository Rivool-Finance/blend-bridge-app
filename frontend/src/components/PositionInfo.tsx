import { useBlendData } from '../contexts/BlendDataContext';
import { getAssetName } from '../utils/assets';

export function PositionInfo() {
  const { position, isLoadingPosition: loading, positionError: error } = useBlendData();

  if (loading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[1, 2, 3].map((i) => (
          <div key={i} className="bg-surface rounded-xl border border-divider p-4 animate-pulse">
            <div className="h-3 w-16 bg-surface-muted rounded mb-3" />
            <div className="h-7 w-24 bg-surface-muted rounded" />
          </div>
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-danger-light rounded-xl border border-danger/20 p-4">
        <p className="text-sm text-danger">{error}</p>
      </div>
    );
  }

  const totalSupplied = position?.totalSupplied || 0;
  const totalBorrowed = position?.totalBorrowed || 0;
  const netValue = position?.netValue || 0;

  return (
    <div className="space-y-4">
      {/* KPI cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-surface rounded-xl border border-divider p-4">
          <p className="text-xs text-muted mb-1">Total Supplied</p>
          <p className="text-2xl font-bold text-foreground">${totalSupplied.toFixed(2)}</p>
        </div>
        <div className="bg-surface rounded-xl border border-divider p-4">
          <p className="text-xs text-muted mb-1">Total Borrowed</p>
          <p className="text-2xl font-bold text-danger">${totalBorrowed.toFixed(2)}</p>
        </div>
        <div className="bg-surface rounded-xl border border-divider p-4">
          <p className="text-xs text-muted mb-1">Net Value</p>
          <p className="text-2xl font-bold text-foreground">${netValue.toFixed(2)}</p>
        </div>
      </div>

      {/* Active positions detail */}
      {position && position.positions.length > 0 && (
        <div className="bg-surface rounded-xl border border-divider">
          <div className="px-5 py-3 border-b border-divider">
            <p className="text-xs font-semibold text-muted uppercase tracking-wide">Active Positions</p>
          </div>
          <div className="divide-y divide-divider">
            {position.positions.map((pos) => (
              <div key={pos.assetId} className="flex justify-between items-center px-5 py-3">
                <div>
                  <p className="text-sm font-semibold text-foreground">
                    {getAssetName(pos.assetId)}
                  </p>
                  <p className="text-xs text-muted mt-0.5">
                    APY {(pos.supplyApy * 100).toFixed(2)}%
                  </p>
                </div>
                <div className="text-right space-y-0.5">
                  {pos.supplyBalance > 0 && (
                    <p className="text-sm font-semibold text-success">
                      +{pos.supplyBalance.toFixed(4)} supplied
                    </p>
                  )}
                  {pos.borrowBalance > 0 && (
                    <p className="text-sm font-semibold text-danger">
                      -{pos.borrowBalance.toFixed(4)} borrowed
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
