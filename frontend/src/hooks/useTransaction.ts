import { useState, useCallback } from 'react';
import { usePrivy } from '@privy-io/react-auth';
import {
  prepareTransaction,
  submitTransaction,
  recordTransaction,
  type TransactionType,
} from '../services/api';

interface SignRawHashFn {
  (params: { hash: string }): Promise<{ signature: string }>;
}

interface ExecuteParams {
  stellarAddress: string;
  assetId: string;
  amount: string;
}

export function useTransaction(signRawHash: SignRawHashFn) {
  const { getAccessToken } = usePrivy();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [txHash, setTxHash] = useState<string | null>(null);
  const [status, setStatus] = useState<string>('');

  const execute = useCallback(
    async (type: TransactionType, { stellarAddress, assetId, amount }: ExecuteParams) => {
      setLoading(true);
      setError(null);
      setTxHash(null);
      setStatus('');

      try {
        const token = await getAccessToken();
        if (!token) throw new Error('Not authenticated');

        // 1. Prepare transaction on backend
        setStatus('Building transaction...');
        const prepared = await prepareTransaction(token, {
          type,
          stellarAddress,
          assetId,
          amount,
        });

        // 2. Handle trustline if needed
        if (prepared.needsTrustline && prepared.trustlineTxId && prepared.trustlineHash) {
          setStatus('Creating trustline...');
          const { signature: trustlineSig } = await signRawHash({ hash: prepared.trustlineHash });

          setStatus('Submitting trustline...');
          await submitTransaction(token, {
            txId: prepared.trustlineTxId,
            signature: trustlineSig,
            stellarAddress,
          });
          setStatus('Trustline created!');
        }

        // 3. Sign the main transaction hash
        setStatus('Waiting for signature...');
        const { signature } = await signRawHash({ hash: prepared.hash });

        // 4. Submit signed transaction
        setStatus('Submitting transaction...');
        const result = await submitTransaction(token, {
          txId: prepared.txId,
          signature,
          stellarAddress,
        });

        if (result.status === 'FAILED') {
          throw new Error('Transaction failed on chain');
        }

        // 5. Record in database
        setStatus('Recording transaction...');
        try {
          await recordTransaction(token, type, stellarAddress, result.txHash, assetId, amount);
        } catch {
          // Non-critical — transaction already succeeded on chain
        }

        setStatus('');
        setTxHash(result.txHash);
        return result.txHash;
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Transaction failed';
        setError(message);
        setStatus('');
        throw err;
      } finally {
        setLoading(false);
      }
    },
    [signRawHash, getAccessToken]
  );

  return { execute, loading, error, txHash, status };
}
