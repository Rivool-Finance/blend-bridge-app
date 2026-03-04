import { PrivyClient } from '@privy-io/server-auth';
import { Request, Response, NextFunction } from 'express';
import { config } from '../config/env.js';

const privy = new PrivyClient(config.privyAppId, config.privyAppSecret);

declare global {
  namespace Express {
    interface Request {
      privyUserId?: string;
    }
  }
}

export async function authMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Missing authorization header' });
      return;
    }

    const token = authHeader.replace('Bearer ', '');
    const verifiedClaims = await privy.verifyAuthToken(token);

    req.privyUserId = verifiedClaims.userId;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
}
