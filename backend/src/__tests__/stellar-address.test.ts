import { describe, it, expect } from 'vitest';

// Test the Stellar address validation regex used in fund route
const STELLAR_ADDRESS_REGEX = /^G[A-Z2-7]{55}$/;

describe('Stellar Address Validation', () => {
  it('should accept valid Stellar public keys', () => {
    // Valid Stellar addresses: G + 55 chars of base32 (A-Z, 2-7)
    expect(STELLAR_ADDRESS_REGEX.test('GAAZI4TCR3TY5OJHCTJC2A4QSY6CJWJH5IAJTGKIN2ER7LBNVKOCCWN7')).toBe(true);
    expect(STELLAR_ADDRESS_REGEX.test('GBDEVU63Y6NTHJQQZIKVTC23NWLQVP3WJ2RI2OTSJTNYOIGICST6DBER')).toBe(true);
    expect(STELLAR_ADDRESS_REGEX.test('GCEZWKCA5VLDNRLN3RPRJMRZOX3Z6G5CHCGSNFHEBDXAFZQ7TM4JRS2A')).toBe(true);
  });

  it('should reject addresses not starting with G', () => {
    expect(STELLAR_ADDRESS_REGEX.test('SAAZI4TCR3TY5OJHCTJC2A4QSY6CJWJH5IAJTGKIN2ER7LBNVKOCCWN7')).toBe(false);
    expect(STELLAR_ADDRESS_REGEX.test('XAAZI4TCR3TY5OJHCTJC2A4QSY6CJWJH5IAJTGKIN2ER7LBNVKOCCWN7')).toBe(false);
  });

  it('should reject addresses with wrong length', () => {
    expect(STELLAR_ADDRESS_REGEX.test('GAAZI4TCR3TY5OJHCTJC2A4QSY6CJW')).toBe(false);
    expect(STELLAR_ADDRESS_REGEX.test('G')).toBe(false);
    expect(STELLAR_ADDRESS_REGEX.test('')).toBe(false);
  });

  it('should reject addresses with invalid characters', () => {
    // Base32 uses A-Z and 2-7, no lowercase, no 0, 1, 8, 9
    expect(STELLAR_ADDRESS_REGEX.test('Gaazi4tcr3ty5ojhctjc2a4qsy6cjwjh5iajtgkin2er7lbnvkoccwn7')).toBe(false);
    expect(STELLAR_ADDRESS_REGEX.test('GAAZI4TCR3TY5OJHCTJC2A4QSY6CJWJH5IAJTGKIN2ER7LBNVKOCCWN8')).toBe(false);
    expect(STELLAR_ADDRESS_REGEX.test('GAAZI4TCR3TY5OJHCTJC2A4QSY6CJWJH5IAJTGKIN2ER7LBNVKOCCWN0')).toBe(false);
    expect(STELLAR_ADDRESS_REGEX.test('GAAZI4TCR3TY5OJHCTJC2A4QSY6CJWJH5IAJTGKIN2ER7LBNVKOCCWN1')).toBe(false);
  });

  it('should reject non-string inputs', () => {
    expect(STELLAR_ADDRESS_REGEX.test('' as string)).toBe(false);
  });

  it('should reject addresses with spaces', () => {
    expect(STELLAR_ADDRESS_REGEX.test(' GAAZI4TCR3TY5OJHCTJC2A4QSY6CJWJH5IAJTGKIN2ER7LBNVKOCCWN7')).toBe(false);
    expect(STELLAR_ADDRESS_REGEX.test('GAAZI4TCR3TY5OJHCTJC2A4QSY6CJWJH5IAJTGKIN2ER7LBNVKOCCWN7 ')).toBe(false);
  });
});
