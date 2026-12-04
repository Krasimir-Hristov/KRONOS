import { vi, type Mock } from 'vitest';
import type { Database } from '@/types/databaseTypes';

export type ProfileRow = Database['public']['Tables']['profiles']['Row'];
export type ProfileUpdate = Database['public']['Tables']['profiles']['Update'];

export interface MockAuthUser {
  id: string;
  email?: string;
}

export interface MockSupabaseError {
  message: string;
}

export interface AuthGetUserResult {
  data: { user: MockAuthUser | null };
  error: MockSupabaseError | null;
}

export interface AuthSignInResult {
  data: {
    user: MockAuthUser | null;
    session: { access_token: string } | null;
  };
  error: MockSupabaseError | null;
}

export interface AuthSignOutResult {
  error: MockSupabaseError | null;
}

export interface ProfilesQueryResult {
  data: ProfileRow | null;
  error: MockSupabaseError | null;
}

export interface ProfilesUpdateResult {
  error: MockSupabaseError | null;
}

export interface RpcResponse<TData> {
  data: TData | null;
  error: MockSupabaseError | null;
}

export interface PinFailureRow {
  failed_attempts: number;
  locked_until: string | null;
}

export interface RpcPromise<TData, TSingle = TData> extends Promise<RpcResponse<TData>> {
  single: Mock<() => Promise<RpcResponse<TSingle>>>;
}

export type KronosRpcName =
  | 'set_initial_pin_hash'
  | 'record_pin_failure'
  | 'reset_pin_failures';

export type KronosRpcArgs =
  | { p_user_id: string; p_pin_hash: string }
  | { p_user_id: string; p_max_attempts?: number; p_lock_minutes?: number }
  | { p_user_id: string };

export interface ProfilesSelectTerminal {
  maybeSingle: Mock<() => Promise<ProfilesQueryResult>>;
  single: Mock<() => Promise<ProfilesQueryResult>>;
}

export interface ProfilesSelectFilter {
  eq: Mock<(column: string, value: string) => ProfilesSelectTerminal>;
}

export interface ProfilesUpdateFilter {
  eq: Mock<(column: string, value: string) => Promise<ProfilesUpdateResult>>;
}

export interface ProfilesTableBuilder {
  select: Mock<(columns: string) => ProfilesSelectFilter>;
  update: Mock<(values: ProfileUpdate) => ProfilesUpdateFilter>;
}

export interface SupabaseMockConfig {
  user?: MockAuthUser | null;
  authError?: MockSupabaseError | null;
  profile?: ProfileRow | null;
  profileError?: MockSupabaseError | null;
  setInitialPinHashResult?: RpcResponse<boolean>;
  recordPinFailureResult?: RpcResponse<PinFailureRow>;
  resetPinFailuresResult?: RpcResponse<null>;
}

export interface SupabaseClientMock {
  auth: {
    getUser: Mock<() => Promise<AuthGetUserResult>>;
    signInWithPassword: Mock<
      (credentials: { email: string; password: string }) => Promise<AuthSignInResult>
    >;
    signOut: Mock<() => Promise<AuthSignOutResult>>;
  };
  from: Mock<(table: 'profiles') => ProfilesTableBuilder>;
  rpc: Mock<
    (
      fnName: KronosRpcName,
      args: KronosRpcArgs
    ) => RpcPromise<boolean | PinFailureRow[] | null, boolean | PinFailureRow | null>
  >;
}

export interface SupabaseMockHandle {
  client: SupabaseClientMock;
  spies: {
    maybeSingle: Mock<() => Promise<ProfilesQueryResult>>;
    single: Mock<() => Promise<ProfilesQueryResult>>;
    selectEq: Mock<(column: string, value: string) => ProfilesSelectTerminal>;
    select: Mock<(columns: string) => ProfilesSelectFilter>;
    updateEq: Mock<(column: string, value: string) => Promise<ProfilesUpdateResult>>;
    update: Mock<(values: ProfileUpdate) => ProfilesUpdateFilter>;
    recordPinFailureSingle: Mock<() => Promise<RpcResponse<PinFailureRow>>>;
  };
}

