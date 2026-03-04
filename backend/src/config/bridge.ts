import { config } from './env.js';
import { getNetworkConfig } from './networks.js';

const network = getNetworkConfig(config.stellarNetwork);

export const BASE_CHAIN_ID = network.baseChainId;
export const BASE_USDC_ADDRESS = network.baseUsdcAddress;
export const STELLAR_USDC_CONTRACT = network.stellarUsdcContract;
