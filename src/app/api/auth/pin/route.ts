import { NextResponse } from 'next/server';
import { getServerEnv } from '@/config/envSchema';
import {
  PIN_COOKIE_NAME,
  pinVerifyRequestSchema,
  type ApiErrorResponse,
  type PinSuccessResponse,
} from '@/features/auth';
import { verifyOrSetupPin } from '@/features/auth/server';
import {
  createAuthJsonResponse,
  getLocalizedErrorText,
  getLocalizedPinText,
  getRequestLocale,
} from '@/lib/security/authApiResponses';
import { buildPinCookieOptions } from '@/lib/security/pinCrypto';
import { createServerSupabaseClient } from '@/lib/supabase/serverClient';

export const POST = async (request: Request): Promise<NextResponse> => {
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

    const parsed = pinVerifyRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      const hasMismatch = parsed.error.issues.some((issue) => issue.message === 'PIN_MISMATCH');
      return createAuthJsonResponse<ApiErrorResponse>(
        {
          ok: false,
          code: hasMismatch ? 'PIN_MISMATCH' : 'VALIDATION_ERROR',
          message: getLocalizedPinText(
            requestLocale,
            hasMismatch ? 'errorMismatch' : 'errorInvalidPin'
          ),
        },
        400
      );
    }

    const result = await verifyOrSetupPin(user.id, parsed.data.pin, parsed.data.confirmPin);

    if (!result.ok) {
      switch (result.code) {
        case 'UNAUTHORIZED':
          return createAuthJsonResponse<ApiErrorResponse>(
            {
              ok: false,
              code: 'UNAUTHORIZED',
              message: getLocalizedErrorText(requestLocale, 'unauthorized'),
            },
            401
          );
        case 'PIN_CONFIRM_REQUIRED':
          return createAuthJsonResponse<ApiErrorResponse>(
            {
              ok: false,
              code: 'PIN_CONFIRM_REQUIRED',
              message: getLocalizedPinText(requestLocale, 'errorConfirmRequired'),
            },
            400
          );
        case 'PIN_MISMATCH':
          return createAuthJsonResponse<ApiErrorResponse>(
            {
              ok: false,
              code: 'PIN_MISMATCH',
              message: getLocalizedPinText(requestLocale, 'errorMismatch'),
            },
            400
          );
        case 'PIN_ALREADY_SET':
          return createAuthJsonResponse<ApiErrorResponse>(
            {
              ok: false,
              code: 'PIN_ALREADY_SET',
              message: getLocalizedPinText(requestLocale, 'errorGeneric'),
            },
            403
          );
        case 'PIN_LOCKED':
          return createAuthJsonResponse<ApiErrorResponse>(
            {
              ok: false,
              code: 'PIN_LOCKED',
              message: getLocalizedPinText(requestLocale, 'lockedGeneric'),
              lockedUntil: result.lockedUntil,
              remainingAttempts: 0,
            },
            423
          );
        case 'PIN_INVALID':
          return createAuthJsonResponse<ApiErrorResponse>(
            {
              ok: false,
              code: 'PIN_INVALID',
              message: getLocalizedPinText(requestLocale, 'errorInvalidPin'),
              remainingAttempts: result.remainingAttempts,
            },
            401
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

    const response = createAuthJsonResponse(payload, 200);
    response.cookies.set(PIN_COOKIE_NAME, result.token, buildPinCookieOptions(isProduction));

    return response;
  } catch {
    return createAuthJsonResponse<ApiErrorResponse>(
      {
        ok: false,
        code: 'INTERNAL_ERROR',
        message: getLocalizedErrorText(requestLocale, 'pinFailed'),
      },
      500
    );
  }
};
