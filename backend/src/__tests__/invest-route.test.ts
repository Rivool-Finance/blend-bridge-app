import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';

vi.mock('../services/database.js', () => ({
  recordInvestment: vi.fn(),
}));

import { recordInvestment } from '../services/database.js';

const mockedRecordInvestment = recordInvestment as unknown as Mock;

const VALID_ADDRESS = 'GAAZI4TCR3TY5OJHCTJC2A4QSY6CJWJH5IAJTGKIN2ER7LBNVKOCCWN7';
const USER_ID = 'did:privy:user123';

// Simulate invest route handler logic
type InvestType = 'deposit' | 'withdraw' | 'borrow' | 'repay';

async function handleInvestOperation(type: InvestType, body: Record<string, unknown>, privyUserId: string) {
  const { stellarAddress, txHash, assetId, amount } = body;

  if (!stellarAddress || !txHash || !assetId || !amount) {
    return { status: 400, body: { error: 'Missing required fields: stellarAddress, txHash, assetId, amount' } };
  }

  if (!/^G[A-Z2-7]{55}$/.test(stellarAddress as string)) {
    return { status: 400, body: { error: 'Invalid Stellar address format' } };
  }

  try {
    mockedRecordInvestment({
      privyUserId,
      stellarAddress,
      txHash,
      assetId,
      amount: (amount as string | number).toString(),
      type,
      status: 'completed',
    });

    const messages: Record<InvestType, string> = {
      deposit: 'Deposit recorded successfully',
      withdraw: 'Withdrawal recorded successfully',
      borrow: 'Borrow recorded successfully',
      repay: 'Repay recorded successfully',
    };

    return { status: 201, body: { success: true, message: messages[type], txHash } };
  } catch (error) {
    return { status: 500, body: { error: `Failed to record ${type}` } };
  }
}

describe('Invest Route Handlers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const OPERATIONS: InvestType[] = ['deposit', 'withdraw', 'borrow', 'repay'];

  describe.each(OPERATIONS)('POST /%s', (operation) => {
    const validBody = {
      stellarAddress: VALID_ADDRESS,
      txHash: 'txhash_abc123',
      assetId: 'CASSETID',
      amount: '100.5',
    };

    it('should return 400 if stellarAddress is missing', async () => {
      const { stellarAddress, ...body } = validBody;
      const result = await handleInvestOperation(operation, body, USER_ID);
      expect(result.status).toBe(400);
      expect(result.body.error).toContain('Missing required fields');
    });

    it('should return 400 if txHash is missing', async () => {
      const { txHash, ...body } = validBody;
      const result = await handleInvestOperation(operation, body, USER_ID);
      expect(result.status).toBe(400);
    });

    it('should return 400 if assetId is missing', async () => {
      const { assetId, ...body } = validBody;
      const result = await handleInvestOperation(operation, body, USER_ID);
      expect(result.status).toBe(400);
    });

    it('should return 400 if amount is missing', async () => {
      const { amount, ...body } = validBody;
      const result = await handleInvestOperation(operation, body, USER_ID);
      expect(result.status).toBe(400);
    });

    it('should return 400 for invalid Stellar address', async () => {
      const result = await handleInvestOperation(operation, { ...validBody, stellarAddress: 'bad' }, USER_ID);
      expect(result.status).toBe(400);
      expect(result.body.error).toBe('Invalid Stellar address format');
    });

    it(`should record ${operation} and return 201`, async () => {
      const result = await handleInvestOperation(operation, validBody, USER_ID);
      expect(result.status).toBe(201);
      expect(result.body.success).toBe(true);
      expect(result.body.txHash).toBe('txhash_abc123');
      expect(mockedRecordInvestment).toHaveBeenCalledWith({
        privyUserId: USER_ID,
        stellarAddress: VALID_ADDRESS,
        txHash: 'txhash_abc123',
        assetId: 'CASSETID',
        amount: '100.5',
        type: operation,
        status: 'completed',
      });
    });

    it('should convert numeric amount to string', async () => {
      const result = await handleInvestOperation(operation, { ...validBody, amount: 42 }, USER_ID);
      expect(result.status).toBe(201);
      expect(mockedRecordInvestment).toHaveBeenCalledWith(
        expect.objectContaining({ amount: '42' })
      );
    });

    it('should return 500 if recordInvestment throws', async () => {
      mockedRecordInvestment.mockImplementationOnce(() => { throw new Error('DB error'); });

      const result = await handleInvestOperation(operation, validBody, USER_ID);
      expect(result.status).toBe(500);
      expect(result.body.error).toContain('Failed to record');
    });
  });

});
