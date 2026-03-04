import { useState } from 'react';
import { useWallet } from '../contexts/WalletContext';
import { useTransaction } from '../hooks/useTransaction';
import { useBlendData } from '../contexts/BlendDataContext';
import { getAssetName } from '../utils/assets';

export function BorrowForm() {
  const { stellarAddress, signRawHash, triggerRefresh } = useWallet();
  const [amount, setAmount] = useState('');
  const [selectedAsset, setSelectedAsset] = useState('');
  const { poolInfo, position } = useBlendData();
  const { execute, loading, error, txHash, status } = useTransaction(signRawHash);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAsset || !amount || !stellarAddress) return;

    try {
      await execute('borrow', {
        stellarAddress,
        assetId: selectedAsset,
        amount,
      });
      setAmount('');
      setSelectedAsset('');
      triggerRefresh();
    } catch {
      // Error already handled in hook
    }
  };

  // LTV ratio — ideally fetched from pool's c_factor per reserve via Blend SDK
  const LTV_RATIO = 0.7;
  const totalCollateralUsd = position?.totalSupplied || 0;
  const maxBorrowUsd = totalCollateralUsd * LTV_RATIO;
  const currentBorrowUsd = position?.totalBorrowed || 0;
  const availableToBorrowUsd = Math.max(0, maxBorrowUsd - currentBorrowUsd);

  return (
    <div className="bg-surface rounded-xl border border-divider">
      <div className="p-5 border-b border-divider">
        <h2 className="text-sm font-bold text-foreground">Borrow from Blend Pool</h2>
      </div>

      <div className="p-5 space-y-4">
        {/* Collateral Info */}
        <div className="grid grid-cols-2 gap-3">
          <div className="bg-surface-muted rounded-lg p-3">
            <p className="text-xs text-muted mb-1">Your Collateral</p>
            <p className="text-lg font-bold text-foreground">${totalCollateralUsd.toFixed(2)}</p>
          </div>
          <div className="bg-surface-muted rounded-lg p-3">
            <p className="text-xs text-muted mb-1">Available to Borrow</p>
            <p className="text-lg font-bold text-brand">${availableToBorrowUsd.toFixed(2)}</p>
          </div>
        </div>

        {totalCollateralUsd === 0 && (
          <div className="bg-warning-light border border-warning/20 rounded-lg px-4 py-2.5">
            <p className="text-xs text-warning">
              You need to deposit collateral first before borrowing.
            </p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-muted mb-2">Asset to Borrow</label>
            <select
              value={selectedAsset}
              onChange={(e) => setSelectedAsset(e.target.value)}
              className="w-full"
            >
              <option value="">Select an asset</option>
              {poolInfo?.reserves.map((r) => (
                <option key={r.assetId} value={r.assetId}>
                  {getAssetName(r.assetId)} - Borrow APY: {(r.borrowApy * 100).toFixed(2)}%
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-muted mb-2">Amount</label>
            <div className="relative">
              <input
                type="text"
                inputMode="decimal"
                value={amount}
                onChange={(e) => {
                  const value = e.target.value.replace(/[^0-9.,]/g, '').replace(',', '.');
                  setAmount(value);
                }}
                placeholder="0.00"
                className="w-full pr-16 text-right"
              />
              <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs text-subtle">
                {selectedAsset ? getAssetName(selectedAsset) : ''}
              </span>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading || !selectedAsset || !amount || totalCollateralUsd === 0}
            className="w-full py-3 bg-warning text-white rounded-xl font-semibold text-sm hover:bg-warning/90 disabled:opacity-40 cursor-pointer transition-colors"
          >
            {loading ? (status || 'Processing...') : 'Borrow from Blend'}
          </button>

          {error && (
            <div className="bg-danger-light border border-danger/20 rounded-lg px-4 py-2.5">
              <p className="text-xs text-danger">{error}</p>
            </div>
          )}
          {txHash && (
            <div className="bg-brand-light border border-brand/20 rounded-lg px-4 py-2.5">
              <p className="text-xs text-brand">
                Success! TX: {txHash.substring(0, 16)}...
              </p>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
