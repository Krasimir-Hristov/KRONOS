import { describe, expect, it } from 'vitest';
import {
  PIN_LENGTH,
  PIN_MAX_FAILED_ATTEMPTS,
  PIN_REGEX,
  apiErrorResponseSchema,
  localeSuccessResponseSchema,
  loginRequestSchema,
  loginSuccessResponseSchema,
  pinCookiePayloadSchema,
  pinSuccessResponseSchema,
  pinVerifyRequestSchema,
  sessionStatusSchema,
  sessionSuccessResponseSchema,
  simpleOkResponseSchema,
} from '@/features/auth';

const VALID_USER_ID = '62fa2e93-fcdc-44a8-aeb4-72c9bd5af555';

describe('authSchema', () => {
  describe('PIN_REGEX and pinVerifyRequestSchema', () => {
    it('accepts strictly 6 numeric digits', () => {
      expect(PIN_LENGTH).toBe(6);
      expect(PIN_REGEX.test('000000')).toBe(true);
      expect(PIN_REGEX.test('482910')).toBe(true);

      expect(PIN_REGEX.test('12345')).toBe(false);
      expect(PIN_REGEX.test('1234567')).toBe(false);
      expect(PIN_REGEX.test('12345a')).toBe(false);
      expect(PIN_REGEX.test('12 456')).toBe(false);
    });

    it('accepts verify payload without confirmPin and matching setup payload', () => {
      expect(pinVerifyRequestSchema.safeParse({ pin: '482910' }).success).toBe(true);
      expect(
        pinVerifyRequestSchema.safeParse({ pin: '482910', confirmPin: '482910' }).success
      ).toBe(true);
    });

    it('rejects mismatched confirmPin with PIN_MISMATCH refinement on confirmPin path', () => {
      const parsed = pinVerifyRequestSchema.safeParse({
        pin: '482910',
        confirmPin: '482911',
      });

      expect(parsed.success).toBe(false);
      if (!parsed.success) {
        expect(parsed.error.issues[0]?.message).toBe('PIN_MISMATCH');
        expect(parsed.error.issues[0]?.path).toEqual(['confirmPin']);
      }
    });
  });

  describe('loginRequestSchema', () => {
    it('trims valid emails and accepts passwords with length 8..256', () => {
      const parsed = loginRequestSchema.safeParse({
        email: '  krasimir.xristov@gmail.com  ',
        password: 'strong-password-123',
      });

      expect(parsed.success).toBe(true);
      if (parsed.success) {
        expect(parsed.data.email).toBe('krasimir.xristov@gmail.com');
      }
    });

    it('rejects invalid email or short password', () => {
      expect(
        loginRequestSchema.safeParse({
          email: 'invalid-email',
          password: 'strong-password-123',
        }).success
      ).toBe(false);

      expect(
        loginRequestSchema.safeParse({
          email: 'user@example.com',
          password: 'short',
        }).success
      ).toBe(false);
    });
  });

  describe('pinCookiePayloadSchema', () => {
    it('validates UUID userId and integer timestamps', () => {
      expect(
        pinCookiePayloadSchema.safeParse({
          userId: VALID_USER_ID,
          iat: 1_764_880_000,
          exp: 1_764_923_200,
        }).success
      ).toBe(true);

      expect(
        pinCookiePayloadSchema.safeParse({
          userId: 'not-a-uuid',
          iat: 0,
          exp: 100,
        }).success
      ).toBe(false);

      expect(
        pinCookiePayloadSchema.safeParse({
          userId: VALID_USER_ID,
          iat: -1,
          exp: 0,
        }).success
      ).toBe(false);
    });
  });

  describe('sessionStatusSchema & response schemas', () => {
    it('accepts Postgres +00:00 offset ISO timestamps and Z timestamps', () => {
      const postgresLocked = sessionStatusSchema.safeParse({
        authenticated: true,
        pinSetupRequired: false,
        pinVerified: false,
        pinLockedUntil: '2026-12-04T21:15:30.123456+00:00',
        remainingAttempts: 0,
        user: {
          id: VALID_USER_ID,
          email: 'krasimir.xristov@gmail.com',
          displayName: 'Krasimir',
          role: 'admin',
          preferredLocale: 'bg',
        },
      });
      expect(postgresLocked.success).toBe(true);

      const utcLocked = sessionStatusSchema.safeParse({
        authenticated: true,
        pinSetupRequired: false,
        pinVerified: false,
        pinLockedUntil: '2026-12-04T21:15:30.000Z',
        remainingAttempts: PIN_MAX_FAILED_ATTEMPTS,
        user: null,
      });
      expect(utcLocked.success).toBe(true);
    });

    it('rejects remainingAttempts outside 0..5 or invalid timestamp', () => {
      expect(
        sessionStatusSchema.safeParse({
          authenticated: false,
          pinSetupRequired: false,
          pinVerified: false,
          pinLockedUntil: 'not-a-timestamp',
          remainingAttempts: 6,
          user: null,
        }).success
      ).toBe(false);
    });

    it('validates login, pin, locale, session, simpleOk, and error response contracts', () => {
      expect(
        loginSuccessResponseSchema.safeParse({
          ok: true,
          nextRoute: '/pin',
          pinSetupRequired: true,
          preferredLocale: 'bg',
        }).success
      ).toBe(true);

      expect(
        pinSuccessResponseSchema.safeParse({
          ok: true,
          mode: 'setup',
          nextRoute: '/',
          pinVerified: true,
        }).success
      ).toBe(true);

      expect(
        localeSuccessResponseSchema.safeParse({
          ok: true,
          locale: 'de',
        }).success
      ).toBe(true);

      expect(
        sessionSuccessResponseSchema.safeParse({
          ok: true,
          session: {
            authenticated: false,
            pinSetupRequired: false,
            pinVerified: false,
            pinLockedUntil: null,
            remainingAttempts: 5,
            user: null,
          },
        }).success
      ).toBe(true);

      expect(simpleOkResponseSchema.safeParse({ ok: true }).success).toBe(true);

      expect(
        apiErrorResponseSchema.safeParse({
          ok: false,
          code: 'PIN_LOCKED',
          message: 'Locked',
          lockedUntil: '2026-12-04T21:15:30+00:00',
          remainingAttempts: 0,
        }).success
      ).toBe(true);
    });
  });
});
