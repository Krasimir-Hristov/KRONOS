import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PIN_MAX_FAILED_ATTEMPTS } from '@/features/auth';
import { verifyOrSetupPin } from '@/features/auth/server';
import { hashPin } from '@/lib/security/pinCrypto';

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
  vi.stubEnv('SUPABASE_STORAGE_BUCKET', undefined);
  vi.stubEnv('KRONOS_PIN_SECRET', TEST_PIN_SECRET);
  vi.stubEnv('KRONOS_VAULT_ENCRYPTION_KEY', 'kronos-test-vault-key-with-more-than-32-chars');
  vi.stubEnv('OPENROUTER_API_KEY', undefined);
};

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

    const result = await verifyOrSetupPin(USER_A_ID, '1357', '1357');

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.status).toBe(403);
      expect(result.code).toBe('PIN_ALREADY_SET');
    }
  });

  it('permanently disables initial setup once pin_hash is non-null even if confirmPin is provided', async () => {
    const existingHash = await hashPin('1234');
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

    const result = await verifyOrSetupPin(USER_A_ID, '9999', '9999');

    expect(mockRpcHandler).not.toHaveBeenCalledWith('set_initial_pin_hash', expect.anything());
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.status).toBe(401);
      expect(result.code).toBe('PIN_INVALID');
    }
  });

  it('enforces atomic 5-attempt lockout with 423 PIN_LOCKED and rejects even correct PINs while locked', async () => {
    const existingHash = await hashPin('2468');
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
      const res = await verifyOrSetupPin(USER_A_ID, '0000');
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.status).toBe(401);
        expect(res.code).toBe('PIN_INVALID');
        if (res.code === 'PIN_INVALID') {
          expect(res.remainingAttempts).toBe(PIN_MAX_FAILED_ATTEMPTS - attempt);
        }
      }
    }

    const fifthAttempt = await verifyOrSetupPin(USER_A_ID, '0000');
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
    const duringLock = await verifyOrSetupPin(USER_A_ID, '2468');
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

  it('rejects concurrent valid PIN with 423 PIN_LOCKED when reset_pin_failures returns false due to active lock', async () => {
    const existingHash = await hashPin('2468');
    const lockUntil = new Date(Date.now() + 15 * 60 * 1000).toISOString();

    mockMaybeSingle
      .mockResolvedValueOnce({
        data: {
          id: USER_A_ID,
          email: 'user@kronos.test',
          display_name: 'Kronos User',
          role: 'admin',
          preferred_locale: 'bg',
          pin_hash: existingHash,
          pin_failed_attempts: 4,
          pin_locked_until: null,
        },
        error: null,
      })
      .mockResolvedValueOnce({
        data: {
          id: USER_A_ID,
          email: 'user@kronos.test',
          display_name: 'Kronos User',
          role: 'admin',
          preferred_locale: 'bg',
          pin_hash: existingHash,
          pin_failed_attempts: 5,
          pin_locked_until: lockUntil,
        },
        error: null,
      });

    mockRpcHandler.mockImplementation((fnName) => {
      if (fnName === 'reset_pin_failures') {
        return makeRpcChain(false);
      }
      return makeRpcChain(null);
    });

    const raceResult = await verifyOrSetupPin(USER_A_ID, '2468');
    expect(raceResult).toEqual({
      ok: false,
      status: 423,
      code: 'PIN_LOCKED',
      lockedUntil: lockUntil,
      remainingAttempts: 0,
    });
  });
});
