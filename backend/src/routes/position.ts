import { Router, Request, Response } from 'express';
import { getUserPosition } from '../services/blend.js';

const router = Router();

router.get('/:stellarAddress', async (req: Request<{ stellarAddress: string }>, res: Response) => {
  try {
    const stellarAddress = req.params.stellarAddress;

    if (!/^G[A-Z2-7]{55}$/.test(stellarAddress)) {
      res.status(400).json({ error: 'Invalid Stellar address format' });
      return;
    }

    const position = await getUserPosition(stellarAddress);
    res.json(position);
  } catch (error) {
    console.error('Position fetch error:', error);
    res.status(500).json({ error: 'Failed to fetch user position' });
  }
});

export default router;
