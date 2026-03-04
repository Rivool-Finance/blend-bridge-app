import { useState, useCallback } from 'react';
import { usePrivy } from '@privy-io/react-auth';
import {
  getBridgeQuote,
  getBridgeApproveData,
  getBridgeSendData,
  getBridgeStatus,
  submitStellarBridge,
  ensureTrustline,
  prepareTransaction,
  submitTransaction,
  recordTransaction,
  getWalletBalances,
  type BridgeQuote,
} from '../services/api';
import { network } from '../config/networks';

const STELLAR_USDC_CONTRACT = network.stellarUsdcContract;

export type BridgeStep =
  | 'idle'
  | 'quoting'
  | 'ensuring_trustline'
  | 'approving'
  | 'bridging'
  | 'waiting_bridge'
  | 'preparing_deposit'
  | 'signing_deposit'
  | 'submitting_deposit'
  | 'withdrawing'
  | 'signing_withdraw'
  | 'submitting_withdraw'
  | 'preparing_bridge'
  | 'signing_bridge'
  | 'submitting_bridge'
  | 'done'
  | 'error';

const STEP_LABELS: Record<BridgeStep, string> = {
  idle: '',
  quoting: 'Getting bridge quote...',
  ensuring_trustline: 'Setting up USDC trustline...',
  approving: 'Approving USDC spend...',
  bridging: 'Sending bridge transaction...',
  waiting_bridge: 'Waiting for bridge transfer...',
  preparing_deposit: 'Preparing deposit...',
  signing_deposit: 'Sign deposit in Privy...',
  submitting_deposit: 'Submitting deposit...',
  withdrawing: 'Preparing withdrawal...',
  signing_withdraw: 'Sign withdrawal in Privy...',
  submitting_withdraw: 'Submitting withdrawal...',
  preparing_bridge: 'Preparing bridge to Base...',
  signing_bridge: 'Sign bridge in Privy...',
  submitting_bridge: 'Submitting bridge...',
  done: 'Complete!',
  error: 'Failed',
};

export { STEP_LABELS };

interface SignRawHashFn {
  (params: { hash: string }): Promise<{ signature: string }>;
}

interface SendEvmTxFn {
  (params: { to: string; data?: string; value?: string }): Promise<string>;
}

