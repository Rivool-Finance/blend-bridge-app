import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';

vi.mock('../services/bridge.js', () => {
  class BridgeUnavailableError extends Error {
    constructor(message: string) {
      super(message);
      this.name = 'BridgeUnavailableError';
    }
  }
  return {
    getBridgeQuote: vi.fn(),
    checkAllowance: vi.fn(),
    buildApproveTransaction: vi.fn(),
    buildEvmSendTransaction: vi.fn(),
    prepareStellarBridgeTransaction: vi.fn(),
    submitStellarBridgeTransaction: vi.fn(),
    getBridgeTransferStatus: vi.fn(),
    BridgeUnavailableError,
  };
});

// Local error class for instanceof checks in tests (matches name used in route)
class MockBridgeUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BridgeUnavailableError';
  }
}

import {
  getBridgeQuote,
  checkAllowance,
  buildApproveTransaction,
  buildEvmSendTransaction,
  prepareStellarBridgeTransaction,
  submitStellarBridgeTransaction,
  getBridgeTransferStatus,
} from '../services/bridge.js';

const mockedGetQuote = getBridgeQuote as unknown as Mock;
const mockedCheckAllowance = checkAllowance as unknown as Mock;
const mockedBuildApprove = buildApproveTransaction as unknown as Mock;
const mockedBuildSend = buildEvmSendTransaction as unknown as Mock;
const mockedPrepareStellar = prepareStellarBridgeTransaction as unknown as Mock;
const mockedSubmitStellar = submitStellarBridgeTransaction as unknown as Mock;
const mockedGetStatus = getBridgeTransferStatus as unknown as Mock;

// Simulate bridge route handler logic

function handleBridgeError(error: unknown) {
  if (error instanceof MockBridgeUnavailableError) {
    return { status: 503, body: { error: 'Bridge not available on testnet' } };
  }
  const message = error instanceof Error ? error.message : 'Bridge operation failed';
  return { status: 500, body: { error: message } };
}

async function handleGetQuote(query: Record<string, string | undefined>) {
  try {
    const { amount, direction } = query;
    if (!amount || !direction) {
      return { status: 400, body: { error: 'Missing required params: amount, direction' } };
    }
    if (direction !== 'base-to-stellar' && direction !== 'stellar-to-base') {
      return { status: 400, body: { error: 'direction must be base-to-stellar or stellar-to-base' } };
    }
    const quote = await mockedGetQuote(amount, direction);
    return { status: 200, body: quote };
  } catch (error) {
    return handleBridgeError(error);
  }
}

async function handleApprove(body: Record<string, unknown>) {
  try {
    const { ownerAddress, amount } = body;
    if (!ownerAddress || !amount) {
      return { status: 400, body: { error: 'Missing required fields: ownerAddress, amount' } };
    }
    const isAllowed = await mockedCheckAllowance(ownerAddress, amount);
    if (isAllowed) {
      return { status: 200, body: { approved: true, tx: null } };
    }
    const tx = await mockedBuildApprove(ownerAddress, amount);
    return { status: 200, body: { approved: false, tx } };
  } catch (error) {
    return handleBridgeError(error);
  }
}

async function handleSend(body: Record<string, unknown>) {
  try {
    const { amount, stellarAddress, evmAddress, direction } = body;
    if (!amount || !stellarAddress || !evmAddress || !direction) {
      return { status: 400, body: { error: 'Missing required fields: amount, stellarAddress, evmAddress, direction' } };
    }
    if (direction === 'base-to-stellar') {
      const tx = await mockedBuildSend(amount, evmAddress, stellarAddress);
      return { status: 200, body: { type: 'evm', tx } };
    } else if (direction === 'stellar-to-base') {
      const result = await mockedPrepareStellar(stellarAddress, amount, evmAddress);
      return { status: 200, body: { type: 'stellar', ...result } };
    }
    return { status: 400, body: { error: 'direction must be base-to-stellar or stellar-to-base' } };
  } catch (error) {
    return handleBridgeError(error);
  }
}

async function handleSubmitStellar(body: Record<string, unknown>) {
  try {
    const { txId, signature, stellarAddress } = body;
    if (!txId || !signature || !stellarAddress) {
      return { status: 400, body: { error: 'Missing required fields: txId, signature, stellarAddress' } };
    }
    const result = await mockedSubmitStellar(txId, signature, stellarAddress);
    return { status: 200, body: result };
  } catch (error) {
    return handleBridgeError(error);
  }
}

async function handleGetStatus(chainSymbol: string, txHash: string) {
  try {
    const status = await mockedGetStatus(chainSymbol, txHash);
    return { status: 200, body: status };
  } catch (error) {
    if (error instanceof MockBridgeUnavailableError) {
      return { status: 503, body: { error: 'Bridge not available on testnet' } };
    }
    return { status: 200, body: { send: null, receive: null, status: 'pending' } };
  }
}

