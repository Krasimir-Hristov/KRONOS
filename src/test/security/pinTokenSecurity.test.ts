import { describe, expect, it } from 'vitest';
import { PIN_SESSION_TTL_SECONDS } from '@/features/auth';
import {
  hashPin,
  signPinSessionToken,
  verifyPinHash,
  verifyPinSessionToken,
} from '@/lib/security/pinCrypto';

const USER_A_ID = '62fa2e93-fcdc-44a8-aeb4-72c9bd5af555';
const USER_B_ID = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const TEST_PIN_SECRET = 'kronos-test-pin-secret-with-more-than-32-chars';

describe('pinCrypto timing-safe and token security', () => {
  it('verifies matching PINs and safely rejects wrong or malformed hashes without throwing', async () => {
    const stored = await hashPin('4829');
    expect(stored).toMatch(/^scrypt\$[0-9a-f]{32}\$[0-9a-f]{128}$/);

    await expect(verifyPinHash('4829', stored)).resolves.toBe(true);
    await expect(verifyPinHash('0000', stored)).resolves.toBe(false);
    await expect(verifyPinHash('482', stored)).resolves.toBe(false);

    const malformedHashes = [
      '',
      'plain-text-pin',
      'scrypt$short$short',
      'bcrypt$00112233445566778899aabbccddeeff$' + 'a'.repeat(128),
      'scrypt$00112233445566778899aabbccddeeff$' + 'z'.repeat(128),
      'scrypt$00112233445566778899aabbccddeeff$ab$extra',
    ];
    for (const malformed of malformedHashes) {
      await expect(verifyPinHash('4829', malformed)).resolves.toBe(false);
    }
  });

  it('rejects cross-user, expired, and signature-tampered PIN session tokens', () => {
    const issuedAt = 1_700_000_000;
    const token = signPinSessionToken(USER_A_ID, TEST_PIN_SECRET, issuedAt);

    const valid = verifyPinSessionToken(token, USER_A_ID, TEST_PIN_SECRET, issuedAt + 60);
    expect(valid).toEqual({
      userId: USER_A_ID,
      iat: issuedAt,
      exp: issuedAt + PIN_SESSION_TTL_SECONDS,
    });

    expect(verifyPinSessionToken(token, USER_B_ID, TEST_PIN_SECRET, issuedAt + 60)).toBeNull();
    expect(
      verifyPinSessionToken(token, USER_A_ID, TEST_PIN_SECRET, issuedAt + PIN_SESSION_TTL_SECONDS)
    ).toBeNull();
    expect(
      verifyPinSessionToken(token, USER_A_ID, TEST_PIN_SECRET, issuedAt + PIN_SESSION_TTL_SECONDS + 1)
    ).toBeNull();

    const [payloadB64, sigB64] = token.split('.');
    const flippedLastChar = sigB64.endsWith('A') ? 'B' : 'A';
    const tamperedSigToken = `${payloadB64}.${sigB64.slice(0, -1)}${flippedLastChar}`;
    expect(verifyPinSessionToken(tamperedSigToken, USER_A_ID, TEST_PIN_SECRET, issuedAt + 10)).toBeNull();

    const tamperedPayloadToken = `e30.${sigB64}`;
    expect(verifyPinSessionToken(tamperedPayloadToken, USER_A_ID, TEST_PIN_SECRET, issuedAt + 10)).toBeNull();
    expect(verifyPinSessionToken(token, USER_A_ID, 'different-secret-at-least-32-characters-long', issuedAt + 10)).toBeNull();
    expect(verifyPinSessionToken(undefined, USER_A_ID, TEST_PIN_SECRET, issuedAt + 10)).toBeNull();
    expect(verifyPinSessionToken('malformed', USER_A_ID, TEST_PIN_SECRET, issuedAt + 10)).toBeNull();
    expect(verifyPinSessionToken(`${token}.extra`, USER_A_ID, TEST_PIN_SECRET, issuedAt + 10)).toBeNull();
  });
});
