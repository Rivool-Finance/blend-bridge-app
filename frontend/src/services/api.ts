const BACKEND_URL = import.meta.env.VITE_BACKEND_URL ?? 'http://localhost:3001';

export async function fundWallet(token: string, stellarAddress: string) {
  const response = await fetch(`${BACKEND_URL}/api/fund-wallet`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ stellarAddress }),
  });

  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
  return data;
}

export async function getWalletBalances(token: string, stellarAddress: string) {
  const response = await fetch(`${BACKEND_URL}/api/fund-wallet/balances/${encodeURIComponent(stellarAddress)}`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
  return data.balances as { asset: string; balance: string; issuer?: string }[];
}

export async function getPoolInfo(token: string) {
  const response = await fetch(`${BACKEND_URL}/api/pool-info`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
  return data;
}

export async function getUserPosition(token: string, stellarAddress: string) {
  const response = await fetch(`${BACKEND_URL}/api/position/${encodeURIComponent(stellarAddress)}`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
  return data;
}

// --- Bridge API ---

export interface BridgeQuote {
  receiveAmount: string;
  fee: string;
  gasFee: string;
  estimatedTimeMs: number | null;
}

export async function getBridgeQuote(
  token: string,
  amount: string,
  direction: 'base-to-stellar' | 'stellar-to-base'
): Promise<BridgeQuote> {
  const params = new URLSearchParams({ amount, direction });
  const response = await fetch(`${BACKEND_URL}/api/bridge/quote?${params}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
  return data;
}

export interface EvmTxData {
  from?: string;
  to?: string;
  value?: string;
  data?: string;
}

export async function getBridgeApproveData(
  token: string,
  ownerAddress: string,
  amount: string
): Promise<{ approved: boolean; tx: EvmTxData | null }> {
  const response = await fetch(`${BACKEND_URL}/api/bridge/approve`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ ownerAddress, amount }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
  return data;
}

export type BridgeDirection = 'base-to-stellar' | 'stellar-to-base';

export interface BridgeSendResult {
  type: 'evm' | 'stellar';
  tx?: EvmTxData;
  txId?: string;
  hash?: string;
  needsTrustline?: boolean;
  trustlineTxId?: string;
  trustlineHash?: string;
}

export async function getBridgeSendData(
  token: string,
  params: { amount: string; stellarAddress: string; evmAddress: string; direction: BridgeDirection }
): Promise<BridgeSendResult> {
  const response = await fetch(`${BACKEND_URL}/api/bridge/send`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(params),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
  return data;
}

export async function submitStellarBridge(
  token: string,
  params: { txId: string; signature: string; stellarAddress: string }
): Promise<{ txHash: string; status: string }> {
  const response = await fetch(`${BACKEND_URL}/api/bridge/submit-stellar`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(params),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
  return data;
}

export async function getBridgeStatus(
  token: string,
  chainSymbol: string,
  txHash: string
) {
  const response = await fetch(`${BACKEND_URL}/api/bridge/status/${encodeURIComponent(chainSymbol)}/${encodeURIComponent(txHash)}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
  return data;
}

// --- Trustline API ---

export interface EnsureTrustlineResult {
  needsTrustline: boolean;
  txId?: string;
  hash?: string;
}

export async function ensureTrustline(
  token: string,
  stellarAddress: string,
  assetId: string
): Promise<EnsureTrustlineResult> {
  const response = await fetch(`${BACKEND_URL}/api/tx/ensure-trustline`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ stellarAddress, assetId }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
  return data;
}

// --- Transaction API ---

export type TransactionType = 'deposit' | 'withdraw' | 'borrow' | 'repay';

export interface PrepareTransactionResult {
  txId: string;
  hash: string;
  needsTrustline: boolean;
  trustlineTxId?: string;
  trustlineHash?: string;
}

export async function prepareTransaction(
  token: string,
  params: { type: TransactionType; stellarAddress: string; assetId: string; amount: string }
): Promise<PrepareTransactionResult> {
  const response = await fetch(`${BACKEND_URL}/api/tx/prepare`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(params),
  });

  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
  return data;
}

export interface SubmitTransactionResult {
  txHash: string;
  status: 'SUCCESS' | 'FAILED';
}

export async function submitTransaction(
  token: string,
  params: { txId: string; signature: string; stellarAddress: string }
): Promise<SubmitTransactionResult> {
  const response = await fetch(`${BACKEND_URL}/api/tx/submit`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(params),
  });

  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
  return data;
}

export async function recordTransaction(
  token: string,
  type: TransactionType,
  stellarAddress: string,
  txHash: string,
  assetId: string,
  amount: string
) {
  const endpoint = `/api/invest/${type}`;
  const response = await fetch(`${BACKEND_URL}${endpoint}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ stellarAddress, txHash, assetId, amount }),
  });

  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
  return data;
}
