import { useState } from 'react';
import { useWallet } from '../contexts/WalletContext';
import { useTransaction } from '../hooks/useTransaction';
import { useBlendData } from '../contexts/BlendDataContext';
import { getAssetName } from '../utils/assets';

export function WithdrawForm() {
  const { stellarAddress, signRawHash, triggerRefresh } = useWallet();
  const [amount, setAmount] = useState('');
  const [selectedAsset, setSelectedAsset] = useState('');
  const { position, refetchPosition: refetch } = useBlendData();
  const { execute, loading, error, txHash, status } = useTransaction(signRawHash);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAsset || !amount || !stellarAddress) return;

    try {
      await execute('withdraw', {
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

  const selectedPosition = position?.positions.find((p) => p.assetId === selectedAsset);
  const maxAmount = selectedPosition?.supplyBalance || 0;

  const handleMax = () => {
    if (maxAmount > 0) {
      // Truncate down to 7 decimals (avoid rounding up beyond actual balance)
      const truncated = Math.floor(maxAmount * 1e7) / 1e7;
      setAmount(truncated.toString());
    }
  };

  if (!position || position.positions.length === 0) {
    return (
      <div className="bg-surface rounded-xl border border-divider p-5">
        <h2 className="text-sm font-bold text-foreground mb-3">Withdraw from Blend Pool</h2>
        <p className="text-sm text-muted">No active positions to withdraw from.</p>
      </div>
    );
  }

  return (
    <div className="bg-surface rounded-xl border border-divider">
      <div className="p-5 border-b border-divider">
        <h2 className="text-sm font-bold text-foreground">Withdraw from Blend Pool</h2>
      </div>

      <form onSubmit={handleSubmit} className="p-5 space-y-4">
        <div>
          <label className="block text-xs font-medium text-muted mb-2">Asset</label>
          <select
            value={selectedAsset}
            onChange={(e) => {
              setSelectedAsset(e.target.value);
              setAmount('');
            }}
            className="w-full"
          >
            <option value="">Select an asset</option>
            {position.positions
              .filter((p) => p.supplyBalance > 0)
              .map((p) => (
                <option key={p.assetId} value={p.assetId}>
                  {getAssetName(p.assetId)} - Balance: {p.supplyBalance.toFixed(4)}
                </option>
              ))}
          </select>
        </div>

        <div>
          <div className="flex justify-between items-center mb-2">
            <label className="text-xs font-medium text-muted">Amount</label>
            {maxAmount > 0 && (
              <button
                type="button"
                onClick={handleMax}
                className="text-xs text-brand hover:text-brand-dark transition-colors cursor-pointer font-medium"
              >
                Max: {maxAmount.toFixed(4)}
              </button>
            )}
          </div>
          <input
            type="text"
            inputMode="decimal"
            value={amount}
            onChange={(e) => {
              const value = e.target.value.replace(/[^0-9.,]/g, '').replace(',', '.');
              setAmount(value);
            }}
            placeholder="0.00"
            className="w-full"
          />
        </div>

        <button
          type="submit"
          disabled={loading || !selectedAsset || !amount || parseFloat(amount) <= 0 || parseFloat(amount) > maxAmount}
          className="w-full py-3 bg-danger text-white rounded-xl font-semibold text-sm hover:bg-danger/90 disabled:opacity-40 cursor-pointer transition-colors"
        >
          {loading ? (status || 'Processing...') : 'Withdraw from Blend'}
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
  );
}
