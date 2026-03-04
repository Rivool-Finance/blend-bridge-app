import { randomUUID } from 'crypto';
import BigNumber from 'bignumber.js';
import {
  TransactionBuilder,
  xdr,
  Keypair,
  rpc as SorobanRpc,
  Horizon,
  Asset,
  Operation,
  Transaction,
  Memo,
} from '@stellar/stellar-sdk';

// Higher fee for Soroban operations to ensure fast inclusion on mainnet.
// BASE_FEE = 100 stroops (0.00001 XLM) — too low for Soroban, causes PENDING delays.
// 1_000_000 stroops = 0.1 XLM ≈ $0.03 per operation.
const SOROBAN_FEE = (1_000_000).toString();
import { PoolContractV2, RequestType } from '@blend-capital/blend-sdk';
import { config } from '../config/env.js';
import { getAssetInfo, isNativeAsset } from '../config/assets.js';
import { getNetworkConfig } from '../config/networks.js';
import { hasTrustline, getClassicFee } from './stellar.js';

const networkPassphrase = getNetworkConfig(config.stellarNetwork).networkPassphrase;

const sorobanRpc = new SorobanRpc.Server(config.stellarRpcUrl);
const horizon = new Horizon.Server(config.stellarHorizonUrl);

// --- Transaction Store (in-memory with 5min TTL) ---

interface StoredTransaction {
  xdr: string;
  stellarAddress: string;
  type: 'soroban' | 'classic'; // soroban = blend ops, classic = trustline
  createdAt: number;
}

const txStore = new Map<string, StoredTransaction>();
const TX_TTL_MS = 5 * 60 * 1000; // 5 minutes

// Cleanup expired entries every 60s
setInterval(() => {
  const now = Date.now();
  for (const [id, entry] of txStore) {
    if (now - entry.createdAt > TX_TTL_MS) {
      txStore.delete(id);
    }
  }
}, 60_000);

function storeTx(xdrString: string, stellarAddress: string, type: 'soroban' | 'classic'): string {
  const txId = randomUUID();
  txStore.set(txId, { xdr: xdrString, stellarAddress, type, createdAt: Date.now() });
  return txId;
}

function retrieveTx(txId: string): StoredTransaction | undefined {
  const entry = txStore.get(txId);
  if (!entry) return undefined;
  if (Date.now() - entry.createdAt > TX_TTL_MS) {
    txStore.delete(txId);
    return undefined;
  }
  return entry;
}

// --- Request Types Mapping ---

type BlendOperationType = 'deposit' | 'withdraw' | 'borrow' | 'repay';

const REQUEST_TYPE_MAP: Record<BlendOperationType, number> = {
  deposit: RequestType.SupplyCollateral,
  withdraw: RequestType.WithdrawCollateral,
  borrow: RequestType.Borrow,
  repay: RequestType.Repay,
};

// --- Prepare Trustline Transaction ---

export async function prepareTrustlineTx(
  stellarAddress: string,
  assetCode: string,
  assetIssuer: string
): Promise<{ txId: string; hash: string }> {
  const [account, fee] = await Promise.all([
    horizon.loadAccount(stellarAddress),
    getClassicFee(),
  ]);
  const asset = new Asset(assetCode, assetIssuer);

  const transaction = new TransactionBuilder(account, { fee, networkPassphrase })
    .addMemo(Memo.text('rivool'))
    .addOperation(Operation.changeTrust({ asset }))
    .setTimeout(60)
    .build();

  const txId = storeTx(transaction.toXDR(), stellarAddress, 'classic');
  const hash = '0x' + Buffer.from(transaction.hash()).toString('hex');

  return { txId, hash };
}

// --- Prepare Blend Transaction ---

export interface PrepareResult {
  txId: string;
  hash: string;
  needsTrustline: boolean;
  trustlineTxId?: string;
  trustlineHash?: string;
}

