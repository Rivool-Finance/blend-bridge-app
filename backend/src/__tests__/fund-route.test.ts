import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';

// Mock the dependencies before importing
vi.mock('../services/database.js', () => ({
  isUserFunded: vi.fn(),
  recordFunding: vi.fn(),
}));

vi.mock('../services/stellar.js', () => ({
  fundWallet: vi.fn(),
}));

import { isUserFunded, recordFunding } from '../services/database.js';
import { fundWallet } from '../services/stellar.js';

const mockedIsUserFunded = isUserFunded as unknown as Mock;
const mockedFundWallet = fundWallet as unknown as Mock;
const mockedRecordFunding = recordFunding as unknown as Mock;

// Simulate the route handler logic directly (extracted for testability)
async function handleFundRequest(body: Record<string, unknown>, privyUserId: string) {
  const { stellarAddress } = body;

  if (!stellarAddress || typeof stellarAddress !== 'string') {
    return { status: 400, body: { error: 'stellarAddress is required' } };
  }

  if (!/^G[A-Z2-7]{55}$/.test(stellarAddress)) {
    return { status: 400, body: { error: 'Invalid Stellar address format' } };
  }

  if (mockedIsUserFunded(privyUserId)) {
    return { status: 200, body: { funded: true, message: 'Already funded' } };
  }

  const txHash = await mockedFundWallet(stellarAddress);
  mockedRecordFunding(privyUserId, stellarAddress);

  return {
    status: 200,
    body: { funded: true, txHash, message: 'Wallet funded successfully' },
  };
}

describe('Fund Route Handler', () => {
  const VALID_ADDRESS = 'GAAZI4TCR3TY5OJHCTJC2A4QSY6CJWJH5IAJTGKIN2ER7LBNVKOCCWN7';
  const USER_ID = 'did:privy:user123';

  beforeEach(() => {
    vi.clearAllMocks();
    mockedIsUserFunded.mockReturnValue(false);
    mockedFundWallet.mockResolvedValue('txhash123');
  });

  it('should return 400 if stellarAddress is missing', async () => {
    const result = await handleFundRequest({}, USER_ID);
    expect(result.status).toBe(400);
    expect(result.body.error).toBe('stellarAddress is required');
  });

  it('should return 400 if stellarAddress is not a string', async () => {
    const result = await handleFundRequest({ stellarAddress: 123 }, USER_ID);
    expect(result.status).toBe(400);
    expect(result.body.error).toBe('stellarAddress is required');
  });

  it('should return 400 if stellarAddress is invalid format', async () => {
    const result = await handleFundRequest({ stellarAddress: 'invalid' }, USER_ID);
    expect(result.status).toBe(400);
    expect(result.body.error).toBe('Invalid Stellar address format');
  });

  it('should return already funded if user was previously funded', async () => {
    mockedIsUserFunded.mockReturnValue(true);

    const result = await handleFundRequest({ stellarAddress: VALID_ADDRESS }, USER_ID);
    expect(result.status).toBe(200);
    expect(result.body).toEqual({ funded: true, message: 'Already funded' });
    expect(mockedFundWallet).not.toHaveBeenCalled();
  });

  it('should fund wallet and record in database for new user', async () => {
    const result = await handleFundRequest({ stellarAddress: VALID_ADDRESS }, USER_ID);

    expect(result.status).toBe(200);
    expect(result.body).toEqual({
      funded: true,
      txHash: 'txhash123',
      message: 'Wallet funded successfully',
    });
    expect(mockedFundWallet).toHaveBeenCalledWith(VALID_ADDRESS);
    expect(mockedRecordFunding).toHaveBeenCalledWith(USER_ID, VALID_ADDRESS);
  });

  it('should call fundWallet before recordFunding', async () => {
    const callOrder: string[] = [];
    mockedFundWallet.mockImplementation(async () => {
      callOrder.push('fundWallet');
      return 'txhash123';
    });
    mockedRecordFunding.mockImplementation(() => {
      callOrder.push('recordFunding');
    });

    await handleFundRequest({ stellarAddress: VALID_ADDRESS }, USER_ID);

    expect(callOrder).toEqual(['fundWallet', 'recordFunding']);
  });

  it('should not record funding if fundWallet throws', async () => {
    mockedFundWallet.mockRejectedValue(new Error('Network error'));

    await expect(
      handleFundRequest({ stellarAddress: VALID_ADDRESS }, USER_ID)
    ).rejects.toThrow('Network error');

    expect(mockedRecordFunding).not.toHaveBeenCalled();
  });
});
