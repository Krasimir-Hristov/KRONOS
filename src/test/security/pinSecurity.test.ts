import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PIN_MAX_FAILED_ATTEMPTS, PIN_SESSION_TTL_SECONDS } from '@/features/auth';
import { verifyOrSetupPin } from '@/features/auth/server';
import {
  hashPin,
  signPinSessionToken,
  verifyPinHash,
  verifyPinSessionToken,
} from '@/lib/security/pinCrypto';

interface MockProfileRow {
  id: string;
  email: string;
  display_name: string;
  role: 'admin' | 'member';
  preferred_locale: 'bg' | 'en' | 'el' | 'de';
  pin_hash: string | null;
  pin_failed_attempts: number;
  pin_locked_until: string | null;
}

interface RpcResponse<T> {
  data: T;
  error: null;
}

interface RpcResultChain<TSingle, TDefault = TSingle> extends PromiseLike<RpcResponse<TDefault>> {
  single: () => Promise<RpcResponse<TSingle>>;
  maybeSingle: () => Promise<RpcResponse<TSingle>>;
}

const USER_A_ID = '62fa2e93-fcdc-44a8-aeb4-72c9bd5af555';
const USER_B_ID = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const TEST_PIN_SECRET = 'kronos-test-pin-secret-with-more-than-32-chars';

const mockMaybeSingle = vi.fn<() => Promise<{ data: MockProfileRow | null; error: null }>>();
const mockRpcHandler = vi.fn<(fnName: string, args?: Record<string, unknown>) => RpcResultChain<unknown, unknown>>();

const makeRpcChain = <TSingle, TDefault = TSingle>(
  singleData: TSingle,
  listData?: TDefault
): RpcResultChain<TSingle, TDefault> => {
  const singlePromise = Promise.resolve({ data: singleData, error: null as null });
  const defaultPromise = Promise.resolve({
    data: (listData !== undefined ? listData : singleData) as TDefault,
    error: null as null,
  });
  return {
    single: () => singlePromise,
    maybeSingle: () => singlePromise,
    then: <TResult1 = RpcResponse<TDefault>, TResult2 = never>(
      onfulfilled?: ((value: RpcResponse<TDefault>) => TResult1 | PromiseLike<TResult1>) | null,
      onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
    ) => defaultPromise.then(onfulfilled, onrejected),
  };
};

vi.mock('next/headers', () => ({
  cookies: vi.fn(async () => ({
    get: () => undefined,
    getAll: () => [],
  })),
}));

vi.mock('@/lib/supabase/serverClient', () => ({
  createServerSupabaseClient: vi.fn(async () => ({
    auth: {
      getUser: async () => ({ data: { user: null }, error: null }),
    },
  })),
}));

vi.mock('@/lib/supabase/adminClient', () => ({
  createAdminSupabaseClient: vi.fn(() => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: mockMaybeSingle,
        }),
      }),
    }),
    rpc: (fnName: string, args?: Record<string, unknown>) => mockRpcHandler(fnName, args),
  })),
}));

const stubTestEnv = (): void => {
  vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://kronos.test');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_test_key_placeholder');
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'sb_secret_test_key_placeholder_value');
  vi.stubEnv('KRONOS_PIN_SECRET', TEST_PIN_SECRET);
  vi.stubEnv('KRONOS_VAULT_ENCRYPTION_KEY', 'kronos-test-vault-key-with-more-than-32-chars');
};

