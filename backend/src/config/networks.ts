/**
 * Network-specific configuration presets.
 *
 * Switching between testnet and mainnet requires only changing
 * the STELLAR_NETWORK env var — no code changes needed.
 */

export interface NetworkAsset {
  contractId: string;
  code: string;
  issuer: string | null;
  decimals: number;
}

export interface NetworkConfig {
  // Stellar
  networkPassphrase: 'Test SDF Network ; September 2015' | 'Public Global Stellar Network ; September 2015';
  nativeXlmContract: string;
  assets: Record<string, NetworkAsset>;

  // Bridge (Base EVM)
  baseChainId: number;
  baseUsdcAddress: string;

  // Stellar USDC (used by bridge service)
  stellarUsdcContract: string;
  usdcIssuer: string;
}

const mainnet: NetworkConfig = {
  networkPassphrase: 'Public Global Stellar Network ; September 2015',
  nativeXlmContract: 'CAS3J7GYLGXMF6TDJBBYYSE3HQ6BBSMLNUQ34T6TZMYMW2EVH34XOWMA',
  assets: {
    'CAS3J7GYLGXMF6TDJBBYYSE3HQ6BBSMLNUQ34T6TZMYMW2EVH34XOWMA': {
      contractId: 'CAS3J7GYLGXMF6TDJBBYYSE3HQ6BBSMLNUQ34T6TZMYMW2EVH34XOWMA',
      code: 'XLM',
      issuer: null,
      decimals: 7,
    },
    'CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75': {
      contractId: 'CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75',
      code: 'USDC',
      issuer: 'GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN',
      decimals: 7,
    },
    'CD25MNVTZDL4Y3XBCPCJXGXATV5WUHHOWMYFF4YBEGU5FCPGMYTVG5JY': {
      contractId: 'CD25MNVTZDL4Y3XBCPCJXGXATV5WUHHOWMYFF4YBEGU5FCPGMYTVG5JY',
      code: 'BLND',
      issuer: 'GDJEHTBE6ZHUXSWFI642DCGLUOECLHPF3KSXHPXTSTJ7E3JF6MQ5EZYY',
      decimals: 7,
    },
  },
  baseChainId: 8453,
  baseUsdcAddress: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
  stellarUsdcContract: 'CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75',
  usdcIssuer: 'GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN',
};

const testnet: NetworkConfig = {
  networkPassphrase: 'Test SDF Network ; September 2015',
  nativeXlmContract: 'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC',
  assets: {
    'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC': {
      contractId: 'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC',
      code: 'XLM',
      issuer: null,
      decimals: 7,
    },
    'CAQCFVLOBK5GIULPNZRGATJJMIZL5BSP7X5YJVMGCPTUEPFM4AVSRCJU': {
      contractId: 'CAQCFVLOBK5GIULPNZRGATJJMIZL5BSP7X5YJVMGCPTUEPFM4AVSRCJU',
      code: 'USDC',
      issuer: 'GATALTGTWIOT6BUDBCZM3Q4OQ4BO2COLOAZ7IYSKPLC2PMSOPPGF5V56',
      decimals: 7,
    },
    'CB22KRA3YZVCNCQI64JQ5WE7UY2VAV7WFLK6A2JN3HEX56T2EDAFO7QF': {
      contractId: 'CB22KRA3YZVCNCQI64JQ5WE7UY2VAV7WFLK6A2JN3HEX56T2EDAFO7QF',
      code: 'BLND',
      issuer: 'GATALTGTWIOT6BUDBCZM3Q4OQ4BO2COLOAZ7IYSKPLC2PMSOPPGF5V56',
      decimals: 7,
    },
  },
  baseChainId: 84532,
  baseUsdcAddress: '0x036CbD53842c5426634e7929541eC2318f3DCF7e',
  stellarUsdcContract: 'CAQCFVLOBK5GIULPNZRGATJJMIZL5BSP7X5YJVMGCPTUEPFM4AVSRCJU',
  usdcIssuer: 'GATALTGTWIOT6BUDBCZM3Q4OQ4BO2COLOAZ7IYSKPLC2PMSOPPGF5V56',
};

const NETWORKS: Record<string, NetworkConfig> = { mainnet, testnet };

export function getNetworkConfig(network: string): NetworkConfig {
  const cfg = NETWORKS[network];
  if (!cfg) {
    throw new Error(`Unknown network: ${network}. Use 'mainnet' or 'testnet'.`);
  }
  return cfg;
}
