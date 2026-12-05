import 'server-only';
import { cookies } from 'next/headers';
import { getServerEnv } from '@/config/envSchema';
import { resolveAppLocale, type AppLocale } from '@/i18n/localesConfig';
import { hashPin, signPinSessionToken, verifyPinHash, verifyPinSessionToken } from '@/lib/security/pinCrypto';
import { createAdminSupabaseClient } from '@/lib/supabase/adminClient';
import { createServerSupabaseClient } from '@/lib/supabase/serverClient';
import {
  PIN_COOKIE_NAME,
  PIN_LOCKOUT_MINUTES,
  PIN_MAX_FAILED_ATTEMPTS,
  userRoleSchema,
  type AuthUserSummary,
  type SessionStatus,
} from '../schemas/authSchema';

const PROFILE_SELECT_COLUMNS =
  'id, email, display_name, role, preferred_locale, pin_hash, pin_failed_attempts, pin_locked_until' as const;

export class AuthGuardError extends Error {
  public readonly status: 401 | 403;
  public readonly code: 'UNAUTHORIZED' | 'PIN_REQUIRED';

  constructor(status: 401 | 403, code: 'UNAUTHORIZED' | 'PIN_REQUIRED', message?: string) {
    super(message ?? code);
    this.name = 'AuthGuardError';
    this.status = status;
    this.code = code;
  }
}

export type VerifyOrSetupPinResult =
  | { ok: true; mode: 'setup' | 'verify'; token: string }
  | { ok: false; status: 401; code: 'UNAUTHORIZED' }
  | { ok: false; status: 400; code: 'PIN_CONFIRM_REQUIRED' | 'PIN_MISMATCH' }
  | { ok: false; status: 403; code: 'PIN_ALREADY_SET' }
  | { ok: false; status: 423; code: 'PIN_LOCKED'; lockedUntil: string | null; remainingAttempts: 0 }
  | { ok: false; status: 401; code: 'PIN_INVALID'; remainingAttempts: number };

const createUnauthenticatedSession = (): SessionStatus => ({
  authenticated: false,
  pinSetupRequired: false,
  pinVerified: false,
  pinLockedUntil: null,
  remainingAttempts: PIN_MAX_FAILED_ATTEMPTS,
  user: null,
});

const isLockActive = (lockedUntil: string | null): boolean => {
  if (!lockedUntil) {
    return false;
  }
  const timestamp = new Date(lockedUntil).getTime();
  return Number.isFinite(timestamp) && timestamp > Date.now();
};

export const getSessionState = async (): Promise<SessionStatus> => {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return createUnauthenticatedSession();
  }

  const adminClient = createAdminSupabaseClient();
  const { data: profile, error: profileError } = await adminClient
    .from('profiles')
    .select(PROFILE_SELECT_COLUMNS)
    .eq('id', user.id)
    .maybeSingle();

  if (profileError || !profile) {
    if (profileError) {
      console.error('[KRONOS authDal] Failed to load profile:', profileError.message);
    }
    return createUnauthenticatedSession();
  }

  const cookieStore = await cookies();
  const pinCookieValue = cookieStore.get(PIN_COOKIE_NAME)?.value;
  const { KRONOS_PIN_SECRET } = getServerEnv();
  const verifiedPayload = verifyPinSessionToken(pinCookieValue, user.id, KRONOS_PIN_SECRET);

  const pinSetupRequired = profile.pin_hash === null;
  const pinVerified = !pinSetupRequired && verifiedPayload !== null;

  const isCurrentlyLocked = isLockActive(profile.pin_locked_until);
  const hasExpiredLockout = profile.pin_locked_until !== null && !isCurrentlyLocked;

  let pinLockedUntil: string | null = null;
  let remainingAttempts = PIN_MAX_FAILED_ATTEMPTS;

  if (isCurrentlyLocked) {
    pinLockedUntil = profile.pin_locked_until;
    remainingAttempts = 0;
  } else if (hasExpiredLockout) {
    pinLockedUntil = null;
    remainingAttempts = PIN_MAX_FAILED_ATTEMPTS;
  } else {
    pinLockedUntil = null;
    remainingAttempts = Math.max(0, PIN_MAX_FAILED_ATTEMPTS - profile.pin_failed_attempts);
  }

  const parsedRole = userRoleSchema.safeParse(profile.role);
  const role = parsedRole.success ? parsedRole.data : 'member';
  const preferredLocale = resolveAppLocale(profile.preferred_locale);

  return {
    authenticated: true,
    pinSetupRequired,
    pinVerified,
    pinLockedUntil,
    remainingAttempts,
    user: {
      id: profile.id,
      email: profile.email || user.email || '',
      displayName: profile.display_name,
      role,
      preferredLocale,
    },
  };
};

