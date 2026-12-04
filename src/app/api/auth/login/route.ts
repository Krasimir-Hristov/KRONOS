import { NextResponse } from 'next/server';
import { getServerEnv } from '@/config/envSchema';
import {
  PIN_COOKIE_NAME,
  loginRequestSchema,
  type ApiErrorResponse,
  type LoginSuccessResponse,
} from '@/features/auth';
import {
  LOCALE_COOKIE_MAX_AGE_SECONDS,
  LOCALE_COOKIE_NAME,
  resolveAppLocale,
} from '@/i18n/localesConfig';
import {
  createAuthJsonResponse,
  getLocalizedErrorText,
  getLocalizedLoginText,
  getRequestLocale,
} from '@/lib/security/authApiResponses';
import { buildPinCookieOptions } from '@/lib/security/pinCrypto';
import { createAdminSupabaseClient } from '@/lib/supabase/adminClient';
import { createServerSupabaseClient } from '@/lib/supabase/serverClient';

export const POST = async (request: Request): Promise<NextResponse> => {
  const requestLocale = await getRequestLocale();

  try {
    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return createAuthJsonResponse<ApiErrorResponse>(
        {
          ok: false,
          code: 'VALIDATION_ERROR',
          message: getLocalizedErrorText(requestLocale, 'validationError'),
        },
        400
      );
    }

    const parsed = loginRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return createAuthJsonResponse<ApiErrorResponse>(
        {
          ok: false,
          code: 'VALIDATION_ERROR',
          message: getLocalizedLoginText(requestLocale, 'errorValidation'),
        },
        400
      );
    }

    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: parsed.data.email,
      password: parsed.data.password,
    });

    if (error || !data.user) {
      return createAuthJsonResponse<ApiErrorResponse>(
        {
          ok: false,
          code: 'INVALID_CREDENTIALS',
          message: getLocalizedLoginText(requestLocale, 'errorInvalidCredentials'),
        },
        401
      );
    }

    const adminClient = createAdminSupabaseClient();
    const { data: profile, error: profileError } = await adminClient
      .from('profiles')
      .select('id, preferred_locale, pin_hash')
      .eq('id', data.user.id)
      .maybeSingle();

    if (profileError) {
      await supabase.auth.signOut().catch(() => undefined);
      return createAuthJsonResponse<ApiErrorResponse>(
        {
          ok: false,
          code: 'INTERNAL_ERROR',
          message: getLocalizedErrorText(requestLocale, 'loginFailed'),
        },
        500
      );
    }

    if (!profile) {
      await supabase.auth.signOut().catch(() => undefined);
      return createAuthJsonResponse<ApiErrorResponse>(
        {
          ok: false,
          code: 'INVALID_CREDENTIALS',
          message: getLocalizedLoginText(requestLocale, 'errorInvalidCredentials'),
        },
        401
      );
    }

    const preferredLocale = resolveAppLocale(profile.preferred_locale);
    const pinSetupRequired = profile.pin_hash === null;
    const isProduction = getServerEnv().NODE_ENV === 'production';

    const payload: LoginSuccessResponse = {
      ok: true,
      nextRoute: '/pin',
      pinSetupRequired,
      preferredLocale,
    };

    const response = createAuthJsonResponse(payload, 200);
    response.cookies.set(PIN_COOKIE_NAME, '', {
      ...buildPinCookieOptions(isProduction),
      maxAge: 0,
    });
    response.cookies.set(LOCALE_COOKIE_NAME, preferredLocale, {
      httpOnly: false,
      sameSite: 'lax',
      secure: isProduction,
      path: '/',
      maxAge: LOCALE_COOKIE_MAX_AGE_SECONDS,
    });

    return response;
  } catch {
    return createAuthJsonResponse<ApiErrorResponse>(
      {
        ok: false,
        code: 'INTERNAL_ERROR',
        message: getLocalizedErrorText(requestLocale, 'loginFailed'),
      },
      500
    );
  }
};