export async function prepareBlendTransaction(
  type: BlendOperationType,
  stellarAddress: string,
  assetId: string,
  amount: string
): Promise<PrepareResult> {
  const result: PrepareResult = {
    txId: '',
    hash: '',
    needsTrustline: false,
  };

  // Check if trustline is needed for deposit/borrow with non-native assets
  if ((type === 'deposit' || type === 'borrow') && !isNativeAsset(assetId)) {
    const assetInfo = getAssetInfo(assetId);
    if (assetInfo && assetInfo.issuer) {
      const hasTrust = await hasTrustline(stellarAddress, assetInfo.code, assetInfo.issuer);
      if (!hasTrust) {
        const trustlineResult = await prepareTrustlineTx(
          stellarAddress,
          assetInfo.code,
          assetInfo.issuer
        );
        result.needsTrustline = true;
        result.trustlineTxId = trustlineResult.txId;
        result.trustlineHash = trustlineResult.hash;
      }
    }
  }

  // Build the Blend operation
  const poolContract = new PoolContractV2(config.blendPoolId);
  const amountBigInt = BigInt(new BigNumber(amount).multipliedBy(1e7).integerValue(BigNumber.ROUND_FLOOR).toFixed());

  const blendOp = poolContract.submit({
    from: stellarAddress,
    spender: stellarAddress,
    to: stellarAddress,
    requests: [
      {
        amount: amountBigInt,
        request_type: REQUEST_TYPE_MAP[type],
        address: assetId,
      },
    ],
  });

  // Load source account from Horizon (authoritative sequence number).
  // sorobanRpc.getAccount() can return stale/cached sequence numbers after
  // recent on-chain activity (e.g. bridge delivery), causing transactions to
  // go PENDING but never be included in a ledger.
  const sourceAccount = await horizon.loadAccount(stellarAddress);

  // Build full transaction
  const transaction = new TransactionBuilder(sourceAccount, {
    fee: SOROBAN_FEE,
    networkPassphrase,
  })
    .addOperation(xdr.Operation.fromXDR(blendOp, 'base64'))
    .setTimeout(300)
    .build();

  // Simulate and prepare (adds Soroban resource metadata)
  const preparedTx = await sorobanRpc.prepareTransaction(transaction);

  // Store prepared transaction
  result.txId = storeTx(preparedTx.toXDR(), stellarAddress, 'soroban');
  result.hash = '0x' + Buffer.from(preparedTx.hash()).toString('hex');

  return result;
}

// --- Soroban Submit + Poll (shared by transaction and bridge services) ---

export interface SubmitResult {
  txHash: string;
  status: 'SUCCESS' | 'FAILED';
}

/**
 * Submit a signed Soroban transaction with retry and polling.
 * Reused by both Blend operations and Stellar bridge transactions.
 */
export async function submitSorobanTransaction(
  transaction: Transaction,
  label = 'TX',
  maxPollAttempts = 90
): Promise<SubmitResult> {
  let submitResult;
  for (let attempt = 0; attempt < 3; attempt++) {
    submitResult = await sorobanRpc.sendTransaction(transaction);

    if (submitResult.status === 'PENDING' || submitResult.status === 'DUPLICATE') {
      break;
    }

    if (submitResult.status === 'ERROR') {
      const errorInfo = submitResult.errorResult
        ? JSON.stringify(submitResult.errorResult)
        : 'unknown';
      throw new Error(`Transaction rejected by network: ${errorInfo}`);
    }

    if (submitResult.status === 'TRY_AGAIN_LATER') {
      if (attempt < 2) {
        await new Promise((resolve) => setTimeout(resolve, 3000));
        continue;
      }
      throw new Error('Stellar RPC is busy. Please try again in a few seconds.');
    }
  }

  if (!submitResult || (submitResult.status !== 'PENDING' && submitResult.status !== 'DUPLICATE')) {
    throw new Error('Failed to submit transaction after retries');
  }

  // Poll for result
  let getResult = await sorobanRpc.getTransaction(submitResult.hash);
  let attempts = 0;
  while (getResult.status === 'NOT_FOUND') {
    attempts++;
    if (attempts >= maxPollAttempts) {
      throw new Error(`Transaction polling timed out after ${maxPollAttempts * 2}s. TX hash: ${submitResult.hash}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 2000));
    getResult = await sorobanRpc.getTransaction(submitResult.hash);
  }

  if (getResult.status === 'FAILED') {
    return { txHash: submitResult.hash, status: 'FAILED' };
  }

  return { txHash: submitResult.hash, status: 'SUCCESS' };
}

// --- Submit Signed Transaction ---

export async function submitSignedTransaction(
  txId: string,
  signature: string,
  stellarAddress: string
): Promise<SubmitResult> {
  const stored = retrieveTx(txId);
  if (!stored) {
    throw new Error('Transaction not found or expired');
  }

  if (stored.stellarAddress !== stellarAddress) {
    throw new Error('Address mismatch');
  }

  // Reconstruct transaction from XDR
  const transaction = new Transaction(stored.xdr, networkPassphrase);

  // Build decorated signature
  const sigBytes = Buffer.from(signature.startsWith('0x') ? signature.slice(2) : signature, 'hex');
  const keypair = Keypair.fromPublicKey(stellarAddress);
  const hint = keypair.signatureHint();

  const decoratedSig = new xdr.DecoratedSignature({
    hint,
    signature: sigBytes,
  });

  transaction.addDecoratedSignature(decoratedSig);

  // Remove from store
  txStore.delete(txId);

  if (stored.type === 'classic') {
    // Classic transaction (trustline) — submit via Horizon
    const result = await horizon.submitTransaction(transaction);
    return { txHash: result.hash, status: 'SUCCESS' };
  }

  return submitSorobanTransaction(transaction, 'TX');
}
