import { Router, Request, Response } from 'express';
import { isUserFunded, recordFunding } from '../services/database.js';
import { fundWallet, getWalletBalances } from '../services/stellar.js';

const router = Router();

router.post('/', async (req: Request, res: Response) => {
  try {
    const { stellarAddress: rawAddress } = req.body;
    const privyUserId = req.privyUserId!;

    if (!rawAddress || typeof rawAddress !== 'string') {
      res.status(400).json({ error: 'stellarAddress is required' });
      return;
    }

    const stellarAddress = rawAddress.trim();

    if (!/^G[A-Z2-7]{55}$/.test(stellarAddress)) {
      res.status(400).json({ error: 'Invalid Stellar address format' });
      return;
    }

    if (isUserFunded(privyUserId)) {
      res.status(200).json({ funded: true, message: 'Already funded' });
      return;
    }

    const txHash = await fundWallet(stellarAddress);
    recordFunding(privyUserId, stellarAddress);

    res.status(200).json({
      funded: true,
      txHash,
      message: 'Wallet funded successfully',
    });
  } catch (error) {
    console.error('[fund] Error:', error);
    res.status(500).json({ error: 'Failed to fund wallet' });
  }
});

router.get('/balances/:address', async (req: Request, res: Response) => {
  try {
    const address = req.params.address as string;

    if (!/^G[A-Z2-7]{55}$/.test(address)) {
      res.status(400).json({ error: 'Invalid Stellar address format' });
      return;
    }

    const balances = await getWalletBalances(address);
    res.json({ balances });
  } catch (error) {
    console.error('[balances] Error:', error);
    res.status(500).json({ error: 'Failed to get balances' });
  }
});

export default router;