describe('pinCrypto timing-safe and token security', () => {
  it('verifies matching PINs and safely rejects wrong or malformed hashes without throwing', async () => {
    const stored = await hashPin('482910');
    expect(stored).toMatch(/^scrypt\$[0-9a-f]{32}\$[0-9a-f]{128}$/);

    await expect(verifyPinHash('482910', stored)).resolves.toBe(true);
    await expect(verifyPinHash('000000', stored)).resolves.toBe(false);
    await expect(verifyPinHash('48291', stored)).resolves.toBe(false);

    const malformedHashes = [
      '',
      'plain-text-pin',
      'scrypt$short$short',
      'bcrypt$00112233445566778899aabbccddeeff$' + 'a'.repeat(128),
      'scrypt$00112233445566778899aabbccddeeff$' + 'z'.repeat(128),
      'scrypt$00112233445566778899aabbccddeeff$ab$extra',
    ];
    for (const malformed of malformedHashes) {
      await expect(verifyPinHash('482910', malformed)).resolves.toBe(false);
    }
  });

  it('rejects cross-user, expired, and signature-tampered PIN session tokens', () => {
    const issuedAt = 1_700_000_000;
    const token = signPinSessionToken(USER_A_ID, TEST_PIN_SECRET, issuedAt);

    // Valid for owning user before expiry
    const valid = verifyPinSessionToken(token, USER_A_ID, TEST_PIN_SECRET, issuedAt + 60);
    expect(valid).toEqual({
      userId: USER_A_ID,
      iat: issuedAt,
      exp: issuedAt + PIN_SESSION_TTL_SECONDS,
    });

    // Cross-user rejection
    expect(verifyPinSessionToken(token, USER_B_ID, TEST_PIN_SECRET, issuedAt + 60)).toBeNull();

    // Expired at exact exp and after exp
    expect(
      verifyPinSessionToken(token, USER_A_ID, TEST_PIN_SECRET, issuedAt + PIN_SESSION_TTL_SECONDS)
    ).toBeNull();
    expect(
      verifyPinSessionToken(token, USER_A_ID, TEST_PIN_SECRET, issuedAt + PIN_SESSION_TTL_SECONDS + 1)
    ).toBeNull();

    // Signature tampering (same length character flip)
    const [payloadB64, sigB64] = token.split('.');
    const flippedLastChar = sigB64.endsWith('A') ? 'B' : 'A';
    const tamperedSigToken = `${payloadB64}.${sigB64.slice(0, -1)}${flippedLastChar}`;
    expect(verifyPinSessionToken(tamperedSigToken, USER_A_ID, TEST_PIN_SECRET, issuedAt + 10)).toBeNull();

    // Payload tampering & wrong secret & malformed tokens
    const tamperedPayloadToken = `e30.${sigB64}`;
    expect(verifyPinSessionToken(tamperedPayloadToken, USER_A_ID, TEST_PIN_SECRET, issuedAt + 10)).toBeNull();
    expect(verifyPinSessionToken(token, USER_A_ID, 'different-secret-at-least-32-characters-long', issuedAt + 10)).toBeNull();
    expect(verifyPinSessionToken(undefined, USER_A_ID, TEST_PIN_SECRET, issuedAt + 10)).toBeNull();
    expect(verifyPinSessionToken('malformed', USER_A_ID, TEST_PIN_SECRET, issuedAt + 10)).toBeNull();
    expect(verifyPinSessionToken(`${token}.extra`, USER_A_ID, TEST_PIN_SECRET, issuedAt + 10)).toBeNull();
  });
});

