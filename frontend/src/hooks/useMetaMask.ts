import { useState, useCallback, useEffect, useRef } from 'react';
import {
  createPublicClient,
  createWalletClient,
  custom,
  formatUnits,
  type Address,
  type Hash,
} from 'viem';
import { base, baseSepolia } from 'viem/chains';
import { network, BASE_CHAIN } from '../config/networks';

const viemChain = network.viemChain === 'base' ? base : baseSepolia;

const ERC20_ABI = [
  {
    name: 'balanceOf',
    type: 'function',
    stateMutability: 'view',
    inputs: [{ name: 'account', type: 'address' }],
    outputs: [{ name: '', type: 'uint256' }],
  },
] as const;

function getEthereum() {
  if (typeof window !== 'undefined' && window.ethereum) {
    return window.ethereum;
  }
  return null;
}

export function useMetaMask() {
  const [address, setAddress] = useState<Address | null>(null);
  const [balance, setBalance] = useState<string>('0');
  const [isConnected, setIsConnected] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Use refs for viem clients to avoid complex generic types in React state
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const publicClientRef = useRef<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const walletClientRef = useRef<any>(null);

  const fetchBalance = useCallback(async (addr: Address) => {
    try {
      const client = publicClientRef.current;
      if (!client) return;
      const raw = await client.readContract({
        address: network.baseUsdcAddress,
        abi: ERC20_ABI,
        functionName: 'balanceOf',
        args: [addr],
      });
      setBalance(formatUnits(raw as bigint, network.usdcDecimals));
    } catch {
      setBalance('0');
    }
  }, []);

  const connect = useCallback(async () => {
    const ethereum = getEthereum();
    if (!ethereum) {
      setError('MetaMask not installed');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const accounts = await ethereum.request({ method: 'eth_requestAccounts' }) as string[];
      if (!accounts.length) throw new Error('No accounts');

      // Switch to the configured Base chain
      try {
        await ethereum.request({
          method: 'wallet_switchEthereumChain',
          params: [{ chainId: BASE_CHAIN.chainId }],
        });
      } catch (switchErr: unknown) {
        if ((switchErr as { code?: number })?.code === 4902) {
          await ethereum.request({
            method: 'wallet_addEthereumChain',
            params: [BASE_CHAIN],
          });
        } else {
          throw switchErr;
        }
      }

      publicClientRef.current = createPublicClient({
        chain: viemChain,
        transport: custom(ethereum),
      });
      walletClientRef.current = createWalletClient({
        chain: viemChain,
        transport: custom(ethereum),
      });

      const addr = accounts[0] as Address;
      setAddress(addr);
      setIsConnected(true);

      await fetchBalance(addr);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to connect MetaMask');
    } finally {
      setLoading(false);
    }
  }, [fetchBalance]);

  const disconnect = useCallback(async () => {
    // Revoke MetaMask permissions so it forgets this site
    const ethereum = getEthereum();
    if (ethereum) {
      try {
        await ethereum.request({
          method: 'wallet_revokePermissions',
          params: [{ eth_accounts: {} }],
        });
      } catch {
        // Older MetaMask versions may not support this — fallback to state-only disconnect
      }
    }

    setAddress(null);
    setBalance('0');
    setIsConnected(false);
    publicClientRef.current = null;
    walletClientRef.current = null;
  }, []);

  const refreshBalance = useCallback(async () => {
    if (address) {
      await fetchBalance(address);
    }
  }, [address, fetchBalance]);

  const sendTransaction = useCallback(async (params: {
    to: string;
    data?: string;
    value?: string;
  }): Promise<Hash> => {
    if (!walletClientRef.current || !address) throw new Error('MetaMask not connected');

    const hash = await walletClientRef.current.sendTransaction({
      account: address,
      to: params.to as Address,
      data: params.data as `0x${string}` | undefined,
      value: params.value ? BigInt(params.value) : undefined,
      chain: viemChain,
    });

    return hash as Hash;
  }, [address]);

  // Listen for account/chain changes
  useEffect(() => {
    const ethereum = getEthereum();
    if (!ethereum) return;

    const handleAccountsChanged = (...args: unknown[]) => {
      const accounts = args[0] as string[];
      if (!accounts || accounts.length === 0) {
        disconnect();
      } else if (isConnected) {
        const addr = accounts[0] as Address;
        setAddress(addr);
        fetchBalance(addr);
      }
    };

    const handleChainChanged = () => {
      if (isConnected) connect();
    };

    ethereum.on('accountsChanged', handleAccountsChanged);
    ethereum.on('chainChanged', handleChainChanged);

    return () => {
      ethereum.removeListener('accountsChanged', handleAccountsChanged);
      ethereum.removeListener('chainChanged', handleChainChanged);
    };
  }, [isConnected, fetchBalance, connect, disconnect]);

  return {
    address,
    balance,
    isConnected,
    loading,
    error,
    connect,
    disconnect,
    refreshBalance,
    sendTransaction,
  };
}
