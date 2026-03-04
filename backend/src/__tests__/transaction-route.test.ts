import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';

// Mock dependencies before importing
vi.mock('../services/transaction.js', () => ({
  prepareBlendTransaction: vi.fn(),
  prepareTrustlineTx: vi.fn(),
  submitSignedTransaction: vi.fn(),
}));

vi.mock('../services/stellar.js', () => ({
  hasTrustline: vi.fn(),
}));

vi.mock('../config/assets.js', () => ({
  getAssetInfo: vi.fn(),
  isNativeAsset: vi.fn(),
}));

import { prepareBlendTransaction, submitSignedTransaction } from '../services/transaction.js';
import { hasTrustline } from '../services/stellar.js';
import { getAssetInfo, isNativeAsset } from '../config/assets.js';

const mockedPrepare = prepareBlendTransaction as unknown as Mock;
const mockedSubmit = submitSignedTransaction as unknown as Mock;
const mockedHasTrustline = hasTrustline as unknown as Mock;
const mockedGetAssetInfo = getAssetInfo as unknown as Mock;
const mockedIsNativeAsset = isNativeAsset as unknown as Mock;

const VALID_ADDRESS = 'GAAZI4TCR3TY5OJHCTJC2A4QSY6CJWJH5IAJTGKIN2ER7LBNVKOCCWN7';
const VALID_ASSET_ID = 'CAQCFVLOBK5GIULPNZRGATJJMIZL5BSP7X5YJVMGCPTUEPFM4AVSRCJU';

// Simulate route handler logic from routes/transaction.ts

async function handlePrepare(body: Record<string, unknown>) {
  const { type, stellarAddress, assetId, amount } = body;

  if (!type || !stellarAddress || !assetId || !amount) {
    return { status: 400, body: { error: 'Missing required fields: type, stellarAddress, assetId, amount' } };
  }

  if (!['deposit', 'withdraw', 'borrow', 'repay'].includes(type as string)) {
    return { status: 400, body: { error: 'Invalid type. Must be: deposit, withdraw, borrow, or repay' } };
  }

  if (!/^G[A-Z2-7]{55}$/.test(stellarAddress as string)) {
    return { status: 400, body: { error: 'Invalid Stellar address format' } };
  }

  try {
    const result = await mockedPrepare(type, stellarAddress, assetId, amount);
    return { status: 200, body: result };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to prepare transaction';
    return { status: 500, body: { error: message } };
  }
}

async function handleEnsureTrustline(body: Record<string, unknown>) {
  const { stellarAddress, assetId } = body;

  if (!stellarAddress || !assetId) {
    return { status: 400, body: { error: 'Missing required fields: stellarAddress, assetId' } };
  }

  if (!/^G[A-Z2-7]{55}$/.test(stellarAddress as string)) {
    return { status: 400, body: { error: 'Invalid Stellar address format' } };
  }

  if (mockedIsNativeAsset(assetId)) {
    return { status: 200, body: { needsTrustline: false } };
  }

  const assetInfo = mockedGetAssetInfo(assetId);
  if (!assetInfo || !assetInfo.issuer) {
    return { status: 400, body: { error: 'Unknown asset' } };
  }

  const hasTrust = await mockedHasTrustline(stellarAddress, assetInfo.code, assetInfo.issuer);
  if (hasTrust) {
    return { status: 200, body: { needsTrustline: false } };
  }

  return { status: 200, body: { needsTrustline: true, txId: 'mock-tx-id', hash: '0xmockhash' } };
}

async function handleSubmit(body: Record<string, unknown>) {
  const { txId, signature, stellarAddress } = body;

  if (!txId || !signature || !stellarAddress) {
    return { status: 400, body: { error: 'Missing required fields: txId, signature, stellarAddress' } };
  }

  if (!/^G[A-Z2-7]{55}$/.test(stellarAddress as string)) {
    return { status: 400, body: { error: 'Invalid Stellar address format' } };
  }

  try {
    const result = await mockedSubmit(txId, signature, stellarAddress);
    return { status: 200, body: result };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to submit transaction';
    return { status: 500, body: { error: message } };
  }
}