describe('verifyOrSetupPin security boundaries', () => {
  beforeEach(() => {
    stubTestEnv();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  it('returns 403 PIN_ALREADY_SET when atomic set_initial_pin_hash returns false', async () => {
    mockMaybeSingle.mockResolvedValue({
      data: {
        id: USER_A_ID,
        email: 'user@kronos.test',
        display_name: 'Kronos User',
        role: 'admin',
        preferred_locale: 'bg',
        pin_hash: null,
        pin_failed_attempts: 0,
        pin_locked_until: null,
      },
      error: null,
    });
    mockRpcHandler.mockImplementation((fnName) => {
      if (fnName === 'set_initial_pin_hash') {
        return makeRpcChain(false);
      }
      return makeRpcChain(null);
    });

    const result = await verifyOrSetupPin(USER_A_ID, '135790', '135790');

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.status).toBe(403);
      expect(result.code).toBe('PIN_ALREADY_SET');
    }
  });

  it('permanently disables initial setup once pin_hash is non-null even if confirmPin is provided', async () => {
    const existingHash = await hashPin('123456');
    mockMaybeSingle.mockResolvedValue({
      data: {
        id: USER_A_ID,
        email: 'user@kronos.test',
        display_name: 'Kronos User',
        role: 'admin',
        preferred_locale: 'bg',
        pin_hash: existingHash,
        pin_failed_attempts: 0,
        pin_locked_until: null,
      },
      error: null,
    });
    mockRpcHandler.mockImplementation((fnName) => {
      if (fnName === 'record_pin_failure') {
        const row = { failed_attempts: 1, locked_until: null };
        return makeRpcChain(row, [row]);
      }
      return makeRpcChain(null);
    });

    const result = await verifyOrSetupPin(USER_A_ID, '999999', '999999');

    expect(mockRpcHandler).not.toHaveBeenCalledWith('set_initial_pin_hash', expect.anything());
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.status).toBe(401);
      expect(result.code).toBe('PIN_INVALID');
    }
  });

  it('enforces atomic 5-attempt lockout with 423 PIN_LOCKED and rejects even correct PINs while locked', async () => {
    const existingHash = await hashPin('246810');
    const lockUntil = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    let attemptCounter = 0;

    mockMaybeSingle.mockImplementation(async () => ({
      data: {
        id: USER_A_ID,
        email: 'user@kronos.test',
        display_name: 'Kronos User',
        role: 'admin',
        preferred_locale: 'bg',
        pin_hash: existingHash,
        pin_failed_attempts: attemptCounter,
        pin_locked_until: attemptCounter >= PIN_MAX_FAILED_ATTEMPTS ? lockUntil : null,
      },
      error: null,
    }));

    mockRpcHandler.mockImplementation((fnName) => {
      if (fnName === 'record_pin_failure') {
        attemptCounter += 1;
        const row = {
          failed_attempts: attemptCounter,
          locked_until: attemptCounter >= PIN_MAX_FAILED_ATTEMPTS ? lockUntil : null,
        };
        return makeRpcChain(row, [row]);
      }
      return makeRpcChain(null);
    });

    for (let attempt = 1; attempt < PIN_MAX_FAILED_ATTEMPTS; attempt += 1) {
      const res = await verifyOrSetupPin(USER_A_ID, '000000');
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.status).toBe(401);
        expect(res.code).toBe('PIN_INVALID');
        if (res.code === 'PIN_INVALID') {
          expect(res.remainingAttempts).toBe(PIN_MAX_FAILED_ATTEMPTS - attempt);
        }
      }
    }

    const fifthAttempt = await verifyOrSetupPin(USER_A_ID, '000000');
    expect(fifthAttempt.ok).toBe(false);
    if (!fifthAttempt.ok) {
      expect(fifthAttempt.status).toBe(423);
      expect(fifthAttempt.code).toBe('PIN_LOCKED');
      if (fifthAttempt.code === 'PIN_LOCKED') {
        expect(fifthAttempt.lockedUntil).toBe(lockUntil);
        expect(fifthAttempt.remainingAttempts).toBe(0);
      }
    }

    // Even the correct PIN must be blocked while pin_locked_until is active
    const duringLock = await verifyOrSetupPin(USER_A_ID, '246810');
    expect(duringLock.ok).toBe(false);
    if (!duringLock.ok) {
      expect(duringLock.status).toBe(423);
      expect(duringLock.code).toBe('PIN_LOCKED');
      if (duringLock.code === 'PIN_LOCKED') {
        expect(duringLock.remainingAttempts).toBe(0);
      }
    }
    expect(mockRpcHandler).not.toHaveBeenCalledWith('reset_pin_failures', expect.anything());
  });
});
