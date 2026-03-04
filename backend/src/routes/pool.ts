import { Router, Request, Response } from 'express';
import { getPoolInfo } from '../services/blend.js';

const router = Router();

let cachedPoolInfo: Awaited<ReturnType<typeof getPoolInfo>> | null = null;
let cacheTimestamp = 0;
const CACHE_TTL_MS = 60_000;

router.get('/', async (_req: Request, res: Response) => {
  try {
    const now = Date.now();
    if (cachedPoolInfo && now - cacheTimestamp < CACHE_TTL_MS) {
      res.json(cachedPoolInfo);
      return;
    }

    const poolInfo = await getPoolInfo();
    cachedPoolInfo = poolInfo;
    cacheTimestamp = now;

    res.json(poolInfo);
  } catch (error) {
    console.error('Pool info error:', error);
    res.status(500).json({ error: 'Failed to fetch pool info' });
  }
});

export default router;
