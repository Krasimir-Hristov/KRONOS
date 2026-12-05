import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LOCALE,
  LOCALE_COOKIE_MAX_AGE_SECONDS,
  LOCALE_COOKIE_NAME,
  LOCALE_META,
  SUPPORTED_LOCALES,
  appLocaleSchema,
  isAppLocale,
  resolveAppLocale,
} from '@/i18n/localesConfig';

describe('localesConfig', () => {
  it('defines exact supported locales and Bulgarian default', () => {
    expect(SUPPORTED_LOCALES).toEqual(['bg', 'en', 'el', 'de']);
    expect(DEFAULT_LOCALE).toBe('bg');
    expect(LOCALE_COOKIE_NAME).toBe('kronos_locale');
    expect(LOCALE_COOKIE_MAX_AGE_SECONDS).toBe(31_536_000);
  });

  it('provides native metadata for every supported locale', () => {
    for (const locale of SUPPORTED_LOCALES) {
      expect(LOCALE_META[locale].nativeLabel.length).toBeGreaterThan(0);
      expect(LOCALE_META[locale].shortCode).toBe(locale.toUpperCase());
    }
  });

  it('validates supported locales with isAppLocale and appLocaleSchema', () => {
    for (const locale of SUPPORTED_LOCALES) {
      expect(isAppLocale(locale)).toBe(true);
      expect(appLocaleSchema.safeParse(locale).success).toBe(true);
    }

    expect(isAppLocale('fr')).toBe(false);
    expect(isAppLocale('BG')).toBe(false);
    expect(isAppLocale('')).toBe(false);
    expect(isAppLocale(null)).toBe(false);
    expect(isAppLocale(undefined)).toBe(false);
    expect(isAppLocale(42)).toBe(false);
  });

  it('resolves valid locales and falls back to bg for unknown values', () => {
    expect(resolveAppLocale('bg')).toBe('bg');
    expect(resolveAppLocale('en')).toBe('en');
    expect(resolveAppLocale('el')).toBe('el');
    expect(resolveAppLocale('de')).toBe('de');

    expect(resolveAppLocale('es')).toBe('bg');
    expect(resolveAppLocale('EN')).toBe('bg');
    expect(resolveAppLocale('')).toBe('bg');
    expect(resolveAppLocale(null)).toBe('bg');
    expect(resolveAppLocale(undefined)).toBe('bg');
    expect(resolveAppLocale({ locale: 'en' })).toBe('bg');
  });
});
