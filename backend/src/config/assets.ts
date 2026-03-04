import { config } from './env.js';
import { getNetworkConfig, type NetworkAsset } from './networks.js';

const network = getNetworkConfig(config.stellarNetwork);

export type AssetInfo = NetworkAsset;

export const NATIVE_XLM_CONTRACT = network.nativeXlmContract;
export const USDC_ISSUER = network.usdcIssuer;
export const ASSETS: Record<string, AssetInfo> = network.assets;

export function getAssetInfo(assetId: string): AssetInfo | undefined {
  return ASSETS[assetId];
}

export function isNativeAsset(assetId: string): boolean {
  return assetId === NATIVE_XLM_CONTRACT;
}
