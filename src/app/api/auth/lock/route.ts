import { NextResponse } from 'next/server';
import { getServerEnv } from '@/config/envSchema';
import {
  PIN_COOKIE_NAME,
  type ApiErrorResponse,
  type SimpleOkResponse,
} from '@/features/auth';
import { lockPinSession } from '@/features/auth/server';
import {
  createAuthJsonResponse,
  getLocalizedErrorText,
  getRequestLocale,
} from '@/lib/security/authApiResponses';
import { buildPinCookieOptions } from '@/lib/security/pinCrypto';
import { createServerSupabaseClient } from '@/lib/supabase/serverClient';

export const POST = async (): Promise<NextResponse> => {
  const requestLocale = await getRequestLocale();

  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return createAuthJsonResponse<ApiErrorResponse>(
        {
          ok: false,
          code: 'UNAUTHORIZED',
          message: getLocalizedErrorText(requestLocale, 'unauthorized'),
        },
        401
      );
    }

    await lockPinSession();

    const isProduction = getServerEnv().NODE_ENV === 'production';
    const response = createAuthJsonResponse<SimpleOkResponse>({ ok: true }, 200);
    response.cookies.set(PIN_COOKIE_NAME, '', {
      ...buildPinCookieOptions(isProduction),
      maxAge: 0,
    });

    return response;
  } catch {
    return createAuthJsonResponse<ApiErrorResponse>(
      {
        ok: false,
        code: 'INTERNAL_ERROR',
        message: getLocalizedErrorText(requestLocale, 'lockFailed'),
      },
      500
    );
  }
};