describe('Bridge Route Handlers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('GET /quote', () => {
    it('should return 400 if amount is missing', async () => {
      const result = await handleGetQuote({ direction: 'base-to-stellar' });
      expect(result.status).toBe(400);
      expect(result.body.error).toContain('Missing required params');
    });

    it('should return 400 if direction is missing', async () => {
      const result = await handleGetQuote({ amount: '10' });
      expect(result.status).toBe(400);
    });

    it('should return 400 for invalid direction', async () => {
      const result = await handleGetQuote({ amount: '10', direction: 'eth-to-stellar' });
      expect(result.status).toBe(400);
      expect(result.body.error).toContain('direction must be');
    });

    it('should return quote for base-to-stellar', async () => {
      const mockQuote = { receiveAmount: '9.5', fee: '0.5', gasFee: '0.3', estimatedTimeMs: 60000 };
      mockedGetQuote.mockResolvedValue(mockQuote);

      const result = await handleGetQuote({ amount: '10', direction: 'base-to-stellar' });
      expect(result.status).toBe(200);
      expect(result.body).toEqual(mockQuote);
    });

    it('should return quote for stellar-to-base', async () => {
      mockedGetQuote.mockResolvedValue({ receiveAmount: '9', fee: '1', gasFee: '0.5', estimatedTimeMs: null });

      const result = await handleGetQuote({ amount: '10', direction: 'stellar-to-base' });
      expect(result.status).toBe(200);
      expect(mockedGetQuote).toHaveBeenCalledWith('10', 'stellar-to-base');
    });

    it('should return 503 if bridge is unavailable', async () => {
      mockedGetQuote.mockRejectedValue(new MockBridgeUnavailableError('SDK init failed'));

      const result = await handleGetQuote({ amount: '10', direction: 'base-to-stellar' });
      expect(result.status).toBe(503);
      expect(result.body.error).toBe('Bridge not available on testnet');
    });
  });

  describe('POST /approve', () => {
    it('should return 400 if ownerAddress is missing', async () => {
      const result = await handleApprove({ amount: '10' });
      expect(result.status).toBe(400);
    });

    it('should return 400 if amount is missing', async () => {
      const result = await handleApprove({ ownerAddress: '0xabc' });
      expect(result.status).toBe(400);
    });

    it('should return approved=true if allowance is sufficient', async () => {
      mockedCheckAllowance.mockResolvedValue(true);

      const result = await handleApprove({ ownerAddress: '0xabc', amount: '10' });
      expect(result.status).toBe(200);
      expect(result.body).toEqual({ approved: true, tx: null });
      expect(mockedBuildApprove).not.toHaveBeenCalled();
    });

    it('should return approve transaction if allowance is insufficient', async () => {
      mockedCheckAllowance.mockResolvedValue(false);
      const mockTx = { from: '0xabc', to: '0xdef', data: '0x...' };
      mockedBuildApprove.mockResolvedValue(mockTx);

      const result = await handleApprove({ ownerAddress: '0xabc', amount: '10' });
      expect(result.status).toBe(200);
      expect(result.body).toEqual({ approved: false, tx: mockTx });
    });
  });

  describe('POST /send', () => {
    const validBody = {
      amount: '10',
      stellarAddress: 'GAAZI4TCR3TY5OJHCTJC2A4QSY6CJWJH5IAJTGKIN2ER7LBNVKOCCWN7',
      evmAddress: '0xabc',
      direction: 'base-to-stellar',
    };

    it('should return 400 if required fields are missing', async () => {
      const result = await handleSend({ amount: '10' });
      expect(result.status).toBe(400);
    });

    it('should return EVM tx for base-to-stellar', async () => {
      const mockTx = { from: '0xabc', to: '0xbridge', data: '0x...' };
      mockedBuildSend.mockResolvedValue(mockTx);

      const result = await handleSend(validBody);
      expect(result.status).toBe(200);
      expect(result.body).toEqual({ type: 'evm', tx: mockTx });
      expect(mockedBuildSend).toHaveBeenCalledWith('10', '0xabc', validBody.stellarAddress);
    });

    it('should return Stellar prepare result for stellar-to-base', async () => {
      const mockResult = { txId: 'uuid', hash: '0xhash', needsTrustline: false };
      mockedPrepareStellar.mockResolvedValue(mockResult);

      const result = await handleSend({ ...validBody, direction: 'stellar-to-base' });
      expect(result.status).toBe(200);
      expect(result.body).toEqual({ type: 'stellar', ...mockResult });
    });

    it('should return 400 for invalid direction', async () => {
      const result = await handleSend({ ...validBody, direction: 'invalid' });
      expect(result.status).toBe(400);
    });
  });

  describe('POST /submit-stellar', () => {
    it('should return 400 if fields are missing', async () => {
      const result = await handleSubmitStellar({ txId: 'uuid' });
      expect(result.status).toBe(400);
    });

    it('should return submit result on success', async () => {
      const mockResult = { txHash: 'hash', status: 'SUCCESS' };
      mockedSubmitStellar.mockResolvedValue(mockResult);

      const result = await handleSubmitStellar({ txId: 'uuid', signature: '0xsig', stellarAddress: 'GABC' });
      expect(result.status).toBe(200);
      expect(result.body).toEqual(mockResult);
    });

    it('should return 500 on error', async () => {
      mockedSubmitStellar.mockRejectedValue(new Error('Expired'));

      const result = await handleSubmitStellar({ txId: 'uuid', signature: '0xsig', stellarAddress: 'GABC' });
      expect(result.status).toBe(500);
      expect(result.body.error).toBe('Expired');
    });
  });

  describe('GET /status/:chainSymbol/:txHash', () => {
    it('should return transfer status', async () => {
      const mockStatus = { send: { status: 'done' }, receive: { status: 'done' }, status: 'completed' };
      mockedGetStatus.mockResolvedValue(mockStatus);

      const result = await handleGetStatus('BAS', '0xtxhash');
      expect(result.status).toBe(200);
      expect(result.body).toEqual(mockStatus);
    });

    it('should return 503 if bridge is unavailable', async () => {
      mockedGetStatus.mockRejectedValue(new MockBridgeUnavailableError('unavailable'));

      const result = await handleGetStatus('BAS', '0xtxhash');
      expect(result.status).toBe(503);
    });

    it('should return pending status on generic error', async () => {
      mockedGetStatus.mockRejectedValue(new Error('transfer not found'));

      const result = await handleGetStatus('BAS', '0xtxhash');
      expect(result.status).toBe(200);
      expect(result.body).toEqual({ send: null, receive: null, status: 'pending' });
    });
  });
});
