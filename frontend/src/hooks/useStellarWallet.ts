import { usePrivy } from '@privy-io/react-auth';
import { useCreateWallet, useSignRawHash } from '@privy-io/react-auth/extended-chains';
import { useCallback, useEffect, useState, useRef } from 'react';

export function useStellarWallet() {
  const { user, ready } = usePrivy();
  const { createWallet } = useCreateWallet();
  const { signRawHash: privySignRawHash } = useSignRawHash();
  const [stellarAddress, setStellarAddress] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const creatingRef = useRef(false);

  // Helper to find existing Stellar wallet from user's linked accounts
  const findExistingStellarWallet = useCallback(() => {
    if (!user?.linkedAccounts) return null;
    const stellarWallet = user.linkedAccounts.find(
      (account) =>
        'chainType' in account && account.chainType === 'stellar'
    );
    if (stellarWallet && 'address' in stellarWallet) {
      return stellarWallet.address as string;
    }
    return null;
  }, [user]);

  useEffect(() => {
    if (!ready || !user) return;

    const existingAddress = findExistingStellarWallet();
    if (existingAddress) {
      setStellarAddress(existingAddress);
    }
  }, [user, ready, findExistingStellarWallet]);

  const ensureStellarWallet = useCallback(async () => {
    // First check state
    if (stellarAddress) return stellarAddress;

    // Then check user's linked accounts directly (state might not be synced yet)
    const existingAddress = findExistingStellarWallet();
    if (existingAddress) {
      setStellarAddress(existingAddress);
      return existingAddress;
    }

    // Prevent concurrent wallet creation with a ref (survives re-renders)
    if (creatingRef.current) {
      // Wait for the ongoing creation to finish
      return new Promise<string | null>((resolve) => {
        const checkInterval = setInterval(() => {
          const addr = findExistingStellarWallet();
          if (addr || !creatingRef.current) {
            clearInterval(checkInterval);
            resolve(addr);
          }
        }, 100);
      });
    }

    creatingRef.current = true;
    setIsCreating(true);
    setError(null);
    try {
      const wallet = await createWallet({ chainType: 'stellar' });
      const address = wallet.wallet.address;
      setStellarAddress(address);
      return address;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to create wallet';
      setError(message);
      return null;
    } finally {
      creatingRef.current = false;
      setIsCreating(false);
    }
  }, [stellarAddress, createWallet, findExistingStellarWallet]);

  const signRawHash = useCallback(
    async ({ hash }: { hash: string }): Promise<{ signature: string }> => {
      if (!stellarAddress) {
        throw new Error('No Stellar wallet available');
      }

      const result = await privySignRawHash({
        address: stellarAddress,
        chainType: 'stellar',
        hash: hash as `0x${string}`,
      });

      return { signature: result.signature };
    },
    [stellarAddress, privySignRawHash]
  );

  return { stellarAddress, isCreating, error, ensureStellarWallet, signRawHash };
}
