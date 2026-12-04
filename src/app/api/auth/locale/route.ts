import { NextResponse } from 'next/server';
import { getServerEnv } from '@/config/envSchema';
import {
  localeUpdateRequestSchema,
  type ApiErrorResponse,
  type LocaleSuccessResponse,
} from '@/features/auth';
import { updateUserLocale } from '@/features/auth/server';
import { LOCALE_COOKIE_MAX_AGE_SECONDS, LOCALE_COOKIE_NAME } from '@/i18n/localesConfig';

export const POST = async (request: Request): Promise<NextResponse> => {
  try {
    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json<ApiErrorResponse>(
        { ok: false, code: 'VALIDATION_ERROR', message: 'Invalid JSON request body.' },
        { status: 400 }
      );
    }

    const parsed = localeUpdateRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json<ApiErrorResponse>(
        { ok: false, code: 'VALIDATION_ERROR', message: 'Unsupported locale selection.' },
        { status: 400 }
      );
    }

    const locale = await updateUserLocale(parsed.data.locale);
    const isProduction = getServerEnv().NODE_ENV === 'production';

    const response = NextResponse.json<LocaleSuccessResponse>(
      { ok: true, locale },
      { status: 200 }
    );
    response.cookies.set(LOCALE_COOKIE_NAME, locale, {
      httpOnly: false,
      sameSite: 'lax',
      secure: isProduction,
      path: '/',
      maxAge: LOCALE_COOKIE_MAX_AGE_SECONDS,
    });

    return response;
  } catch {
    return NextResponse.json<ApiErrorResponse>(
      { ok: false, code: 'INTERNAL_ERROR', message: 'Failed to update language preference.' },
      { status: 500 }
    );
  }
};
