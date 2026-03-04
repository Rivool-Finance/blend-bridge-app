import { useEffect, useState } from 'react';
import { usePrivy } from '@privy-io/react-auth';
import { useExportWallet } from '@privy-io/react-auth/extended-chains';
import { useWallet } from '../contexts/WalletContext';
import { getWalletBalances } from '../services/api';

export function WalletInfo() {
  const { stellarAddress, refreshKey } = useWallet();
  const [xlmBalance, setXlmBalance] = useState<string>('Loading...');
  const [usdcBalance, setUsdcBalance] = useState<string>('0');
  const [hasUsdcTrustline, setHasUsdcTrustline] = useState<boolean | null>(null);
  const { getAccessToken } = usePrivy();
  const { exportWallet } = useExportWallet();

  const handleExportWallet = async () => {
    if (!stellarAddress) return;
    try {
      await exportWallet({ address: stellarAddress });
    } catch {
      // Export errors are shown by Privy's own UI
    }
  };

  useEffect(() => {
    if (!stellarAddress) return;
    async function loadBalance() {
      try {
        const token = await getAccessToken();
        if (!token) return;
        const balances = await getWalletBalances(token, stellarAddress!);
        const native = balances.find((b) => b.asset === 'XLM');
        const usdc = balances.find((b) => b.asset === 'USDC');
        setXlmBalance(native ? native.balance : '0');
        setUsdcBalance(usdc ? usdc.balance : '0');
        setHasUsdcTrustline(!!usdc);
      } catch {
        setXlmBalance('—');
        setUsdcBalance('—');
        setHasUsdcTrustline(false);
      }
    }
    loadBalance();
  }, [stellarAddress, refreshKey, getAccessToken]);

  return (
    <div className="bg-gradient-to-br from-brand via-brand to-brand-dark rounded-xl p-6 text-white shadow-lg shadow-brand/20">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-white/70 mb-1">Wallet Address</p>
          <p className="text-sm text-white/90 break-all leading-relaxed font-mono">
            {stellarAddress}
          </p>
          <button
            onClick={handleExportWallet}
            className="mt-3 text-xs text-white/60 hover:text-white transition-colors cursor-pointer underline underline-offset-2"
          >
            Export Private Key
          </button>
        </div>
        <div className="text-left sm:text-right flex-shrink-0 space-y-2">
          <div>
            <div className="flex items-center gap-1.5 justify-start sm:justify-end mb-1">
              <p className="text-xs font-medium text-white/70">USDC Balance</p>
              {hasUsdcTrustline !== null && (
                <span
                  title={hasUsdcTrustline ? 'USDC trustline active' : 'No USDC trustline — will be created on first bridge'}
                  className={`inline-block w-2 h-2 rounded-full ${hasUsdcTrustline ? 'bg-green-400' : 'bg-yellow-400'}`}
                />
              )}
            </div>
            <p className="text-3xl font-extrabold tracking-tight">{usdcBalance}</p>
          </div>
          <div>
            <p className="text-xs font-medium text-white/70 mb-0.5">XLM Balance</p>
            <p className="text-base font-semibold text-white/80">{xlmBalance}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