export const requireAuthAndPin = async (): Promise<{ user: AuthUserSummary }> => {
  const session = await getSessionState();

  if (!session.authenticated || !session.user) {
    throw new AuthGuardError(401, 'UNAUTHORIZED', 'Authentication required.');
  }

  if (!session.pinVerified) {
    throw new AuthGuardError(403, 'PIN_REQUIRED', 'PIN verification required.');
  }

  return { user: session.user };
};

export const verifyOrSetupPin = async (
  userId: string,
  pin: string,
  confirmPin?: string
): Promise<VerifyOrSetupPinResult> => {
  const adminClient = createAdminSupabaseClient();
  const { data: profile, error: profileError } = await adminClient
    .from('profiles')
    .select(PROFILE_SELECT_COLUMNS)
    .eq('id', userId)
    .maybeSingle();

  if (profileError) {
    throw new Error('Failed to load user profile for PIN operation.');
  }

  if (!profile) {
    return { ok: false, status: 401, code: 'UNAUTHORIZED' };
  }

  const { KRONOS_PIN_SECRET } = getServerEnv();

  if (profile.pin_hash === null) {
    if (!confirmPin) {
      return { ok: false, status: 400, code: 'PIN_CONFIRM_REQUIRED' };
    }
    if (confirmPin !== pin) {
      return { ok: false, status: 400, code: 'PIN_MISMATCH' };
    }

    const hashedPin = await hashPin(pin);
    const { data: wasSet, error: setPinError } = await adminClient.rpc('set_initial_pin_hash', {
      p_user_id: userId,
      p_pin_hash: hashedPin,
    });

    if (setPinError) {
      throw new Error('Failed to initialize user PIN.');
    }

    if (!wasSet) {
      return { ok: false, status: 403, code: 'PIN_ALREADY_SET' };
    }

    const token = signPinSessionToken(userId, KRONOS_PIN_SECRET);
    return { ok: true, mode: 'setup', token };
  }

  if (isLockActive(profile.pin_locked_until)) {
    return {
      ok: false,
      status: 423,
      code: 'PIN_LOCKED',
      lockedUntil: profile.pin_locked_until,
      remainingAttempts: 0,
    };
  }

  const isMatch = await verifyPinHash(pin, profile.pin_hash);
  if (isMatch) {
    const { data: wasReset, error: resetError } = await adminClient.rpc('reset_pin_failures', {
      p_user_id: userId,
    });

    if (resetError) {
      throw new Error('Failed to reset failed PIN attempts.');
    }

    if (!wasReset) {
      const { data: latestProfile, error: latestProfileError } = await adminClient
        .from('profiles')
        .select('pin_locked_until')
        .eq('id', userId)
        .maybeSingle();

      if (latestProfileError) {
        throw new Error('Failed to load latest PIN lock status.');
      }
      return {
        ok: false,
        status: 423,
        code: 'PIN_LOCKED',
        lockedUntil: latestProfile?.pin_locked_until ?? null,
        remainingAttempts: 0,
      };
    }

    const token = signPinSessionToken(userId, KRONOS_PIN_SECRET);
    return { ok: true, mode: 'verify', token };
  }

  const { data: failureData, error: failureError } = await adminClient
    .rpc('record_pin_failure', {
      p_user_id: userId,
      p_max_attempts: PIN_MAX_FAILED_ATTEMPTS,
      p_lock_minutes: PIN_LOCKOUT_MINUTES,
    })
    .single();

  if (failureError || !failureData) {
    throw new Error('Failed to record failed PIN attempt.');
  }

  if (failureData.locked_until || failureData.failed_attempts >= PIN_MAX_FAILED_ATTEMPTS) {
    return {
      ok: false,
      status: 423,
      code: 'PIN_LOCKED',
      lockedUntil: failureData.locked_until ?? null,
      remainingAttempts: 0,
    };
  }

  return {
    ok: false,
    status: 401,
    code: 'PIN_INVALID',
    remainingAttempts: Math.max(0, PIN_MAX_FAILED_ATTEMPTS - failureData.failed_attempts),
  };
};

export const lockPinSession = async (): Promise<void> => {
  try {
    const cookieStore = await cookies();
    cookieStore.delete(PIN_COOKIE_NAME);
  } catch {
    // Route handler also clears PIN cookie directly on NextResponse.
  }
};

export const logoutSession = async (): Promise<void> => {
  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.auth.signOut();
  if (error) {
    throw new Error('Failed to sign out session.');
  }
  await lockPinSession();
};

export const updateUserLocale = async (locale: AppLocale): Promise<AppLocale> => {
  const resolvedLocale = resolveAppLocale(locale);
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    const { error } = await supabase
      .from('profiles')
      .update({ preferred_locale: resolvedLocale })
      .eq('id', user.id);

    if (error) {
      throw new Error('Failed to update user locale preference.');
    }
  }

  return resolvedLocale;
};
