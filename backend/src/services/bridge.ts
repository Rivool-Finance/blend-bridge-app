import BigNumber from 'bignumber.js';
import {
  AllbridgeCoreSdk,
  ChainSymbol,
  Messenger,
  FeePaymentMethod,
  nodeRpcUrlsDefault,
  type TokenWithChainDetails,
} from '@allbridge/bridge-core-sdk';
import { Transaction, xdr, Keypair } from '@stellar/stellar-sdk';
import { config } from '../config/env.js';
import { hasTrustline } from './stellar.js';
import { USDC_ISSUER } from '../config/assets.js';
import { getNetworkConfig } from '../config/networks.js';
import { submitSorobanTransaction } from './transaction.js';

const networkPassphrase = getNetworkConfig(config.stellarNetwork).networkPassphrase;

// --- Allbridge SDK Initialization ---

let sdk: AllbridgeCoreSdk | null = null;
let sdkError: string | null = null;

// Token cache
let sourceToken: TokenWithChainDetails | null = null;
let destToken: TokenWithChainDetails | null = null;

async function initSdk(): Promise<AllbridgeCoreSdk> {
  if (sdk) return sdk;
  if (sdkError) throw new BridgeUnavailableError(sdkError);

  try {
    const nodeUrls = {
      ...nodeRpcUrlsDefault,
      SRB: config.stellarRpcUrl,
      BAS: 'https://mainnet.base.org',
    };

    // AllbridgeCoreSdk does not expose its constructor parameter types publicly.
    // Using `as any` here is intentional — the SDK's TypeScript definitions don't
    // match the runtime API, and `as never` (the previous approach) suppresses all
    // type checking entirely. `as any` is scoped and documented.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const SdkConstructor = AllbridgeCoreSdk as any;
    if (config.allbridgeApiKey) {
      sdk = new SdkConstructor(nodeUrls, {
        coreApiHeaders: { 'x-api-key': config.allbridgeApiKey },
      }) as AllbridgeCoreSdk;
    } else {
      sdk = new SdkConstructor(nodeUrls) as AllbridgeCoreSdk;
    }

    // Pre-load tokens
    const chainMap = await sdk.chainDetailsMap();
    const baseTokens = chainMap[ChainSymbol.BAS]?.tokens;
    const sorbTokens = chainMap[ChainSymbol.SRB]?.tokens;

    sourceToken = baseTokens?.find((t) => t.symbol === 'USDC') || null;
    destToken = sorbTokens?.find((t) => t.symbol === 'USDC') || null;

    if (!sourceToken || !destToken) {
      throw new Error('USDC tokens not found on Base or Stellar in Allbridge');
    }

    return sdk;
  } catch (err) {
    if (err instanceof BridgeUnavailableError) throw err;
    const msg = err instanceof Error ? err.message : 'Allbridge SDK init failed';
    sdkError = msg;
    sdk = null;
    console.warn('[Bridge] Allbridge SDK unavailable:', msg);
    throw new BridgeUnavailableError(`Bridge not available: ${msg}`);
  }
}

// --- Public API ---

export class BridgeUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BridgeUnavailableError';
  }
}

function ensureTokens() {
  if (!sourceToken || !destToken) {
    throw new BridgeUnavailableError('Bridge tokens not loaded');
  }
  return { sourceToken, destToken };
}

export interface BridgeQuote {
  receiveAmount: string;
  fee: string;
  gasFee: string;
  estimatedTimeMs: number | null;
}

export async function getBridgeQuote(
  amount: string,
  direction: 'base-to-stellar' | 'stellar-to-base'
): Promise<BridgeQuote> {
  const allbridge = await initSdk();
  const { sourceToken: base, destToken: stellar } = ensureTokens();

  const [src, dst] = direction === 'base-to-stellar' ? [base, stellar] : [stellar, base];

  // Get gas fee first
  const gasFeeOptions = await allbridge.getGasFeeOptions(src, dst, Messenger.ALLBRIDGE);
  const gasFee = parseFloat(gasFeeOptions.stablecoin?.float || gasFeeOptions.native?.float || '0');
  const inputAmount = parseFloat(amount);

  // The bridge pulls bridgeAmount + gasFee from the user's wallet.
  // To ensure the user spends exactly what they entered,
  // the net bridge amount = amount - gasFee.
  const netBridgeAmount = inputAmount - gasFee;

  if (netBridgeAmount <= 0) {
    throw new Error(`Amount too low. Minimum is ${(gasFee + 0.01).toFixed(2)} USDC to cover the bridge gas fee of ${gasFee.toFixed(4)} USDC.`);
  }

  const receiveAmount = await allbridge.getAmountToBeReceived(
    netBridgeAmount.toString(),
    src,
    dst,
    Messenger.ALLBRIDGE
  );

  const estimatedTimeMs = allbridge.getAverageTransferTime(src, dst, Messenger.ALLBRIDGE);

  return {
    receiveAmount,
    fee: (inputAmount - parseFloat(receiveAmount)).toFixed(7),
    gasFee: gasFee.toString(),
    estimatedTimeMs,
  };
}

export async function checkAllowance(ownerAddress: string, amount: string): Promise<boolean> {
  const allbridge = await initSdk();
  const { sourceToken: base } = ensureTokens();

  // Amount is already the total the user wants to spend (fee is included)
  return allbridge.bridge.checkAllowance({
    token: base,
    owner: ownerAddress,
    amount,
  });
}

