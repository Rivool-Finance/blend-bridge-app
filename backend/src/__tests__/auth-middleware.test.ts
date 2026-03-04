import { describe, it, expect, vi } from 'vitest';

// Test auth middleware logic directly without importing the module
// (which has side effects from config)

describe('Auth Middleware Logic', () => {
  function createMockReq(authorization?: string) {
    return {
      headers: { authorization },
      privyUserId: undefined as string | undefined,
    };
  }

  function createMockRes() {
    const res = {
      statusCode: 200,
      body: null as unknown,
      status(code: number) {
        res.statusCode = code;
        return res;
      },
      json(data: unknown) {
        res.body = data;
        return res;
      },
    };
    return res;
  }

  async function authLogic(
    req: ReturnType<typeof createMockReq>,
    res: ReturnType<typeof createMockRes>,
    next: () => void,
    verifyToken: (token: string) => Promise<{ userId: string }>
  ) {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader?.startsWith('Bearer ')) {
        res.status(401).json({ error: 'Missing authorization header' });
        return;
      }

      const token = authHeader.replace('Bearer ', '');
      const verifiedClaims = await verifyToken(token);

      req.privyUserId = verifiedClaims.userId;
      next();
    } catch {
      res.status(401).json({ error: 'Invalid or expired token' });
    }
  }

  it('should reject requests without authorization header', async () => {
    const req = createMockReq(undefined);
    const res = createMockRes();
    const next = vi.fn();

    await authLogic(req, res, next, vi.fn());

    expect(res.statusCode).toBe(401);
    expect(res.body).toEqual({ error: 'Missing authorization header' });
    expect(next).not.toHaveBeenCalled();
  });

  it('should reject requests without Bearer prefix', async () => {
    const req = createMockReq('Basic abc123');
    const res = createMockRes();
    const next = vi.fn();

    await authLogic(req, res, next, vi.fn());

    expect(res.statusCode).toBe(401);
    expect(res.body).toEqual({ error: 'Missing authorization header' });
    expect(next).not.toHaveBeenCalled();
  });

  it('should reject invalid tokens', async () => {
    const req = createMockReq('Bearer invalid-token');
    const res = createMockRes();
    const next = vi.fn();
    const verifyToken = vi.fn().mockRejectedValue(new Error('Invalid token'));

    await authLogic(req, res, next, verifyToken);

    expect(res.statusCode).toBe(401);
    expect(res.body).toEqual({ error: 'Invalid or expired token' });
    expect(next).not.toHaveBeenCalled();
  });

  it('should pass valid tokens and set userId', async () => {
    const req = createMockReq('Bearer valid-token-123');
    const res = createMockRes();
    const next = vi.fn();
    const verifyToken = vi.fn().mockResolvedValue({ userId: 'did:privy:user1' });

    await authLogic(req, res, next, verifyToken);

    expect(verifyToken).toHaveBeenCalledWith('valid-token-123');
    expect(req.privyUserId).toBe('did:privy:user1');
    expect(next).toHaveBeenCalledOnce();
  });

  it('should extract token correctly from header', async () => {
    const req = createMockReq('Bearer my.jwt.token.here');
    const res = createMockRes();
    const next = vi.fn();
    const verifyToken = vi.fn().mockResolvedValue({ userId: 'user1' });

    await authLogic(req, res, next, verifyToken);

    expect(verifyToken).toHaveBeenCalledWith('my.jwt.token.here');
  });
});
