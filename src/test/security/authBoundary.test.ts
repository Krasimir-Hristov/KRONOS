import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PIN_COOKIE_NAME } from '@/features/auth';
import { AuthGuardError, getSessionState, requireAuthAndPin } from '@/features/auth/server';
import { hashPin, signPinSessionToken } from '@/lib/security/pinCrypto';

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

const TEST_USER_ID = '62fa2e93-fcdc-44a8-aeb4-72c9bd5af555';
const TEST_PIN_SECRET = 'kronos-test-pin-secret-with-more-than-32-chars';

const mockGetUser = vi.fn<() => Promise<{ data: { user: { id: string; email: string } | null }; error: null }>>();
const mockProfileMaybeSingle = vi.fn<() => Promise<{ data: MockProfileRow | null; error: null }>>();
const mockCookieGet = vi.fn<(name: string) => { name: string; value: string } | undefined>();

vi.mock('next/headers', () => ({
  cookies: vi.fn(async () => ({
    get: mockCookieGet,
    getAll: () => [],
  })),
}));

vi.mock('@/lib/supabase/serverClient', () => ({
  createServerSupabaseClient: vi.fn(async () => ({
    auth: {
      getUser: mockGetUser,
    },
  })),
}));

vi.mock('@/lib/supabase/adminClient', () => ({
  createAdminSupabaseClient: vi.fn(() => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: mockProfileMaybeSingle,
        }),
      }),
    }),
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
  vi.stubEnv('CRON_SECRET', undefined);
  vi.stubEnv('OPENROUTER_API_KEY', undefined);
  vi.stubEnv('OPENROUTER_JEV_MODEL', undefined);
  vi.stubEnv('OPENROUTER_CHAT_FAST_MODEL', undefined);
  vi.stubEnv('OPENROUTER_CHAT_PRO_MODEL', undefined);
  vi.stubEnv('OPENROUTER_VISION_OCR_MODEL', undefined);
  vi.stubEnv('OPENROUTER_EMBEDDING_MODEL', undefined);
  vi.stubEnv('OPENROUTER_IMAGE_FAST_MODEL', undefined);
  vi.stubEnv('OPENROUTER_IMAGE_PRO_MODEL', undefined);
  vi.stubEnv('OPENROUTER_STT_MODEL', undefined);
  vi.stubEnv('OPENROUTER_TTS_MODEL', undefined);
};

describe('authBoundary: requireAuthAndPin() & SessionStatus leak guard', () => {
  beforeEach(() => {
    stubTestEnv();
    mockCookieGet.mockReturnValue(undefined);
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });
    mockProfileMaybeSingle.mockResolvedValue({ data: null, error: null });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  it('throws AuthGuardError(401, UNAUTHORIZED) when user is unauthenticated', async () => {
    await expect(requireAuthAndPin()).rejects.toMatchObject({
      name: 'AuthGuardError',
      status: 401,
      code: 'UNAUTHORIZED',
    });

    try {
      await requireAuthAndPin();
    } catch (error) {
      expect(error).toBeInstanceOf(AuthGuardError);
    }
  });

  it('throws AuthGuardError(401, UNAUTHORIZED) fail-closed when auth user lacks a profile row', async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: TEST_USER_ID, email: 'user@kronos.test' } },
      error: null,
    });
    mockProfileMaybeSingle.mockResolvedValue({ data: null, error: null });

    await expect(requireAuthAndPin()).rejects.toMatchObject({
      status: 401,
      code: 'UNAUTHORIZED',
    });
  });

  it('throws AuthGuardError(403, PIN_REQUIRED) when authenticated without a verified PIN session', async () => {
    const storedHash = await hashPin('1234');
    mockGetUser.mockResolvedValue({
      data: { user: { id: TEST_USER_ID, email: 'user@kronos.test' } },
      error: null,
    });
    mockProfileMaybeSingle.mockResolvedValue({
      data: {
        id: TEST_USER_ID,
        email: 'user@kronos.test',
        display_name: 'Admin',
        role: 'admin',
        preferred_locale: 'bg',
        pin_hash: storedHash,
        pin_failed_attempts: 0,
        pin_locked_until: null,
      },
      error: null,
    });

    await expect(requireAuthAndPin()).rejects.toMatchObject({
      status: 403,
      code: 'PIN_REQUIRED',
    });
  });

  it('returns user without exposing pin_hash in SessionStatus or AuthUserSummary when PIN is verified', async () => {
    const storedHash = await hashPin('4321');
    const pinToken = signPinSessionToken(TEST_USER_ID, TEST_PIN_SECRET);

    mockGetUser.mockResolvedValue({
      data: { user: { id: TEST_USER_ID, email: 'user@kronos.test' } },
      error: null,
    });
    mockProfileMaybeSingle.mockResolvedValue({
      data: {
        id: TEST_USER_ID,
        email: 'user@kronos.test',
        display_name: 'Admin',
        role: 'admin',
        preferred_locale: 'bg',
        pin_hash: storedHash,
        pin_failed_attempts: 0,
        pin_locked_until: null,
      },
      error: null,
    });
    mockCookieGet.mockImplementation((name) =>
      name === PIN_COOKIE_NAME ? { name: PIN_COOKIE_NAME, value: pinToken } : undefined
    );

    const session = await getSessionState();
    const serialized = JSON.stringify(session);

    expect(session.authenticated).toBe(true);
    expect(session.pinVerified).toBe(true);
    expect(session.pinSetupRequired).toBe(false);
    expect('pin_hash' in session).toBe(false);
    expect(session.user).not.toBeNull();
    expect('pin_hash' in (session.user ?? {})).toBe(false);
    expect(serialized).not.toContain('pin_hash');
    expect(serialized).not.toContain(storedHash);

    const authResult = await requireAuthAndPin();
    expect(authResult.user.id).toBe(TEST_USER_ID);
    expect('pin_hash' in authResult.user).toBe(false);
  });
});

