import { NextResponse } from 'next/server';
import { getServerEnv } from '@/config/envSchema';
import {
  localeUpdateRequestSchema,
  type ApiErrorResponse,
  type LocaleSuccessResponse,
} from '@/features/auth';
import { updateUserLocale } from '@/features/auth/server';
import { LOCALE_COOKIE_MAX_AGE_SECONDS, LOCALE_COOKIE_NAME } from '@/i18n/localesConfig';
import {
  createAuthJsonResponse,
  getLocalizedErrorText,
  getRequestLocale,
} from '@/lib/security/authApiResponses';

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

    const parsed = localeUpdateRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return createAuthJsonResponse<ApiErrorResponse>(
        {
          ok: false,
          code: 'VALIDATION_ERROR',
          message: getLocalizedErrorText(requestLocale, 'validationError'),
        },
        400
      );
    }

    const locale = await updateUserLocale(parsed.data.locale);
    const isProduction = getServerEnv().NODE_ENV === 'production';

    const response = createAuthJsonResponse<LocaleSuccessResponse>({ ok: true, locale }, 200);
    response.cookies.set(LOCALE_COOKIE_NAME, locale, {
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
        message: getLocalizedErrorText(requestLocale, 'localeUpdateFailed'),
      },
      500
    );
  }
};