export async function buildApproveTransaction(ownerAddress: string, amount: string) {
  const allbridge = await initSdk();
  const { sourceToken: base } = ensureTokens();

  // Approve exactly the amount the user wants to spend (fee is already included)
  const intAmount = BigInt(new BigNumber(amount).multipliedBy(Math.pow(10, base.decimals)).integerValue(BigNumber.ROUND_FLOOR).toFixed()).toString();

  const tx = await allbridge.bridge.rawTxBuilder.approve({
    token: base,
    owner: ownerAddress,
    amount: intAmount,
  });
  // For EVM chains, rawTxBuilder returns { from?, to?, value?, data? }
  return tx as { from?: string; to?: string; value?: string; data?: string };
}

export async function buildEvmSendTransaction(
  amount: string,
  fromEvmAddress: string,
  toStellarAddress: string
) {
  const allbridge = await initSdk();
  const { sourceToken: base, destToken: stellar } = ensureTokens();

  // With FeePaymentMethod.WITH_STABLECOIN, the SDK expects the amount to
  // INCLUDE the gas fee. The SDK deducts the fee internally from the amount.
  // Passing `amount` directly means the wallet spends exactly `amount` and
  // the bridge delivers exchange(amount - gasFee) on the destination chain.
  const tx = await allbridge.bridge.rawTxBuilder.send({
    amount,
    fromAccountAddress: fromEvmAddress,
    toAccountAddress: toStellarAddress,
    sourceToken: base,
    destinationToken: stellar,
    messenger: Messenger.ALLBRIDGE,
    gasFeePaymentMethod: FeePaymentMethod.WITH_STABLECOIN,
  });
  return tx as { from?: string; to?: string; value?: string; data?: string };
}

// --- Stellar → Base bridge (user signs via Privy signRawHash) ---

export interface StellarBridgePrepareResult {
  txId: string;
  hash: string;
  needsTrustline: boolean;
  trustlineTxId?: string;
  trustlineHash?: string;
}

// In-memory store for bridge XDRs (reuses same pattern as transaction.ts)
const bridgeTxStore = new Map<string, { xdr: string; stellarAddress: string; createdAt: number }>();
const BRIDGE_TTL_MS = 5 * 60 * 1000;

setInterval(() => {
  const now = Date.now();
  for (const [id, entry] of bridgeTxStore) {
    if (now - entry.createdAt > BRIDGE_TTL_MS) bridgeTxStore.delete(id);
  }
}, 60_000);

function storeBridgeTx(xdrString: string, stellarAddress: string): string {
  const id = crypto.randomUUID();
  bridgeTxStore.set(id, { xdr: xdrString, stellarAddress, createdAt: Date.now() });
  return id;
}

export function retrieveBridgeTx(txId: string) {
  const entry = bridgeTxStore.get(txId);
  if (!entry) return undefined;
  if (Date.now() - entry.createdAt > BRIDGE_TTL_MS) {
    bridgeTxStore.delete(txId);
    return undefined;
  }
  return entry;
}

export async function prepareStellarBridgeTransaction(
  stellarAddress: string,
  amount: string,
  toEvmAddress: string
): Promise<StellarBridgePrepareResult> {
  const allbridge = await initSdk();
  const { sourceToken: base, destToken: stellar } = ensureTokens();

  const result: StellarBridgePrepareResult = {
    txId: '',
    hash: '',
    needsTrustline: false,
  };

  // Check trustline for USDC on Stellar (needed before receiving from bridge)
  const hasTrust = await hasTrustline(stellarAddress, 'USDC', USDC_ISSUER);
  if (!hasTrust) {
    // We use the existing trustline logic from transaction.ts via the /api/tx/prepare route
    // For bridge, we note it needs trustline but handle it on the frontend side
    result.needsTrustline = true;
  }

  // Build Stellar → Base bridge transaction via Allbridge
  const xdrString = await allbridge.bridge.rawTxBuilder.send({
    amount,
    fromAccountAddress: stellarAddress,
    toAccountAddress: toEvmAddress,
    sourceToken: stellar,
    destinationToken: base,
    messenger: Messenger.ALLBRIDGE,
    gasFeePaymentMethod: FeePaymentMethod.WITH_STABLECOIN,
  }) as unknown as string; // RawSorobanTransaction = string (XDR)

  // Parse XDR to get hash for signing
  const tx = new Transaction(xdrString, networkPassphrase);
  const hash = '0x' + Buffer.from(tx.hash()).toString('hex');

  result.txId = storeBridgeTx(xdrString, stellarAddress);
  result.hash = hash;

  return result;
}

export async function submitStellarBridgeTransaction(
  txId: string,
  signature: string,
  stellarAddress: string
): Promise<{ txHash: string; status: string }> {
  const stored = retrieveBridgeTx(txId);
  if (!stored) throw new Error('Bridge transaction not found or expired');
  if (stored.stellarAddress !== stellarAddress) throw new Error('Address mismatch');

  // Reconstruct and sign
  const transaction = new Transaction(stored.xdr, networkPassphrase);
  const sigBytes = Buffer.from(signature.startsWith('0x') ? signature.slice(2) : signature, 'hex');
  const keypair = Keypair.fromPublicKey(stellarAddress);
  const hint = keypair.signatureHint();

  const decoratedSig = new xdr.DecoratedSignature({ hint, signature: sigBytes });
  transaction.addDecoratedSignature(decoratedSig);

  // Submit and poll using shared Soroban submit logic (60s timeout for bridge)
  // Delete from store only after success so the user can retry on submission failure
  const result = await submitSorobanTransaction(transaction, 'Bridge', 30);
  bridgeTxStore.delete(txId);
  return result;
}

export async function getBridgeTransferStatus(chainSymbol: string, txHash: string) {
  const allbridge = await initSdk();
  return allbridge.getTransferStatus(chainSymbol as ChainSymbol, txHash);
}
