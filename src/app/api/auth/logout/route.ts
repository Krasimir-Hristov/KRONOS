import { NextResponse } from 'next/server';
import { getServerEnv } from '@/config/envSchema';
import {
  PIN_COOKIE_NAME,
  type ApiErrorResponse,
  type SimpleOkResponse,
} from '@/features/auth';
import { logoutSession } from '@/features/auth/server';
import {
  createAuthJsonResponse,
  getLocalizedErrorText,
  getRequestLocale,
} from '@/lib/security/authApiResponses';
import { buildPinCookieOptions } from '@/lib/security/pinCrypto';

export const POST = async (): Promise<NextResponse> => {
  const requestLocale = await getRequestLocale();

  try {
    await logoutSession();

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
        message: getLocalizedErrorText(requestLocale, 'logoutFailed'),
      },
      500
    );
  }
};
