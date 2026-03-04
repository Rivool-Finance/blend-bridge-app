import { Router, Request, Response } from 'express';
import { prepareBlendTransaction, prepareTrustlineTx, submitSignedTransaction } from '../services/transaction.js';
import { hasTrustline } from '../services/stellar.js';
import { getAssetInfo, isNativeAsset } from '../config/assets.js';

const router = Router();

router.post('/prepare', async (req: Request, res: Response) => {
  try {
    const { type, stellarAddress, assetId, amount } = req.body;

    if (!type || !stellarAddress || !assetId || !amount) {
      res.status(400).json({ error: 'Missing required fields: type, stellarAddress, assetId, amount' });
      return;
    }

    if (!['deposit', 'withdraw', 'borrow', 'repay'].includes(type)) {
      res.status(400).json({ error: 'Invalid type. Must be: deposit, withdraw, borrow, or repay' });
      return;
    }

    if (!/^G[A-Z2-7]{55}$/.test(stellarAddress)) {
      res.status(400).json({ error: 'Invalid Stellar address format' });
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

    const result = await prepareBlendTransaction(type, stellarAddress, assetId, amount);
    res.json(result);
  } catch (error) {
    console.error('Prepare transaction error:', error);
    const message = error instanceof Error ? error.message : 'Failed to prepare transaction';
    res.status(500).json({ error: message });
  }
});

// Check and prepare trustline if needed (used before bridge)
router.post('/ensure-trustline', async (req: Request, res: Response) => {
  try {
    const { stellarAddress, assetId } = req.body;

    if (!stellarAddress || !assetId) {
      res.status(400).json({ error: 'Missing required fields: stellarAddress, assetId' });
      return;
    }

    if (!/^G[A-Z2-7]{55}$/.test(stellarAddress)) {
      res.status(400).json({ error: 'Invalid Stellar address format' });
      return;
    }

    if (isNativeAsset(assetId)) {
      res.json({ needsTrustline: false });
      return;
    }

    const assetInfo = getAssetInfo(assetId);
    if (!assetInfo || !assetInfo.issuer) {
      res.status(400).json({ error: 'Unknown asset' });
      return;
    }

    const hasTrust = await hasTrustline(stellarAddress, assetInfo.code, assetInfo.issuer);
    if (hasTrust) {
      res.json({ needsTrustline: false });
      return;
    }

    const result = await prepareTrustlineTx(stellarAddress, assetInfo.code, assetInfo.issuer);
    res.json({ needsTrustline: true, txId: result.txId, hash: result.hash });
  } catch (error) {
    console.error('Ensure trustline error:', error);
    const message = error instanceof Error ? error.message : 'Failed to check trustline';
    res.status(500).json({ error: message });
  }
});

router.post('/submit', async (req: Request, res: Response) => {
  try {
    const { txId, signature, stellarAddress } = req.body;

    if (!txId || !signature || !stellarAddress) {
      res.status(400).json({ error: 'Missing required fields: txId, signature, stellarAddress' });
      return;
    }

    if (!/^G[A-Z2-7]{55}$/.test(stellarAddress)) {
      res.status(400).json({ error: 'Invalid Stellar address format' });
      return;
    }

    const result = await submitSignedTransaction(txId, signature, stellarAddress);
    res.json(result);
  } catch (error) {
    console.error('Submit transaction error:', error);
    const message = error instanceof Error ? error.message : 'Failed to submit transaction';
    res.status(500).json({ error: message });
  }
});

export default router;