export function useBridge() {
  const { getAccessToken } = usePrivy();
  const [step, setStep] = useState<BridgeStep>('idle');
  const [error, setError] = useState<string | null>(null);
  const [txHash, setTxHash] = useState<string | null>(null);
  const [bridgeEvmTxHash, setBridgeEvmTxHash] = useState<string | null>(null);
  const [bridgeStellarTxHash, setBridgeStellarTxHash] = useState<string | null>(null);
  const [quote, setQuote] = useState<BridgeQuote | null>(null);

  const loading = step !== 'idle' && step !== 'done' && step !== 'error';

  const reset = useCallback(() => {
    setStep('idle');
    setError(null);
    setTxHash(null);
    setBridgeEvmTxHash(null);
    setBridgeStellarTxHash(null);
    setQuote(null);
  }, []);

  const clearQuote = useCallback(() => {
    setQuote(null);
  }, []);

  const fetchQuote = useCallback(async (
    amount: string,
    direction: 'base-to-stellar' | 'stellar-to-base'
  ) => {
    try {
      const token = await getAccessToken();
      if (!token) throw new Error('Not authenticated');
      const q = await getBridgeQuote(token, amount, direction);
      setQuote(q);
      return q;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to get quote';
      setError(msg);
      return null;
    }
  }, [getAccessToken]);

  // Invest: Bridge USDC from Base → Stellar, then deposit into Blend
  const invest = useCallback(async (
    amount: string,
    stellarAddress: string,
    evmAddress: string,
    signRawHash: SignRawHashFn,
    sendEvmTx: SendEvmTxFn,
  ) => {
    setError(null);
    setTxHash(null);

    try {
      const token = await getAccessToken();
      if (!token) throw new Error('Not authenticated');

      // 1. Quote
      setStep('quoting');
      const bridgeQuote = await getBridgeQuote(token, amount, 'base-to-stellar');

      // 2. Ensure USDC trustline on Stellar (must exist before bridge delivers USDC)
      setStep('ensuring_trustline');
      const trustlineResult = await ensureTrustline(token, stellarAddress, STELLAR_USDC_CONTRACT);
      if (trustlineResult.needsTrustline && trustlineResult.txId && trustlineResult.hash) {
        const { signature: trustlineSig } = await signRawHash({ hash: trustlineResult.hash });
        await submitTransaction(token, {
          txId: trustlineResult.txId,
          signature: trustlineSig,
          stellarAddress,
        });
      }

      // 3. Approve ERC20
      setStep('approving');
      const approveResult = await getBridgeApproveData(token, evmAddress, amount);
      if (!approveResult.approved && approveResult.tx) {
        await sendEvmTx({
          to: approveResult.tx.to || '',
          data: approveResult.tx.data,
          value: approveResult.tx.value,
        });
      }

      // 4. Bridge send (EVM tx)
      setStep('bridging');
      const sendResult = await getBridgeSendData(token, {
        amount,
        stellarAddress,
        evmAddress,
        direction: 'base-to-stellar',
      });

      if (sendResult.type !== 'evm' || !sendResult.tx) {
        throw new Error('Expected EVM transaction for base-to-stellar bridge');
      }

      const bridgeTxHash = await sendEvmTx({
        to: sendResult.tx.to || '',
        data: sendResult.tx.data,
        value: sendResult.tx.value,
      });
      setBridgeEvmTxHash(bridgeTxHash);

      // 4. Wait for bridge to complete
      setStep('waiting_bridge');
      let bridgeComplete = false;
      for (let i = 0; i < 120; i++) { // max ~10 minutes polling
        await new Promise((r) => setTimeout(r, 5000));
        try {
          const status = await getBridgeStatus(token, 'BAS', bridgeTxHash);
          if (status.receive) {
            bridgeComplete = true;
            break;
          }
        } catch {
          // Status endpoint may fail while transfer is in progress
        }
      }

      if (!bridgeComplete) {
        throw new Error('Bridge transfer timed out. USDC may still arrive — check your Stellar wallet.');
      }

      // 5. Deposit into Blend (with retry — Soroban state may be stale right after bridge)
      // Get fresh auth token (original may have expired during bridge wait)
      const freshToken = await getAccessToken();
      if (!freshToken) throw new Error('Session expired. Please log in again.');

      // Wait for the ledger to finalize after bridge delivery
      await new Promise((r) => setTimeout(r, 10000));

      // Use actual USDC balance on Stellar (more reliable than quote estimate)
      let depositAmount = bridgeQuote.receiveAmount;
      try {
        const balances = await getWalletBalances(freshToken, stellarAddress);
        const usdcBal = balances.find((b: { asset: string; balance: string }) => b.asset === 'USDC');
        if (usdcBal) {
          const actualBalance = parseFloat(usdcBal.balance);
          const quoteAmount = parseFloat(bridgeQuote.receiveAmount);
          depositAmount = Math.min(actualBalance, quoteAmount).toFixed(7);
        }
      } catch {
        // Fall back to quote amount if balance check fails
      }

      // Retry deposit up to 2 times — Soroban RPC may need more time to sync after bridge
      let depositResult;
      for (let depositAttempt = 0; depositAttempt < 2; depositAttempt++) {
        try {
          setStep('preparing_deposit');
          const prepared = await prepareTransaction(freshToken, {
            type: 'deposit',
            stellarAddress,
            assetId: STELLAR_USDC_CONTRACT,
            amount: depositAmount,
          });

          // Handle trustline if needed
          if (prepared.needsTrustline && prepared.trustlineTxId && prepared.trustlineHash) {
            const { signature: trustlineSig } = await signRawHash({ hash: prepared.trustlineHash });
            await submitTransaction(freshToken, {
              txId: prepared.trustlineTxId,
              signature: trustlineSig,
              stellarAddress,
            });
          }

          setStep('signing_deposit');
          const { signature } = await signRawHash({ hash: prepared.hash });

          setStep('submitting_deposit');
          depositResult = await submitTransaction(freshToken, {
            txId: prepared.txId,
            signature,
            stellarAddress,
          });

          if (depositResult.status === 'FAILED') {
            throw new Error('Deposit failed on chain');
          }
          break; // success
        } catch (depositErr) {
          const msg = depositErr instanceof Error ? depositErr.message : '';
          if (depositAttempt === 0 && msg.includes('timed out')) {
            await new Promise((r) => setTimeout(r, 10000));
            continue;
          }
          throw depositErr;
        }
      }

      if (!depositResult) {
        throw new Error('Deposit failed after retries');
      }

      // Record
      try {
        await recordTransaction(freshToken, 'deposit', stellarAddress, depositResult.txHash, STELLAR_USDC_CONTRACT, depositAmount);
      } catch {
        // Non-critical — bridge already succeeded on chain
      }

      setTxHash(depositResult.txHash);
      setStep('done');
      return depositResult.txHash;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Bridge invest failed';
      setError(msg);
      setStep('error');
      throw err;
    }
  }, [getAccessToken]);

  // Redeem: Withdraw from Blend, then bridge USDC Stellar → Base
  const redeem = useCallback(async (
    amount: string,
    stellarAddress: string,
    evmAddress: string,
    signRawHash: SignRawHashFn,
  ) => {
    setError(null);
    setTxHash(null);
    setBridgeStellarTxHash(null);

    try {
      const token = await getAccessToken();
      if (!token) throw new Error('Not authenticated');

      // 1. Withdraw from Blend
      setStep('withdrawing');
      const prepared = await prepareTransaction(token, {
        type: 'withdraw',
        stellarAddress,
        assetId: STELLAR_USDC_CONTRACT,
        amount,
      });

      setStep('signing_withdraw');
      const { signature: withdrawSig } = await signRawHash({ hash: prepared.hash });

      setStep('submitting_withdraw');
      const withdrawResult = await submitTransaction(token, {
        txId: prepared.txId,
        signature: withdrawSig,
        stellarAddress,
      });

      if (withdrawResult.status === 'FAILED') {
        throw new Error('Withdrawal failed on chain');
      }

      // Allow Soroban RPC to sync state after Blend withdraw before querying Allbridge SDK
      await new Promise((resolve) => setTimeout(resolve, 6000));

      // Record withdrawal
      try {
        await recordTransaction(token, 'withdraw', stellarAddress, withdrawResult.txHash, STELLAR_USDC_CONTRACT, amount);
      } catch {
        // Non-critical — withdrawal already succeeded on chain
      }

      // 2. Bridge Stellar → Base
      setStep('preparing_bridge');
      const sendResult = await getBridgeSendData(token, {
        amount,
        stellarAddress,
        evmAddress,
        direction: 'stellar-to-base',
      });

      if (sendResult.type !== 'stellar' || !sendResult.txId || !sendResult.hash) {
        throw new Error('Expected Stellar transaction for stellar-to-base bridge');
      }

      setStep('signing_bridge');
      const { signature: bridgeSig } = await signRawHash({ hash: sendResult.hash });

      setStep('submitting_bridge');
      const bridgeResult = await submitStellarBridge(token, {
        txId: sendResult.txId,
        signature: bridgeSig,
        stellarAddress,
      });

      if (bridgeResult.status === 'FAILED') {
        throw new Error('Bridge transaction failed');
      }

      setBridgeStellarTxHash(bridgeResult.txHash);
      setTxHash(bridgeResult.txHash);
      setStep('done');
      return bridgeResult.txHash;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Bridge redeem failed';
      setError(msg);
      setStep('error');
      throw err;
    }
  }, [getAccessToken]);

  return {
    step,
    stepLabel: STEP_LABELS[step],
    loading,
    error,
    txHash,
    bridgeEvmTxHash,
    bridgeStellarTxHash,
    quote,
    fetchQuote,
    invest,
    redeem,
    reset,
    clearQuote,
  };
}
