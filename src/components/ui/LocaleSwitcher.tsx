'use client';

import type React from 'react';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Globe } from 'lucide-react';
import { useAppLocaleSwitch } from '@/components/providers/ClientIntlProvider';
import { LOCALE_META, SUPPORTED_LOCALES, type AppLocale } from '@/i18n/localesConfig';
import { localeSuccessResponseSchema } from '@/features/auth';

export interface LocaleSwitcherProps {
  readonly onLocaleChanged?: (locale: AppLocale) => void;
  readonly className?: string;
}

export const LocaleSwitcher: React.FC<LocaleSwitcherProps> = ({
  onLocaleChanged,
  className = '',
}) => {
  const { locale: currentLocale, setLocale } = useAppLocaleSwitch();
  const tCommon = useTranslations('common');
  const tErrors = useTranslations('errors');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSelect = async (nextLocale: AppLocale) => {
    if (nextLocale === currentLocale || isSubmitting) {
      return;
    }

    const previousLocale = currentLocale;
    setErrorMessage(null);
    setLocale(nextLocale);
    setIsSubmitting(true);

    try {
      const response = await fetch('/api/auth/locale', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ locale: nextLocale }),
      });

      if (!response.ok) {
        setLocale(previousLocale);
        setErrorMessage(tErrors('localeUpdateFailed'));
        return;
      }

      const payload: unknown = await response.json();
      const parsed = localeSuccessResponseSchema.safeParse(payload);
      if (!parsed.success) {
        setLocale(previousLocale);
        setErrorMessage(tErrors('localeUpdateFailed'));
        return;
      }

      setLocale(parsed.data.locale);
      onLocaleChanged?.(parsed.data.locale);
    } catch {
      setLocale(previousLocale);
      setErrorMessage(tErrors('localeUpdateFailed'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className={`inline-flex flex-col items-end gap-1 ${className}`.trim()}>
      <div
        role="group"
        aria-label={tCommon('localeLabel')}
        className="inline-flex items-center gap-1 rounded-xl border border-slate-800/90 bg-slate-950/80 p-1 backdrop-blur-md"
      >
        <Globe className="ml-1.5 mr-0.5 h-3.5 w-3.5 text-teal-400" aria-hidden="true" />
        {SUPPORTED_LOCALES.map((locale) => {
          const isActive = locale === currentLocale;
          const meta = LOCALE_META[locale];
          return (
            <button
              key={locale}
              type="button"
              disabled={isSubmitting}
              onClick={() => {
                void handleSelect(locale);
              }}
              aria-label={`${tCommon('localeLabel')}: ${meta.nativeLabel}`}
              aria-pressed={isActive}
              className={`rounded-lg px-2 py-1 text-xs font-mono font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 disabled:opacity-60 cursor-pointer ${
                isActive
                  ? 'bg-linear-to-r from-teal-500/25 to-cyan-500/20 text-teal-300 border border-teal-500/40'
                  : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-100 border border-transparent'
              }`}
            >
              {meta.shortCode}
            </button>
          );
        })}
      </div>

      {errorMessage ? (
        <p role="alert" aria-live="assertive" className="text-xs text-rose-300">
          {errorMessage}
        </p>
      ) : null}
    </div>
  );
};
