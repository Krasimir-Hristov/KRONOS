import { NextResponse } from 'next/server';
import { getServerEnv } from '@/config/envSchema';
import {
  PIN_COOKIE_NAME,
  type ApiErrorResponse,
  type SimpleOkResponse,
} from '@/features/auth';
import { lockPinSession } from '@/features/auth/server';
import { buildPinCookieOptions } from '@/lib/security/pinCrypto';
import { createServerSupabaseClient } from '@/lib/supabase/serverClient';

export const POST = async (): Promise<NextResponse> => {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return NextResponse.json<ApiErrorResponse>(
        { ok: false, code: 'UNAUTHORIZED', message: 'Authentication required.' },
        { status: 401 }
      );
    }

    await lockPinSession();

    const isProduction = getServerEnv().NODE_ENV === 'production';
    const response = NextResponse.json<SimpleOkResponse>({ ok: true }, { status: 200 });
    response.cookies.set(PIN_COOKIE_NAME, '', {
      ...buildPinCookieOptions(isProduction),
      maxAge: 0,
    });

    return response;
  } catch {
    return NextResponse.json<ApiErrorResponse>(
      { ok: false, code: 'INTERNAL_ERROR', message: 'Failed to lock session.' },
      { status: 500 }
    );
  }
};
