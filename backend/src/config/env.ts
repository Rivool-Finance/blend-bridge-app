import dotenv from 'dotenv';
dotenv.config();

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

export const config = {
  port: parseInt(process.env.PORT || '3001', 10),
  funderSecretKey: requireEnv('FUNDER_STELLAR_SECRET_KEY'),
  funderXlmAmount: parseFloat(process.env.FUNDER_XLM_AMOUNT || '10'),
  privyAppId: requireEnv('PRIVY_APP_ID'),
  privyAppSecret: requireEnv('PRIVY_APP_SECRET'),
  stellarNetwork: process.env.STELLAR_NETWORK || 'mainnet',
  stellarHorizonUrl: requireEnv('STELLAR_HORIZON_URL'),
  stellarRpcUrl: requireEnv('STELLAR_RPC_URL'),
  blendPoolId: requireEnv('BLEND_POOL_ID'),
  allbridgeApiKey: process.env.ALLBRIDGE_API_KEY || '',
} as const;
