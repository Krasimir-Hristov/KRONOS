import 'server-only';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import {
  DEFAULT_LOCALE,
  LOCALE_COOKIE_NAME,
  resolveAppLocale,
  type AppLocale,
} from '@/i18n/localesConfig';
import bgMessages from '../../../messages/bg.json';
import deMessages from '../../../messages/de.json';
import elMessages from '../../../messages/el.json';
import enMessages from '../../../messages/en.json';

type MessagesBundle = typeof bgMessages;

const MESSAGES_MAP: Record<AppLocale, MessagesBundle> = {
  bg: bgMessages,
  en: enMessages,
  el: elMessages,
  de: deMessages,
};

export type ApiErrorKey = keyof MessagesBundle['errors'];

export const getRequestLocale = async (): Promise<AppLocale> => {
  try {
    const cookieStore = await cookies();
    return resolveAppLocale(cookieStore.get(LOCALE_COOKIE_NAME)?.value);
  } catch {
    return DEFAULT_LOCALE;
  }
};

export const getLocalizedErrorText = (locale: AppLocale, key: ApiErrorKey): string =>
  MESSAGES_MAP[locale].errors[key];

export const getLocalizedLoginText = (
  locale: AppLocale,
  key: keyof MessagesBundle['auth']['login']
): string => MESSAGES_MAP[locale].auth.login[key];

export const getLocalizedPinText = (
  locale: AppLocale,
  key: keyof MessagesBundle['auth']['pin']
): string => MESSAGES_MAP[locale].auth.pin[key];

export const createAuthJsonResponse = <TBody>(body: TBody, status: number): NextResponse<TBody> =>
  NextResponse.json(body, {
    status,
    headers: {
      'Cache-Control': 'private, no-store, max-age=0',
      Pragma: 'no-cache',
      Expires: '0',
    },
  });
