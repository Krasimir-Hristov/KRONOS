import { NextResponse } from 'next/server';
import { getServerEnv } from '@/config/envSchema';
import {
  PIN_COOKIE_NAME,
  pinVerifyRequestSchema,
  type ApiErrorResponse,
  type PinSuccessResponse,
} from '@/features/auth';
import { verifyOrSetupPin } from '@/features/auth/server';
import { buildPinCookieOptions } from '@/lib/security/pinCrypto';
import { createServerSupabaseClient } from '@/lib/supabase/serverClient';

export const POST = async (request: Request): Promise<NextResponse> => {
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

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json<ApiErrorResponse>(
        { ok: false, code: 'VALIDATION_ERROR', message: 'Invalid JSON request body.' },
        { status: 400 }
      );
    }

    const parsed = pinVerifyRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      const hasMismatch = parsed.error.issues.some((issue) => issue.message === 'PIN_MISMATCH');
      return NextResponse.json<ApiErrorResponse>(
        {
          ok: false,
          code: hasMismatch ? 'PIN_MISMATCH' : 'VALIDATION_ERROR',
          message: hasMismatch ? 'PIN codes do not match.' : 'PIN must be exactly 6 numeric digits.',
        },
        { status: 400 }
      );
    }

    const result = await verifyOrSetupPin(user.id, parsed.data.pin, parsed.data.confirmPin);

    if (!result.ok) {
      switch (result.code) {
        case 'UNAUTHORIZED':
          return NextResponse.json<ApiErrorResponse>(
            { ok: false, code: 'UNAUTHORIZED', message: 'Authentication required.' },
            { status: 401 }
          );
        case 'PIN_CONFIRM_REQUIRED':
          return NextResponse.json<ApiErrorResponse>(
            {
              ok: false,
              code: 'PIN_CONFIRM_REQUIRED',
              message: 'Please confirm your new 6-digit PIN.',
            },
            { status: 400 }
          );
        case 'PIN_MISMATCH':
          return NextResponse.json<ApiErrorResponse>(
            { ok: false, code: 'PIN_MISMATCH', message: 'PIN codes do not match.' },
            { status: 400 }
          );
        case 'PIN_ALREADY_SET':
          return NextResponse.json<ApiErrorResponse>(
            { ok: false, code: 'PIN_ALREADY_SET', message: 'PIN has already been configured.' },
            { status: 403 }
          );
        case 'PIN_LOCKED':
          return NextResponse.json<ApiErrorResponse>(
            {
              ok: false,
              code: 'PIN_LOCKED',
              message: 'Too many failed PIN attempts. Please try again later.',
              lockedUntil: result.lockedUntil,
              remainingAttempts: 0,
            },
            { status: 423 }
          );
        case 'PIN_INVALID':
          return NextResponse.json<ApiErrorResponse>(
            {
              ok: false,
              code: 'PIN_INVALID',
              message: 'Invalid PIN code.',
              remainingAttempts: result.remainingAttempts,
            },
            { status: 401 }
          );
      }
    }

    const isProduction = getServerEnv().NODE_ENV === 'production';
    const payload: PinSuccessResponse = {
      ok: true,
      mode: result.mode,
      nextRoute: '/',
      pinVerified: true,
    };

    const response = NextResponse.json(payload, { status: 200 });
    response.cookies.set(PIN_COOKIE_NAME, result.token, buildPinCookieOptions(isProduction));

    return response;
  } catch {
    return NextResponse.json<ApiErrorResponse>(
      { ok: false, code: 'INTERNAL_ERROR', message: 'PIN verification failed.' },
      { status: 500 }
    );
  }
};
