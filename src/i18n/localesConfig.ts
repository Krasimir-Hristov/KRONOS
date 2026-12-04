import { z } from 'zod';

export const SUPPORTED_LOCALES = ['bg', 'en', 'el', 'de'] as const;

export type AppLocale = (typeof SUPPORTED_LOCALES)[number];

export const DEFAULT_LOCALE: AppLocale = 'bg';

export const LOCALE_COOKIE_NAME = 'kronos_locale';

export const LOCALE_COOKIE_MAX_AGE_SECONDS = 31_536_000;

export const LOCALE_META: Record<AppLocale, { nativeLabel: string; shortCode: string }> = {
  bg: { nativeLabel: 'Български', shortCode: 'BG' },
  en: { nativeLabel: 'English', shortCode: 'EN' },
  el: { nativeLabel: 'Ελληνικά', shortCode: 'EL' },
  de: { nativeLabel: 'Deutsch', shortCode: 'DE' },
};

export const appLocaleSchema = z.enum(SUPPORTED_LOCALES);

export const isAppLocale = (value: unknown): value is AppLocale => {
  return appLocaleSchema.safeParse(value).success;
};

export const resolveAppLocale = (value: unknown): AppLocale => {
  const parsed = appLocaleSchema.safeParse(value);
  return parsed.success ? parsed.data : DEFAULT_LOCALE;
};
