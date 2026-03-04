import { describe, it, expect, beforeAll } from 'vitest';
import { getNetworkConfig, type NetworkConfig } from '../config/networks.js';

describe('Config / Networks', () => {
  describe('getNetworkConfig', () => {
    it('should return mainnet config', () => {
      const cfg = getNetworkConfig('mainnet');
      expect(cfg.networkPassphrase).toBe('Public Global Stellar Network ; September 2015');
      expect(cfg.baseChainId).toBe(8453);
    });

    it('should return testnet config', () => {
      const cfg = getNetworkConfig('testnet');
      expect(cfg.networkPassphrase).toBe('Test SDF Network ; September 2015');
      expect(cfg.baseChainId).toBe(84532);
    });

    it('should throw on unknown network', () => {
      expect(() => getNetworkConfig('devnet')).toThrow(
        "Unknown network: devnet. Use 'mainnet' or 'testnet'."
      );
    });

    it('should throw on empty string', () => {
      expect(() => getNetworkConfig('')).toThrow('Unknown network');
    });
  });

  describe('mainnet config structure', () => {
    let cfg: NetworkConfig;

    beforeAll(() => {
      cfg = getNetworkConfig('mainnet');
    });

    it('should have XLM, USDC, and BLND assets', () => {
      const codes = Object.values(cfg.assets).map((a) => a.code);
      expect(codes).toContain('XLM');
      expect(codes).toContain('USDC');
      expect(codes).toContain('BLND');
    });

    it('should have XLM with null issuer', () => {
      const xlm = Object.values(cfg.assets).find((a) => a.code === 'XLM');
      expect(xlm).toBeDefined();
      expect(xlm!.issuer).toBeNull();
      expect(xlm!.decimals).toBe(7);
    });

    it('should have USDC with issuer set', () => {
      const usdc = Object.values(cfg.assets).find((a) => a.code === 'USDC');
      expect(usdc).toBeDefined();
      expect(usdc!.issuer).toBeTypeOf('string');
      expect(usdc!.issuer).toMatch(/^G[A-Z2-7]{55}$/);
    });

    it('should have matching nativeXlmContract as XLM asset key', () => {
      expect(cfg.assets[cfg.nativeXlmContract]).toBeDefined();
      expect(cfg.assets[cfg.nativeXlmContract].code).toBe('XLM');
    });

    it('should have matching stellarUsdcContract as USDC asset key', () => {
      expect(cfg.assets[cfg.stellarUsdcContract]).toBeDefined();
      expect(cfg.assets[cfg.stellarUsdcContract].code).toBe('USDC');
    });

    it('should have USDC issuer matching usdcIssuer field', () => {
      const usdc = cfg.assets[cfg.stellarUsdcContract];
      expect(usdc.issuer).toBe(cfg.usdcIssuer);
    });

    it('should have valid Base USDC address (EVM hex)', () => {
      expect(cfg.baseUsdcAddress).toMatch(/^0x[a-fA-F0-9]{40}$/);
    });

    it('should have all assets with 7 decimals (Stellar standard)', () => {
      for (const asset of Object.values(cfg.assets)) {
        expect(asset.decimals).toBe(7);
      }
    });

    it('should have contractId matching the asset key', () => {
      for (const [key, asset] of Object.entries(cfg.assets)) {
        expect(asset.contractId).toBe(key);
      }
    });
  });

  describe('testnet config structure', () => {
    let cfg: NetworkConfig;

    beforeAll(() => {
      cfg = getNetworkConfig('testnet');
    });

    it('should have XLM, USDC, and BLND assets', () => {
      const codes = Object.values(cfg.assets).map((a) => a.code);
      expect(codes).toContain('XLM');
      expect(codes).toContain('USDC');
      expect(codes).toContain('BLND');
    });

    it('should use different contract IDs than mainnet', () => {
      const mainnet = getNetworkConfig('mainnet');
      expect(cfg.nativeXlmContract).not.toBe(mainnet.nativeXlmContract);
      expect(cfg.stellarUsdcContract).not.toBe(mainnet.stellarUsdcContract);
    });

    it('should use Base Sepolia chain ID (84532)', () => {
      expect(cfg.baseChainId).toBe(84532);
    });

    it('should have different Base USDC address than mainnet', () => {
      const mainnet = getNetworkConfig('mainnet');
      expect(cfg.baseUsdcAddress).not.toBe(mainnet.baseUsdcAddress);
    });
  });
});
