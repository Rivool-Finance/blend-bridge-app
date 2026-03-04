import { useState } from 'react';
import { useWallet } from '../contexts/WalletContext';
import { useTransaction } from '../hooks/useTransaction';
import { useBlendData } from '../contexts/BlendDataContext';
import { getAssetName } from '../utils/assets';

export function RepayForm() {
  const { stellarAddress, signRawHash, triggerRefresh } = useWallet();
  const [amount, setAmount] = useState('');
  const [selectedAsset, setSelectedAsset] = useState('');
  const { position, refetchPosition: refetch } = useBlendData();
  const { execute, loading, error, txHash, status } = useTransaction(signRawHash);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAsset || !amount || !stellarAddress) return;

    try {
      await execute('repay', {
        stellarAddress,
        assetId: selectedAsset,
        amount,
      });
      setAmount('');
      setSelectedAsset('');
      refetch();
      triggerRefresh();
    } catch {
      // Error already handled in hook
    }
  };

  const borrowedPositions = position?.positions.filter((p) => p.borrowBalance > 0) || [];
  const selectedPosition = borrowedPositions.find((p) => p.assetId === selectedAsset);
  const maxRepay = selectedPosition?.borrowBalance || 0;

  const handleMax = () => {
    if (maxRepay > 0) {
      // Round up slightly to ensure full repayment
      const rounded = Math.ceil(maxRepay * 1e7) / 1e7;
      setAmount(rounded.toString());
    }
  };

  if (borrowedPositions.length === 0) {
    return (
      <div className="bg-surface rounded-xl border border-divider p-5">
        <h2 className="text-sm font-bold text-foreground mb-3">Repay Loan</h2>
        <p className="text-sm text-muted">You have no active loans to repay.</p>
      </div>
    );
  }

  return (
    <div className="bg-surface rounded-xl border border-divider">
      <div className="p-5 border-b border-divider">
        <h2 className="text-sm font-bold text-foreground">Repay Loan</h2>
      </div>

      <div className="p-5 space-y-4">
        {/* Debt Info */}
        <div className="bg-danger-light rounded-lg p-3">
          <p className="text-xs text-muted mb-1">Total Borrowed</p>
          <p className="text-lg font-bold text-danger">
            ${position?.totalBorrowed.toFixed(2) || '0.00'}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-muted mb-2">Loan to Repay</label>
            <select
              value={selectedAsset}
              onChange={(e) => {
                setSelectedAsset(e.target.value);
                setAmount('');
              }}
              className="w-full"
            >
              <option value="">Select a loan</option>
              {borrowedPositions.map((p) => (
                <option key={p.assetId} value={p.assetId}>
                  {getAssetName(p.assetId)} - Owed: {p.borrowBalance.toFixed(4)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="flex justify-between items-center mb-2">
              <label className="text-xs font-medium text-muted">Amount</label>
              {maxRepay > 0 && (
                <button
                  type="button"
                  onClick={handleMax}
                  className="text-xs text-brand hover:text-brand-dark transition-colors cursor-pointer font-medium"
                >
                  Max: {maxRepay.toFixed(4)}
                </button>
              )}
            </div>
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
            disabled={loading || !selectedAsset || !amount || parseFloat(amount) <= 0}
            className="w-full py-3 bg-info text-white rounded-xl font-semibold text-sm hover:bg-info/90 disabled:opacity-40 cursor-pointer transition-colors"
          >
            {loading ? (status || 'Processing...') : 'Repay Loan'}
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