describe('SQL migration security invariants (20261204220000_kronos_v2_foundation.sql)', () => {
  const migrationPath = path.resolve(
    process.cwd(),
    'supabase/migrations/20261204220000_kronos_v2_foundation.sql'
  );
  const sql = fs.readFileSync(migrationPath, 'utf8');

  it('enforces REVOKE ALL and column-level SELECT/UPDATE grants on public.profiles', () => {
    expect(sql).toMatch(/REVOKE\s+ALL\s+ON\s+public\.profiles\s+FROM\s+PUBLIC,\s*anon,\s*authenticated\s*;/i);

    const selectGrantMatch = sql.match(
      /GRANT\s+SELECT\s*\(([^)]+)\)\s+ON\s+public\.profiles\s+TO\s+authenticated\s*;/i
    );
    expect(selectGrantMatch).not.toBeNull();
    const selectCols = (selectGrantMatch?.[1] ?? '')
      .split(',')
      .map((col) => col.trim().toLowerCase());
    expect(selectCols).not.toContain('pin_hash');
    expect(selectCols).toContain('id');
    expect(selectCols).toContain('role');

    const updateGrantMatch = sql.match(
      /GRANT\s+UPDATE\s*\(([^)]+)\)\s+ON\s+public\.profiles\s+TO\s+authenticated\s*;/i
    );
    expect(updateGrantMatch).not.toBeNull();
    const updateCols = (updateGrantMatch?.[1] ?? '')
      .split(',')
      .map((col) => col.trim().toLowerCase());
    expect(updateCols).toEqual(['display_name', 'preferred_locale']);
    expect(updateCols).not.toContain('role');
    expect(updateCols).not.toContain('pin_hash');
    expect(updateCols).not.toContain('pin_failed_attempts');
    expect(updateCols).not.toContain('pin_locked_until');
  });

  it('defines public.vault_items with AES-256-GCM columns only (no value_plain, no embedding)', () => {
    const vaultMatch = sql.match(/CREATE\s+TABLE\s+public\.vault_items\s*\(([\s\S]*?)\n\);/i);
    expect(vaultMatch).not.toBeNull();
    const vaultBody = vaultMatch?.[1] ?? '';

    expect(vaultBody).toMatch(/\bciphertext\b/i);
    expect(vaultBody).toMatch(/\biv\b/i);
    expect(vaultBody).toMatch(/\bauth_tag\b/i);
    expect(vaultBody).not.toMatch(/\bvalue_plain\b/i);
    expect(vaultBody).not.toMatch(/\bembedding\b/i);
  });

  it('enables RLS and revokes PUBLIC, anon, authenticated privileges on all langgraph tables', () => {
    const langgraphTables = [
      'langgraph.checkpoint_migrations',
      'langgraph.checkpoints',
      'langgraph.checkpoint_blobs',
      'langgraph.checkpoint_writes',
    ];

    for (const tableName of langgraphTables) {
      const escaped = tableName.replace('.', '\\.');
      expect(sql).toMatch(new RegExp(`ALTER\\s+TABLE\\s+${escaped}\\s+ENABLE\\s+ROW\\s+LEVEL\\s+SECURITY\\s*;`, 'i'));
      expect(sql).toMatch(
        new RegExp(`REVOKE\\s+ALL\\s+ON\\s+${escaped}\\s+FROM\\s+PUBLIC,\\s*anon,\\s*authenticated\\s*;`, 'i')
      );
    }
  });
});
