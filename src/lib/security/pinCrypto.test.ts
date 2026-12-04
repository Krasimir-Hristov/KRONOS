import { describe, expect, it } from 'vitest';
import { PIN_SESSION_TTL_SECONDS } from '@/features/auth';
import {
  buildPinCookieOptions,
  hashPin,
  signPinSessionToken,
  verifyPinHash,
  verifyPinSessionToken,
} from '@/lib/security/pinCrypto';

const TEST_USER_ID = '62fa2e93-fcdc-44a8-aeb4-72c9bd5af555';
const OTHER_USER_ID = '11111111-2222-4333-8444-555555555555';
const TEST_SECRET = 'kronos-test-pin-secret-at-least-32-chars!!';
const WRONG_SECRET = 'wrong-pin-secret-at-least-32-characters!!';

describe('pinCrypto', () => {
  describe('hashPin & verifyPinHash', () => {
    it('generates scrypt$<salt>$<hash> format with unique random salts', async () => {
      const hashA = await hashPin('4829');
      const hashB = await hashPin('4829');

      expect(hashA).toMatch(/^scrypt\$[0-9a-f]{32}\$[0-9a-f]{128}$/);
      expect(hashB).toMatch(/^scrypt\$[0-9a-f]{32}\$[0-9a-f]{128}$/);
      expect(hashA).not.toBe(hashB);

      const saltA = hashA.split('$')[1];
      const saltB = hashB.split('$')[1];
      expect(saltA).not.toBe(saltB);
    });

    it('rejects non-4-digit PINs when hashing', async () => {
      await expect(hashPin('123')).rejects.toThrow();
      await expect(hashPin('12345')).rejects.toThrow();
      await expect(hashPin('12ab')).rejects.toThrow();
    });

    it('verifies matching PIN and rejects wrong or malformed inputs safely', async () => {
      const storedHash = await hashPin('4829');

      await expect(verifyPinHash('4829', storedHash)).resolves.toBe(true);
      await expect(verifyPinHash('4828', storedHash)).resolves.toBe(false);
      await expect(verifyPinHash('123', storedHash)).resolves.toBe(false);

      const malformedHashes = [
        '',
        'not-a-hash',
        'bcrypt$0123456789abcdef0123456789abcdef$0123',
        'scrypt$short$short',
        `scrypt$${'g'.repeat(32)}$${'a'.repeat(128)}`,
        'scrypt$a$b$c',
      ];

      for (const badHash of malformedHashes) {
        await expect(verifyPinHash('4829', badHash)).resolves.toBe(false);
      }
    });
  });

  describe('signPinSessionToken & verifyPinSessionToken', () => {
    it('signs and verifies valid tokens with expected TTL', () => {
      const now = 1_764_880_000;
      const token = signPinSessionToken(TEST_USER_ID, TEST_SECRET, now);

      expect(token.split('.')).toHaveLength(2);

      const payload = verifyPinSessionToken(token, TEST_USER_ID, TEST_SECRET, now + 60);
      expect(payload).toEqual({
        userId: TEST_USER_ID,
        iat: now,
        exp: now + PIN_SESSION_TTL_SECONDS,
      });
    });

    it('rejects missing, malformed, expired, cross-user, wrong-secret, and tampered tokens', () => {
      const now = 1_764_880_000;
      const token = signPinSessionToken(TEST_USER_ID, TEST_SECRET, now);
      const [payloadB64, sigB64] = token.split('.');

      expect(verifyPinSessionToken(undefined, TEST_USER_ID, TEST_SECRET, now)).toBeNull();
      expect(verifyPinSessionToken('', TEST_USER_ID, TEST_SECRET, now)).toBeNull();
      expect(verifyPinSessionToken('singlepart', TEST_USER_ID, TEST_SECRET, now)).toBeNull();
      expect(verifyPinSessionToken('a.b.c', TEST_USER_ID, TEST_SECRET, now)).toBeNull();

      expect(
        verifyPinSessionToken(
          token,
          TEST_USER_ID,
          TEST_SECRET,
          now + PIN_SESSION_TTL_SECONDS
        )
      ).toBeNull();

      expect(verifyPinSessionToken(token, OTHER_USER_ID, TEST_SECRET, now + 10)).toBeNull();
      expect(verifyPinSessionToken(token, TEST_USER_ID, WRONG_SECRET, now + 10)).toBeNull();

      const tamperedPayload = Buffer.from(
        JSON.stringify({ userId: OTHER_USER_ID, iat: now, exp: now + 99_999 })
      ).toString('base64url');
      expect(
        verifyPinSessionToken(`${tamperedPayload}.${sigB64}`, OTHER_USER_ID, TEST_SECRET, now)
      ).toBeNull();

      const flippedChar = sigB64.startsWith('a') ? 'b' : 'a';
      const tamperedSig = `${flippedChar}${sigB64.slice(1)}`;
      expect(
        verifyPinSessionToken(`${payloadB64}.${tamperedSig}`, TEST_USER_ID, TEST_SECRET, now)
      ).toBeNull();
    });
  });

  describe('buildPinCookieOptions', () => {
    it('sets secure flag according to isProduction and enforces httpOnly + lax + 12h maxAge', () => {
      expect(buildPinCookieOptions(true)).toEqual({
        httpOnly: true,
        sameSite: 'lax',
        secure: true,
        path: '/',
        maxAge: PIN_SESSION_TTL_SECONDS,
      });

      expect(buildPinCookieOptions(false)).toEqual({
        httpOnly: true,
        sameSite: 'lax',
        secure: false,
        path: '/',
        maxAge: PIN_SESSION_TTL_SECONDS,
      });
    });
  });
});
