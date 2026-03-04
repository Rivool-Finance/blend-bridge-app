import { useState, useEffect } from 'react';
import { useWallet } from '../contexts/WalletContext';
import { useMetaMask } from '../hooks/useMetaMask';
import { useBridge, STEP_LABELS, type BridgeStep } from '../hooks/useBridge';

type BridgeTab = 'invest' | 'redeem';

const PROGRESS_STEPS_INVEST: BridgeStep[] = [
  'quoting', 'ensuring_trustline', 'approving', 'bridging', 'waiting_bridge',
  'preparing_deposit', 'signing_deposit', 'submitting_deposit', 'done',
];

const PROGRESS_STEPS_DISINVEST: BridgeStep[] = [
  'withdrawing', 'signing_withdraw', 'submitting_withdraw',
  'preparing_bridge', 'signing_bridge', 'submitting_bridge', 'done',
];

function getStepIndex(step: BridgeStep, steps: BridgeStep[]): number {
  const idx = steps.indexOf(step);
  return idx >= 0 ? idx : -1;
}

function ProgressStepper({ step, steps }: { step: BridgeStep; steps: BridgeStep[] }) {
  const currentIdx = getStepIndex(step, steps);
  if (currentIdx < 0 && step !== 'error') return null;

  return (
    <div className="space-y-2">
      <div className="flex gap-1">
        {steps.map((s, i) => (
          <div
            key={s}
            className={`h-1.5 flex-1 rounded-full transition-all duration-300 ${
              i < currentIdx
                ? 'bg-brand'
                : i === currentIdx
                  ? 'bg-brand animate-pulse'
                  : 'bg-surface-muted'
            }`}
          />
        ))}
      </div>
      <p className="text-xs text-muted">
        {step === 'error' ? 'Failed' : STEP_LABELS[step]}
      </p>
    </div>
  );
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

export function BridgeCard() {
  const { stellarAddress, signRawHash, triggerRefresh } = useWallet();
  const metamask = useMetaMask();
  const bridge = useBridge();
  const [amount, setAmount] = useState('');
  const [activeTab, setActiveTab] = useState<BridgeTab>('invest');
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  // Count-up timer while bridge is loading
  useEffect(() => {
    if (!bridge.loading) {
      setElapsedSeconds(0);
      return;
    }
    const interval = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [bridge.loading]);

  const direction = activeTab === 'invest' ? 'base-to-stellar' : 'stellar-to-base';

  const handleFetchQuote = async () => {
    if (!amount || parseFloat(amount) <= 0) return;
    setQuoteLoading(true);
    try {
      await bridge.fetchQuote(amount, direction as 'base-to-stellar' | 'stellar-to-base');
    } finally {
      setQuoteLoading(false);
    }
  };

  const handleInvest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!amount || !metamask.address || !stellarAddress) return;

    try {
      await bridge.invest(
        amount,
        stellarAddress,
        metamask.address,
        signRawHash,
        metamask.sendTransaction,
      );
      triggerRefresh();
      metamask.refreshBalance();
    } catch {
      // Error handled in hook
    }
  };

  const handleRedeem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!amount || !metamask.address) return;

    try {
      await bridge.redeem(
        amount,
        stellarAddress!,
        metamask.address,
        signRawHash,
      );
      triggerRefresh();
      metamask.refreshBalance();
    } catch {
      // Error handled in hook
    }
  };

  return (
    <div className="bg-surface rounded-xl border border-divider">
      {/* Header */}
      <div className="p-5 border-b border-divider">
        <h2 className="text-sm font-bold text-foreground">Bridge USDC (Base)</h2>
        <p className="text-xs text-muted mt-1">Bridge USDC between Base and Stellar via Allbridge</p>
      </div>

      <div className="p-5 space-y-4">
        {/* MetaMask Connection */}
        {!metamask.isConnected ? (
          <div className="text-center space-y-3">
            <p className="text-sm text-muted">Connect MetaMask to bridge USDC from Base network</p>
            <button
              onClick={metamask.connect}
              disabled={metamask.loading}
              className="w-full py-3 bg-[#f6851b] hover:bg-[#e2761b] text-white rounded-xl font-semibold text-sm shadow-md hover:shadow-lg hover:-translate-y-0.5 disabled:opacity-40 disabled:hover:translate-y-0 cursor-pointer transition-all duration-200"
            >
              {metamask.loading ? 'Connecting...' : 'Connect MetaMask'}
            </button>
            {metamask.error && (
              <p className="text-xs text-danger">{metamask.error}</p>
            )}
          </div>
        ) : (
          <>
            {/* Connected Info */}
            <div className="bg-surface-muted rounded-lg p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted">MetaMask</span>
                <button
                  onClick={metamask.disconnect}
                  className="text-xs text-muted hover:text-foreground cursor-pointer transition-colors"
                >
                  Disconnect
                </button>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-subtle font-mono">
                  {metamask.address?.slice(0, 6)}...{metamask.address?.slice(-4)}
                </span>
                <span className="text-sm font-bold text-foreground">
                  {parseFloat(metamask.balance).toFixed(2)} USDC
                </span>
              </div>
            </div>

            {/* Tab navigation */}
            <div className="bg-surface-muted rounded-lg p-1 flex gap-1">
              {(['invest', 'redeem'] as BridgeTab[]).map((tab) => (
                <button
                  key={tab}
                  onClick={() => { setActiveTab(tab); bridge.reset(); }}
                  className={`flex-1 px-3 py-2 rounded-md text-sm font-semibold transition-all duration-200 cursor-pointer ${
                    activeTab === tab
                      ? 'bg-brand text-white shadow-sm'
                      : 'text-muted hover:text-foreground'
                  }`}
                >
                  {tab === 'invest' ? 'Invest' : 'Redeem'}
                </button>
              ))}
            </div>

            {/* Amount Input */}
            <form onSubmit={activeTab === 'invest' ? handleInvest : handleRedeem} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-muted mb-2">Amount (USDC)</label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <input
                      type="text"
                      inputMode="decimal"
                      value={amount}
                      onChange={(e) => {
                        const value = e.target.value.replace(/[^0-9.,]/g, '').replace(',', '.');
                        setAmount(value);
                        // Clear stale quote when amount changes
                        if (bridge.quote) bridge.clearQuote();
                      }}
                      placeholder="0.00"
                      className="w-full pr-16 text-right"
                      disabled={bridge.loading}
                    />
                    <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs text-subtle">
                      USDC
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleFetchQuote}
                    disabled={bridge.loading || quoteLoading || !amount || parseFloat(amount) <= 0}
                    className="px-4 py-2 bg-surface-muted hover:bg-divider text-foreground rounded-xl text-xs font-semibold disabled:opacity-40 cursor-pointer transition-colors whitespace-nowrap"
                  >
                    {quoteLoading ? 'Loading...' : 'Calculate Fee'}
                  </button>
                </div>
              </div>

              {/* Fee breakdown */}
              {bridge.quote && (() => {
                const totalFee = parseFloat(bridge.quote.fee);
                const gasFee = parseFloat(bridge.quote.gasFee);
                const bridgeSpread = Math.max(0, totalFee - gasFee);
                return (
                  <div className="bg-surface-muted rounded-lg p-3 space-y-2">
                    <div className="flex justify-between text-xs">
                      <span className="text-muted">You will spend</span>
                      <span className="text-foreground font-semibold">{parseFloat(amount).toFixed(4)} USDC</span>
                    </div>
                    <div className="flex justify-between text-xs">
                      <span className="text-muted">Bridge gas fee</span>
                      <span className="text-danger font-semibold">-{gasFee.toFixed(4)} USDC</span>
                    </div>
                    {bridgeSpread > 0.0001 && (
                      <div className="flex justify-between text-xs">
                        <span className="text-muted">Bridge spread</span>
                        <span className="text-danger font-semibold">-{bridgeSpread.toFixed(4)} USDC</span>
                      </div>
                    )}
                    <div className="border-t border-divider pt-2 flex justify-between text-xs">
                      <span className="text-muted">You will receive</span>
                      <span className="text-brand font-bold">{parseFloat(bridge.quote.receiveAmount).toFixed(4)} USDC</span>
                    </div>
                    <div className="flex justify-between text-xs">
                      <span className="text-muted">Estimated time</span>
                      <span className="text-foreground">~3 min</span>
                    </div>
                  </div>
                );
              })()}

              {/* Progress stepper + timer */}
              {bridge.loading && (
                <div className="space-y-3">
                  <ProgressStepper
                    step={bridge.step}
                    steps={activeTab === 'invest' ? PROGRESS_STEPS_INVEST : PROGRESS_STEPS_DISINVEST}
                  />
                  <div className="flex items-center justify-between bg-surface-muted rounded-lg px-3 py-2">
                    <span className="text-xs text-muted">Elapsed</span>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-mono font-bold text-foreground">
                        {formatTime(elapsedSeconds)}
                      </span>
                      <span className="text-xs text-subtle">/ ~03:00</span>
                    </div>
                  </div>
                  {bridge.bridgeEvmTxHash && (
                    <a
                      href={`https://core.allbridge.io/history/BAS/${bridge.bridgeEvmTxHash}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block text-center text-xs text-brand hover:text-brand-dark underline transition-colors"
                    >
                      Track bridge on Allbridge Explorer
                    </a>
                  )}
                  {bridge.bridgeStellarTxHash && (
                    <a
                      href={`https://core.allbridge.io/history/SRB/${bridge.bridgeStellarTxHash}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block text-center text-xs text-brand hover:text-brand-dark underline transition-colors"
                    >
                      Track bridge on Allbridge Explorer
                    </a>
                  )}
                </div>
              )}

              {/* Submit */}
              <button
                type="submit"
                disabled={bridge.loading || !amount}
                className="w-full py-3 bg-gradient-to-b from-brand to-brand-dark text-white rounded-xl font-semibold text-sm shadow-md shadow-brand/20 hover:shadow-lg hover:shadow-brand/30 hover:-translate-y-0.5 disabled:opacity-40 disabled:hover:translate-y-0 disabled:hover:shadow-md cursor-pointer transition-all duration-200"
              >
                {bridge.loading
                  ? bridge.stepLabel
                  : activeTab === 'invest'
                    ? 'Bridge & Deposit'
                    : 'Withdraw & Bridge'
                }
              </button>
            </form>

            {/* Error */}
            {bridge.error && (
              <div className="rounded-lg px-4 py-2.5 border bg-danger-light border-danger/20">
                <p className="text-xs text-danger">{bridge.error}</p>
              </div>
            )}

            {/* Success */}
            {bridge.txHash && (
              <div className="bg-brand-light border border-brand/20 rounded-lg px-4 py-2.5 space-y-1.5">
                <p className="text-xs text-brand">
                  Success! TX: {bridge.txHash.substring(0, 16)}...
                </p>
                {bridge.bridgeStellarTxHash && (
                  <a
                    href={`https://core.allbridge.io/history/SRB/${bridge.bridgeStellarTxHash}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block text-xs text-brand hover:text-brand-dark underline transition-colors"
                  >
                    Track bridge on Allbridge Explorer →
                  </a>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
