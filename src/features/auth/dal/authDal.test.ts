import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PIN_COOKIE_NAME, PIN_MAX_FAILED_ATTEMPTS } from '@/features/auth';
import { hashPin, signPinSessionToken, verifyPinSessionToken } from '@/lib/security/pinCrypto';
import {
  createMockProfile,
  createSupabaseMock,
  type ProfileRow,
  type SupabaseMockHandle,
} from '@/test/mocks/supabaseMock';

const TEST_USER_ID = '62fa2e93-fcdc-44a8-aeb4-72c9bd5af555';
const TEST_PIN_SECRET = 'kronos-test-pin-secret-at-least-32-chars!!';

const mockCookieGet = vi.fn<(name: string) => { name: string; value: string } | undefined>();

let serverMock: SupabaseMockHandle = createSupabaseMock();
let adminMock: SupabaseMockHandle = createSupabaseMock();

vi.mock('next/headers', () => ({
  cookies: vi.fn(async () => ({ get: mockCookieGet })),
}));

vi.mock('@/config/envSchema', () => ({
  getServerEnv: vi.fn(() => ({
    NEXT_PUBLIC_APP_URL: 'https://kronos.example.com',
    NEXT_PUBLIC_SUPABASE_URL: 'https://palvqeenplzvvfbzvumq.supabase.co',
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test_key',
    SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_test_key',
    SUPABASE_STORAGE_BUCKET: 'kronos-vault',
    KRONOS_PIN_SECRET: TEST_PIN_SECRET,
    KRONOS_VAULT_ENCRYPTION_KEY: 'kronos-test-vault-key-at-least-32-chars!!',
    NODE_ENV: 'test',
  })),
}));

vi.mock('@/lib/supabase/serverClient', () => ({
  createServerSupabaseClient: vi.fn(async () => serverMock.client),
}));

vi.mock('@/lib/supabase/adminClient', () => ({
  createAdminSupabaseClient: vi.fn(() => adminMock.client),
}));

import { AuthGuardError, getSessionState, requireAuthAndPin, verifyOrSetupPin } from './authDal';

const arrangeSession = (profileOverrides: Partial<ProfileRow> | null, cookieToken?: string): ProfileRow | null => {
  const profile = profileOverrides === null ? null : createMockProfile(profileOverrides);
  serverMock = createSupabaseMock({
    user: { id: TEST_USER_ID, email: profile?.email ?? 'krasimir.xristov@gmail.com' },
  });
  adminMock = createSupabaseMock({ profile });
  if (cookieToken !== undefined) {
    mockCookieGet.mockImplementation((name) =>
      name === PIN_COOKIE_NAME ? { name, value: cookieToken } : undefined
    );
  }
  return profile;
};

