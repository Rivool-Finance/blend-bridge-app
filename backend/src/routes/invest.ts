import { Router, Request, Response } from 'express';
import { recordInvestment } from '../services/database.js';
import { getAssetInfo, isNativeAsset } from '../config/assets.js';

const router = Router();

const INVESTMENT_TYPES = ['deposit', 'withdraw', 'borrow', 'repay'] as const;
type InvestmentType = typeof INVESTMENT_TYPES[number];

const SUCCESS_MESSAGES: Record<InvestmentType, string> = {
  deposit: 'Deposit recorded successfully',
  withdraw: 'Withdrawal recorded successfully',
  borrow: 'Borrow recorded successfully',
  repay: 'Repay recorded successfully',
};

function createInvestHandler(type: InvestmentType) {
  return async (req: Request, res: Response) => {
    try {
      const { stellarAddress: rawAddress, txHash, assetId, amount } = req.body;
      const privyUserId = req.privyUserId!;

      if (!rawAddress || !txHash || !assetId || !amount) {
        res.status(400).json({ error: 'Missing required fields: stellarAddress, txHash, assetId, amount' });
        return;
      }

      const stellarAddress = (rawAddress as string).trim();

      if (!/^G[A-Z2-7]{55}$/.test(stellarAddress)) {
        res.status(400).json({ error: 'Invalid Stellar address format' });
        return;
      }
      if (!/^[a-fA-F0-9]{64}$/.test(txHash)) {
        res.status(400).json({ error: 'Invalid txHash format' });
        return;
      }

      const parsedAmount = parseFloat(amount);
      if (!isFinite(parsedAmount) || parsedAmount <= 0) {
        res.status(400).json({ error: 'Invalid amount: must be a positive number' });
        return;
      }

      if (!getAssetInfo(assetId) && !isNativeAsset(assetId)) {
        res.status(400).json({ error: 'Unknown asset' });
        return;
      }

      recordInvestment({ privyUserId, stellarAddress, txHash, assetId, amount: amount.toString(), type, status: 'completed' });
      res.status(201).json({ success: true, message: SUCCESS_MESSAGES[type], txHash });
    } catch (error) {
      console.error(`Record ${type} error:`, error);
      res.status(500).json({ error: `Failed to record ${type}` });
    }
  };
}

for (const type of INVESTMENT_TYPES) {
  router.post(`/${type}`, createInvestHandler(type));
}

export default router;
