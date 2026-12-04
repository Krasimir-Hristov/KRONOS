import { NextResponse } from 'next/server';
import { getServerEnv } from '@/config/envSchema';
import {
  PIN_COOKIE_NAME,
  type ApiErrorResponse,
  type SimpleOkResponse,
} from '@/features/auth';
import { logoutSession } from '@/features/auth/server';
import { buildPinCookieOptions } from '@/lib/security/pinCrypto';

export const POST = async (): Promise<NextResponse> => {
  try {
    await logoutSession();

    const isProduction = getServerEnv().NODE_ENV === 'production';
    const response = NextResponse.json<SimpleOkResponse>({ ok: true }, { status: 200 });
    response.cookies.set(PIN_COOKIE_NAME, '', {
      ...buildPinCookieOptions(isProduction),
      maxAge: 0,
    });

    return response;
  } catch {
    return NextResponse.json<ApiErrorResponse>(
      { ok: false, code: 'INTERNAL_ERROR', message: 'Logout failed.' },
      { status: 500 }
    );
  }
};