describe('Transaction Route Handlers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('POST /prepare', () => {
    it('should return 400 if type is missing', async () => {
      const result = await handlePrepare({ stellarAddress: VALID_ADDRESS, assetId: VALID_ASSET_ID, amount: '10' });
      expect(result.status).toBe(400);
      expect(result.body.error).toContain('Missing required fields');
    });

    it('should return 400 if stellarAddress is missing', async () => {
      const result = await handlePrepare({ type: 'deposit', assetId: VALID_ASSET_ID, amount: '10' });
      expect(result.status).toBe(400);
    });

    it('should return 400 if assetId is missing', async () => {
      const result = await handlePrepare({ type: 'deposit', stellarAddress: VALID_ADDRESS, amount: '10' });
      expect(result.status).toBe(400);
    });

    it('should return 400 if amount is missing', async () => {
      const result = await handlePrepare({ type: 'deposit', stellarAddress: VALID_ADDRESS, assetId: VALID_ASSET_ID });
      expect(result.status).toBe(400);
    });

    it('should return 400 for invalid type', async () => {
      const result = await handlePrepare({ type: 'stake', stellarAddress: VALID_ADDRESS, assetId: VALID_ASSET_ID, amount: '10' });
      expect(result.status).toBe(400);
      expect(result.body.error).toContain('Invalid type');
    });

    it('should return 400 for invalid Stellar address', async () => {
      const result = await handlePrepare({ type: 'deposit', stellarAddress: 'INVALID', assetId: VALID_ASSET_ID, amount: '10' });
      expect(result.status).toBe(400);
      expect(result.body.error).toBe('Invalid Stellar address format');
    });

    it('should accept all valid operation types', async () => {
      mockedPrepare.mockResolvedValue({ txId: 'id', hash: '0xabc', needsTrustline: false });

      for (const type of ['deposit', 'withdraw', 'borrow', 'repay']) {
        const result = await handlePrepare({ type, stellarAddress: VALID_ADDRESS, assetId: VALID_ASSET_ID, amount: '10' });
        expect(result.status).toBe(200);
      }
      expect(mockedPrepare).toHaveBeenCalledTimes(4);
    });

    it('should return prepare result on success', async () => {
      const prepareResult = { txId: 'uuid-123', hash: '0xdeadbeef', needsTrustline: false };
      mockedPrepare.mockResolvedValue(prepareResult);

      const result = await handlePrepare({ type: 'deposit', stellarAddress: VALID_ADDRESS, assetId: VALID_ASSET_ID, amount: '100' });
      expect(result.status).toBe(200);
      expect(result.body).toEqual(prepareResult);
      expect(mockedPrepare).toHaveBeenCalledWith('deposit', VALID_ADDRESS, VALID_ASSET_ID, '100');
    });

    it('should return 500 if prepareBlendTransaction throws', async () => {
      mockedPrepare.mockRejectedValue(new Error('Soroban RPC unavailable'));

      const result = await handlePrepare({ type: 'deposit', stellarAddress: VALID_ADDRESS, assetId: VALID_ASSET_ID, amount: '10' });
      expect(result.status).toBe(500);
      expect(result.body.error).toBe('Soroban RPC unavailable');
    });
  });

  describe('POST /ensure-trustline', () => {
    it('should return 400 if stellarAddress is missing', async () => {
      const result = await handleEnsureTrustline({ assetId: VALID_ASSET_ID });
      expect(result.status).toBe(400);
    });

    it('should return 400 if assetId is missing', async () => {
      const result = await handleEnsureTrustline({ stellarAddress: VALID_ADDRESS });
      expect(result.status).toBe(400);
    });

    it('should return 400 for invalid Stellar address', async () => {
      const result = await handleEnsureTrustline({ stellarAddress: 'bad', assetId: VALID_ASSET_ID });
      expect(result.status).toBe(400);
      expect(result.body.error).toBe('Invalid Stellar address format');
    });

    it('should return needsTrustline=false for native asset', async () => {
      mockedIsNativeAsset.mockReturnValue(true);

      const result = await handleEnsureTrustline({ stellarAddress: VALID_ADDRESS, assetId: 'native-xlm-contract' });
      expect(result.status).toBe(200);
      expect(result.body).toEqual({ needsTrustline: false });
    });

    it('should return 400 for unknown asset', async () => {
      mockedIsNativeAsset.mockReturnValue(false);
      mockedGetAssetInfo.mockReturnValue(undefined);

      const result = await handleEnsureTrustline({ stellarAddress: VALID_ADDRESS, assetId: 'CUNKNOWN' });
      expect(result.status).toBe(400);
      expect(result.body.error).toBe('Unknown asset');
    });

    it('should return needsTrustline=false if trustline already exists', async () => {
      mockedIsNativeAsset.mockReturnValue(false);
      mockedGetAssetInfo.mockReturnValue({ code: 'USDC', issuer: 'GISSUER', contractId: VALID_ASSET_ID, decimals: 7 });
      mockedHasTrustline.mockResolvedValue(true);

      const result = await handleEnsureTrustline({ stellarAddress: VALID_ADDRESS, assetId: VALID_ASSET_ID });
      expect(result.status).toBe(200);
      expect(result.body).toEqual({ needsTrustline: false });
    });

    it('should return needsTrustline=true if no trustline', async () => {
      mockedIsNativeAsset.mockReturnValue(false);
      mockedGetAssetInfo.mockReturnValue({ code: 'USDC', issuer: 'GISSUER', contractId: VALID_ASSET_ID, decimals: 7 });
      mockedHasTrustline.mockResolvedValue(false);

      const result = await handleEnsureTrustline({ stellarAddress: VALID_ADDRESS, assetId: VALID_ASSET_ID });
      expect(result.status).toBe(200);
      expect(result.body.needsTrustline).toBe(true);
    });
  });

  describe('POST /submit', () => {
    it('should return 400 if txId is missing', async () => {
      const result = await handleSubmit({ signature: '0xabc', stellarAddress: VALID_ADDRESS });
      expect(result.status).toBe(400);
    });

    it('should return 400 if signature is missing', async () => {
      const result = await handleSubmit({ txId: 'uuid', stellarAddress: VALID_ADDRESS });
      expect(result.status).toBe(400);
    });

    it('should return 400 if stellarAddress is missing', async () => {
      const result = await handleSubmit({ txId: 'uuid', signature: '0xabc' });
      expect(result.status).toBe(400);
    });

    it('should return 400 for invalid Stellar address', async () => {
      const result = await handleSubmit({ txId: 'uuid', signature: '0xabc', stellarAddress: 'bad' });
      expect(result.status).toBe(400);
      expect(result.body.error).toBe('Invalid Stellar address format');
    });

    it('should return submit result on success', async () => {
      const submitResult = { txHash: 'txhash123', status: 'SUCCESS' };
      mockedSubmit.mockResolvedValue(submitResult);

      const result = await handleSubmit({ txId: 'uuid', signature: '0xabc', stellarAddress: VALID_ADDRESS });
      expect(result.status).toBe(200);
      expect(result.body).toEqual(submitResult);
      expect(mockedSubmit).toHaveBeenCalledWith('uuid', '0xabc', VALID_ADDRESS);
    });

    it('should return 500 if submit throws', async () => {
      mockedSubmit.mockRejectedValue(new Error('Transaction not found or expired'));

      const result = await handleSubmit({ txId: 'uuid', signature: '0xabc', stellarAddress: VALID_ADDRESS });
      expect(result.status).toBe(500);
      expect(result.body.error).toBe('Transaction not found or expired');
    });
  });
});
