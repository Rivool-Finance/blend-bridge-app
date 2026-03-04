import { network } from '../config/networks';

// Contract ID → display name mapping (driven by network config)
const ASSET_NAMES: Record<string, string> = network.assetNames;

export function getAssetName(assetId: string): string {
  return ASSET_NAMES[assetId] || `${assetId.substring(0, 4)}...${assetId.slice(-4)}`;
}

