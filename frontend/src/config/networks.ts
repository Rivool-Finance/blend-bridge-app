/**
 * Network-specific configuration for the frontend.
 *
 * Switch between testnet and mainnet by setting VITE_NETWORK env var.
 * Default: mainnet.
 */

export interface FrontendNetworkConfig {
  // Base EVM chain
  baseChainId: number;
  baseChainIdHex: string;
  baseChainName: string;
  baseRpcUrl: string;
  baseExplorerUrl: string;
  baseUsdcAddress: `0x${string}`;
  usdcDecimals: number;

  // viem chain key
  viemChain: 'base' | 'baseSepolia';

  // Stellar USDC contract (for Blend operations)
  stellarUsdcContract: string;

  // Asset display names (contract ID → symbol)
  assetNames: Record<string, string>;
}

const mainnet: FrontendNetworkConfig = {
  baseChainId: 8453,
  baseChainIdHex: '0x2105',
  baseChainName: 'Base',
  baseRpcUrl: 'https://mainnet.base.org',
  baseExplorerUrl: 'https://basescan.org',
  baseUsdcAddress: '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913',
  usdcDecimals: 6,
  viemChain: 'base',
  stellarUsdcContract: 'CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75',
  assetNames: {
    'CAS3J7GYLGXMF6TDJBBYYSE3HQ6BBSMLNUQ34T6TZMYMW2EVH34XOWMA': 'XLM',
    'CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75': 'USDC',
    'CD25MNVTZDL4Y3XBCPCJXGXATV5WUHHOWMYFF4YBEGU5FCPGMYTVG5JY': 'BLND',
  },
};

const testnet: FrontendNetworkConfig = {
  baseChainId: 84532,
  baseChainIdHex: '0x14a34',
  baseChainName: 'Base Sepolia',
  baseRpcUrl: 'https://sepolia.base.org',
  baseExplorerUrl: 'https://sepolia.basescan.org',
  baseUsdcAddress: '0x036cbd53842c5426634e7929541ec2318f3dcf7e',
  usdcDecimals: 6,
  viemChain: 'baseSepolia',
  stellarUsdcContract: 'CAQCFVLOBK5GIULPNZRGATJJMIZL5BSP7X5YJVMGCPTUEPFM4AVSRCJU',
  assetNames: {
    'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC': 'XLM',
    'CAQCFVLOBK5GIULPNZRGATJJMIZL5BSP7X5YJVMGCPTUEPFM4AVSRCJU': 'USDC',
    'CB22KRA3YZVCNCQI64JQ5WE7UY2VAV7WFLK6A2JN3HEX56T2EDAFO7QF': 'BLND',
  },
};

const NETWORKS: Record<string, FrontendNetworkConfig> = { mainnet, testnet };

const networkName = import.meta.env.VITE_NETWORK || 'mainnet';

export const network: FrontendNetworkConfig = NETWORKS[networkName] || mainnet;

export const BASE_CHAIN = {
  chainId: network.baseChainIdHex,
  chainName: network.baseChainName,
  nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
  rpcUrls: [network.baseRpcUrl],
  blockExplorerUrls: [network.baseExplorerUrl],
} as const;