describe('authDal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCookieGet.mockReturnValue(undefined);
    serverMock = createSupabaseMock();
    adminMock = createSupabaseMock();
  });

  describe('getSessionState', () => {
    it('returns unauthenticated state when no Supabase user exists', async () => {
      expect(await getSessionState()).toEqual({
        authenticated: false,
        pinSetupRequired: false,
        pinVerified: false,
        pinLockedUntil: null,
        remainingAttempts: PIN_MAX_FAILED_ATTEMPTS,
        user: null,
      });
    });

    it('fails closed when authenticated user has no profile row', async () => {
      arrangeSession(null);
      const state = await getSessionState();

      expect(state.authenticated).toBe(false);
      expect(state.user).toBeNull();
    });

    it('detects pinSetupRequired when pin_hash is null', async () => {
      const profile = arrangeSession({ pin_hash: null });
      const state = await getSessionState();

      expect(state.authenticated).toBe(true);
      expect(state.pinSetupRequired).toBe(true);
      expect(state.pinVerified).toBe(false);
      expect(state.remainingAttempts).toBe(5);
      expect(state.user).toEqual({
        id: profile?.id,
        email: profile?.email,
        displayName: profile?.display_name,
        role: 'admin',
        preferredLocale: 'bg',
      });
    });

    it('resets effective remainingAttempts to 5 and clears pinLockedUntil when lockout expired', async () => {
      const expiredLock = new Date(Date.now() - 60_000).toISOString();
      arrangeSession({
        pin_hash: 'scrypt$00$00',
        pin_failed_attempts: 5,
        pin_locked_until: expiredLock,
      });

      const state = await getSessionState();
      expect(state.pinLockedUntil).toBeNull();
      expect(state.remainingAttempts).toBe(5);
    });

    it('reports remainingAttempts 0 and preserves pinLockedUntil during active lockout', async () => {
      const activeLock = new Date(Date.now() + 300_000).toISOString();
      arrangeSession({
        pin_hash: 'scrypt$00$00',
        pin_failed_attempts: 5,
        pin_locked_until: activeLock,
      });

      const state = await getSessionState();
      expect(state.pinLockedUntil).toBe(activeLock);
      expect(state.remainingAttempts).toBe(0);
    });

    it('marks pinVerified true when PIN cookie is valid and never leaks pin_hash', async () => {
      const token = signPinSessionToken(TEST_USER_ID, TEST_PIN_SECRET);
      arrangeSession({ pin_hash: 'scrypt$00$00' }, token);

      const state = await getSessionState();
      expect(state.authenticated).toBe(true);
      expect(state.pinSetupRequired).toBe(false);
      expect(state.pinVerified).toBe(true);
      expect(state.user).not.toBeNull();
      expect(Object.keys(state.user ?? {})).not.toContain('pin_hash');
    });
  });

  describe('requireAuthAndPin', () => {
    it('throws AuthGuardError 401 UNAUTHORIZED when unauthenticated', async () => {
      await expect(requireAuthAndPin()).rejects.toMatchObject({
        name: 'AuthGuardError',
        status: 401,
        code: 'UNAUTHORIZED',
      });
    });

    it('throws AuthGuardError 403 PIN_REQUIRED when authenticated without PIN cookie', async () => {
      arrangeSession({ pin_hash: 'scrypt$00$00' });

      await expect(requireAuthAndPin()).rejects.toBeInstanceOf(AuthGuardError);
      await expect(requireAuthAndPin()).rejects.toMatchObject({
        status: 403,
        code: 'PIN_REQUIRED',
      });
    });

    it('returns authenticated user when PIN cookie is verified', async () => {
      const token = signPinSessionToken(TEST_USER_ID, TEST_PIN_SECRET);
      arrangeSession({ pin_hash: 'scrypt$00$00' }, token);

      const result = await requireAuthAndPin();
      expect(result.user.id).toBe(TEST_USER_ID);
    });
  });

  describe('verifyOrSetupPin', () => {
    it('fails closed with 401 UNAUTHORIZED if profile does not exist', async () => {
      adminMock = createSupabaseMock({ profile: null });
      expect(await verifyOrSetupPin(TEST_USER_ID, '4829')).toEqual({
        ok: false,
        status: 401,
        code: 'UNAUTHORIZED',
      });
    });

    it('enforces confirmPin, mismatch, and atomic PIN_ALREADY_SET race protection on setup', async () => {
      const profile = createMockProfile({ pin_hash: null });
      adminMock = createSupabaseMock({ profile });

      expect(await verifyOrSetupPin(TEST_USER_ID, '4829')).toEqual({
        ok: false,
        status: 400,
        code: 'PIN_CONFIRM_REQUIRED',
      });
      expect(await verifyOrSetupPin(TEST_USER_ID, '4829', '4828')).toEqual({
        ok: false,
        status: 400,
        code: 'PIN_MISMATCH',
      });

      adminMock = createSupabaseMock({ profile, setInitialPinHashResult: { data: false, error: null } });
      expect(await verifyOrSetupPin(TEST_USER_ID, '4829', '4829')).toEqual({
        ok: false,
        status: 403,
        code: 'PIN_ALREADY_SET',
      });
    });

    it('completes initial PIN setup and issues verifiable session token', async () => {
      const profile = createMockProfile({ pin_hash: null });
      adminMock = createSupabaseMock({ profile, setInitialPinHashResult: { data: true, error: null } });

      const result = await verifyOrSetupPin(TEST_USER_ID, '4829', '4829');
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.mode).toBe('setup');
        expect(verifyPinSessionToken(result.token, TEST_USER_ID, TEST_PIN_SECRET)).not.toBeNull();
      }
      expect(adminMock.client.rpc).toHaveBeenCalledWith(
        'set_initial_pin_hash',
        expect.objectContaining({ p_user_id: TEST_USER_ID })
      );
    });

    it('verifies valid PIN, handles invalid PIN (401), and enforces lockout (423)', async () => {
      const storedHash = await hashPin('4829');
      const profile = createMockProfile({ pin_hash: storedHash });

      adminMock = createSupabaseMock({ profile });
      const validResult = await verifyOrSetupPin(TEST_USER_ID, '4829');
      expect(validResult.ok).toBe(true);
      if (validResult.ok) expect(validResult.mode).toBe('verify');
      expect(adminMock.client.rpc).toHaveBeenCalledWith('reset_pin_failures', { p_user_id: TEST_USER_ID });

      adminMock = createSupabaseMock({
        profile,
        recordPinFailureResult: { data: { failed_attempts: 2, locked_until: null }, error: null },
      });
      expect(await verifyOrSetupPin(TEST_USER_ID, '0000')).toEqual({
        ok: false,
        status: 401,
        code: 'PIN_INVALID',
        remainingAttempts: 3,
      });

      const lockIso = new Date(Date.now() + 900_000).toISOString();
      adminMock = createSupabaseMock({
        profile,
        recordPinFailureResult: { data: { failed_attempts: 5, locked_until: lockIso }, error: null },
      });
      expect(await verifyOrSetupPin(TEST_USER_ID, '0000')).toEqual({
        ok: false,
        status: 423,
        code: 'PIN_LOCKED',
        lockedUntil: lockIso,
        remainingAttempts: 0,
      });

      adminMock = createSupabaseMock({
        profile: createMockProfile({ pin_hash: storedHash, pin_failed_attempts: 5, pin_locked_until: lockIso }),
      });
      expect(await verifyOrSetupPin(TEST_USER_ID, '4829')).toEqual({
        ok: false,
        status: 423,
        code: 'PIN_LOCKED',
        lockedUntil: lockIso,
        remainingAttempts: 0,
      });
      expect(adminMock.client.rpc).not.toHaveBeenCalled();

      // Concurrent race: valid PIN matches stale snapshot, but DB lock engages before reset_pin_failures runs
      const staleProfile = createMockProfile({ pin_hash: storedHash, pin_failed_attempts: 4, pin_locked_until: null });
      const lockedProfile = createMockProfile({ pin_hash: storedHash, pin_failed_attempts: 5, pin_locked_until: lockIso });
      adminMock = createSupabaseMock({ profile: staleProfile, resetPinFailuresResult: { data: false, error: null } });
      adminMock.spies.maybeSingle
        .mockResolvedValueOnce({ data: staleProfile, error: null })
        .mockResolvedValueOnce({ data: lockedProfile, error: null });
      expect(await verifyOrSetupPin(TEST_USER_ID, '4829')).toEqual({
        ok: false,
        status: 423,
        code: 'PIN_LOCKED',
        lockedUntil: lockIso,
        remainingAttempts: 0,
      });

      adminMock = createSupabaseMock({ profile: staleProfile, resetPinFailuresResult: { data: false, error: null } });
      adminMock.spies.maybeSingle
        .mockResolvedValueOnce({ data: staleProfile, error: null })
        .mockResolvedValueOnce({ data: null, error: { message: 'db timeout' } });
      await expect(verifyOrSetupPin(TEST_USER_ID, '4829')).rejects.toThrow('Failed to load latest PIN lock status.');
    });
  });
});
