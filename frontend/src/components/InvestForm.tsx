import { useState } from 'react';
import { useWallet } from '../contexts/WalletContext';
import { useTransaction } from '../hooks/useTransaction';
import { useBlendData } from '../contexts/BlendDataContext';
import { getAssetName } from '../utils/assets';

export function InvestForm() {
  const { stellarAddress, signRawHash, triggerRefresh } = useWallet();
  const [amount, setAmount] = useState('');
  const [selectedAsset, setSelectedAsset] = useState('');
  const { poolInfo } = useBlendData();

  const { execute, loading, error, txHash, status } = useTransaction(signRawHash);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAsset || !amount || !stellarAddress) return;

    try {
      await execute('deposit', {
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

  return (
    <div className="bg-surface rounded-xl border border-divider">
      <div className="p-5 border-b border-divider">
        <h2 className="text-sm font-bold text-foreground">Supply to Blend Pool</h2>
      </div>

      <form onSubmit={handleSubmit} className="p-5 space-y-4">
        <div>
          <label className="block text-xs font-medium text-muted mb-2">Asset</label>
          <select
            value={selectedAsset}
            onChange={(e) => setSelectedAsset(e.target.value)}
            className="w-full"
          >
            <option value="">Select an asset</option>
            {poolInfo?.reserves.map((r) => (
              <option key={r.assetId} value={r.assetId}>
                {getAssetName(r.assetId)} - APY: {(r.supplyApy * 100).toFixed(2)}%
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
          disabled={loading || !selectedAsset || !amount}
          className="w-full py-3 bg-gradient-to-b from-brand to-brand-dark text-white rounded-xl font-semibold text-sm shadow-md shadow-brand/20 hover:shadow-lg hover:shadow-brand/30 hover:-translate-y-0.5 disabled:opacity-40 disabled:hover:translate-y-0 disabled:hover:shadow-md cursor-pointer transition-all duration-200"
        >
          {loading ? (status || 'Processing...') : 'Supply to Blend'}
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
