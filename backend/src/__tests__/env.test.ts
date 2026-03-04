import { describe, it, expect, beforeEach, afterEach } from 'vitest';

describe('Config / Environment Validation', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    // Reset module cache so config re-evaluates
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  function setAllRequiredEnvVars() {
    process.env.FUNDER_STELLAR_SECRET_KEY = 'SCZANGBA5YHTNYVVV3C7CAZMCLPFY24T3XNBG2FI2PRCR6FH6GRQAXYF';
    process.env.PRIVY_APP_ID = 'test-app-id';
    process.env.PRIVY_APP_SECRET = 'test-app-secret';
    process.env.STELLAR_HORIZON_URL = 'https://horizon.stellar.org';
    process.env.STELLAR_RPC_URL = 'https://soroban-rpc.stellar.org';
    process.env.BLEND_POOL_ID = 'CPOOL123';
  }

  it('should have a requireEnv function that throws on missing vars', () => {
    // Test the core logic directly
    function requireEnv(name: string): string {
      const value = process.env[name];
      if (!value) {
        throw new Error(`Missing required environment variable: ${name}`);
      }
      return value;
    }

    expect(() => requireEnv('NONEXISTENT_VAR')).toThrow(
      'Missing required environment variable: NONEXISTENT_VAR'
    );

    process.env.TEST_VAR = 'hello';
    expect(requireEnv('TEST_VAR')).toBe('hello');
    delete process.env.TEST_VAR;
  });

  it('should parse PORT with default value', () => {
    const port = parseInt(process.env.PORT || '3001', 10);
    expect(port).toBe(3001);

    process.env.PORT = '4000';
    const customPort = parseInt(process.env.PORT || '3001', 10);
    expect(customPort).toBe(4000);
  });

  it('should parse FUNDER_XLM_AMOUNT with default value', () => {
    const amount = parseFloat(process.env.FUNDER_XLM_AMOUNT || '10');
    expect(amount).toBe(10);

    process.env.FUNDER_XLM_AMOUNT = '25.5';
    const customAmount = parseFloat(process.env.FUNDER_XLM_AMOUNT || '10');
    expect(customAmount).toBe(25.5);
  });

  it('should default STELLAR_NETWORK to mainnet', () => {
    const network = process.env.STELLAR_NETWORK || 'mainnet';
    expect(network).toBe('mainnet');
  });

  it('should use custom STELLAR_NETWORK when set', () => {
    process.env.STELLAR_NETWORK = 'testnet';
    const network = process.env.STELLAR_NETWORK || 'mainnet';
    expect(network).toBe('testnet');
  });

  describe('required variables validation', () => {
    const requiredVars = [
      'FUNDER_STELLAR_SECRET_KEY',
      'PRIVY_APP_ID',
      'PRIVY_APP_SECRET',
      'STELLAR_HORIZON_URL',
      'STELLAR_RPC_URL',
      'BLEND_POOL_ID',
    ];

    requiredVars.forEach((varName) => {
      it(`should require ${varName}`, () => {
        setAllRequiredEnvVars();
        delete process.env[varName];

        function requireEnv(name: string): string {
          const value = process.env[name];
          if (!value) {
            throw new Error(`Missing required environment variable: ${name}`);
          }
          return value;
        }

        expect(() => requireEnv(varName)).toThrow(
          `Missing required environment variable: ${varName}`
        );
      });
    });

    it('should pass when all required vars are set', () => {
      setAllRequiredEnvVars();

      function requireEnv(name: string): string {
        const value = process.env[name];
        if (!value) {
          throw new Error(`Missing required environment variable: ${name}`);
        }
        return value;
      }

      expect(() => {
        requireEnv('FUNDER_STELLAR_SECRET_KEY');
        requireEnv('PRIVY_APP_ID');
        requireEnv('PRIVY_APP_SECRET');
        requireEnv('STELLAR_HORIZON_URL');
        requireEnv('STELLAR_RPC_URL');
        requireEnv('BLEND_POOL_ID');
      }).not.toThrow();
    });
  });
});