export const createMockProfile = (overrides: Partial<ProfileRow> = {}): ProfileRow => ({
  id: '62fa2e93-fcdc-44a8-aeb4-72c9bd5af555',
  email: 'krasimir.xristov@gmail.com',
  display_name: 'Krasimir',
  role: 'admin',
  preferred_locale: 'bg',
  pin_hash: null,
  pin_failed_attempts: 0,
  pin_locked_until: null,
  created_at: '2026-12-04T20:00:00+00:00',
  updated_at: '2026-12-04T20:00:00+00:00',
  ...overrides,
});

const attachSingle = <TData, TSingle>(
  promise: Promise<RpcResponse<TData>>,
  singleSpy: Mock<() => Promise<RpcResponse<TSingle>>>
): RpcPromise<TData, TSingle> => Object.assign(promise, { single: singleSpy });

export const createSupabaseMock = (config: SupabaseMockConfig = {}): SupabaseMockHandle => {
  const user = config.user === undefined ? null : config.user;
  const authError = config.authError ?? null;
  const profile = config.profile === undefined ? null : config.profile;
  const profileError = config.profileError ?? null;

  const setInitialPinHashResult: RpcResponse<boolean> = config.setInitialPinHashResult ?? {
    data: true,
    error: null,
  };
  const recordPinFailureResult: RpcResponse<PinFailureRow> = config.recordPinFailureResult ?? {
    data: { failed_attempts: 1, locked_until: null },
    error: null,
  };
  const resetPinFailuresResult: RpcResponse<null> = config.resetPinFailuresResult ?? {
    data: null,
    error: null,
  };

  const maybeSingle = vi.fn<() => Promise<ProfilesQueryResult>>(async () => ({
    data: profile,
    error: profileError,
  }));

  const single = vi.fn<() => Promise<ProfilesQueryResult>>(async () => ({
    data: profile,
    error: profileError,
  }));

  const selectEq = vi.fn<(column: string, value: string) => ProfilesSelectTerminal>(() => ({
    maybeSingle,
    single,
  }));

  const select = vi.fn<(columns: string) => ProfilesSelectFilter>(() => ({
    eq: selectEq,
  }));

  const updateEq = vi.fn<(column: string, value: string) => Promise<ProfilesUpdateResult>>(
    async () => ({ error: null })
  );

  const update = vi.fn<(values: ProfileUpdate) => ProfilesUpdateFilter>(() => ({
    eq: updateEq,
  }));

  const from = vi.fn<(table: 'profiles') => ProfilesTableBuilder>(() => ({
    select,
    update,
  }));

  const recordPinFailureSingle = vi.fn<() => Promise<RpcResponse<PinFailureRow>>>(
    async () => recordPinFailureResult
  );

  const rpc = vi.fn<
    (
      fnName: KronosRpcName,
      args: KronosRpcArgs
    ) => RpcPromise<boolean | PinFailureRow[] | null, boolean | PinFailureRow | null>
  >((fnName) => {
    if (fnName === 'set_initial_pin_hash') {
      const singleSpy = vi.fn<() => Promise<RpcResponse<boolean>>>(
        async () => setInitialPinHashResult
      );
      return attachSingle(Promise.resolve(setInitialPinHashResult), singleSpy);
    }

    if (fnName === 'record_pin_failure') {
      const arrayPayload: RpcResponse<PinFailureRow[]> = {
        data: recordPinFailureResult.data ? [recordPinFailureResult.data] : null,
        error: recordPinFailureResult.error,
      };
      return attachSingle(Promise.resolve(arrayPayload), recordPinFailureSingle);
    }

    const resetSingleSpy = vi.fn<() => Promise<RpcResponse<null>>>(
      async () => resetPinFailuresResult
    );
    return attachSingle(Promise.resolve(resetPinFailuresResult), resetSingleSpy);
  });

  const client: SupabaseClientMock = {
    auth: {
      getUser: vi.fn<() => Promise<AuthGetUserResult>>(async () => ({
        data: { user },
        error: authError,
      })),
      signInWithPassword: vi.fn<
        (credentials: { email: string; password: string }) => Promise<AuthSignInResult>
      >(async () => ({
        data: {
          user,
          session: user ? { access_token: 'mock-access-token' } : null,
        },
        error: authError,
      })),
      signOut: vi.fn<() => Promise<AuthSignOutResult>>(async () => ({
        error: null,
      })),
    },
    from,
    rpc,
  };

  return {
    client,
    spies: {
      maybeSingle,
      single,
      selectEq,
      select,
      updateEq,
      update,
      recordPinFailureSingle,
    },
  };
};
