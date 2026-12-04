'use client';

import type React from 'react';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { Globe } from 'lucide-react';
import {
  LOCALE_META,
  SUPPORTED_LOCALES,
  type AppLocale,
  isAppLocale,
} from '@/i18n/localesConfig';
import { localeSuccessResponseSchema } from '@/features/auth';

export interface LocaleSwitcherProps {
  readonly onLocaleChanged?: (locale: AppLocale) => void;
  readonly className?: string;
}

export const LocaleSwitcher: React.FC<LocaleSwitcherProps> = ({
  onLocaleChanged,
  className = '',
}) => {
  const router = useRouter();
  const rawLocale = useLocale();
  const currentLocale: AppLocale = isAppLocale(rawLocale) ? rawLocale : 'bg';
  const tCommon = useTranslations('common');
  const [isPending, startTransition] = useTransition();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSelect = async (nextLocale: AppLocale) => {
    if (nextLocale === currentLocale || isSubmitting || isPending) {
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch('/api/auth/locale', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ locale: nextLocale }),
      });

      if (!response.ok) {
        return;
      }

      const payload: unknown = await response.json();
      const parsed = localeSuccessResponseSchema.safeParse(payload);
      if (!parsed.success) {
        return;
      }

      onLocaleChanged?.(parsed.data.locale);
      startTransition(() => {
        router.refresh();
      });
    } catch {
      // Fail gracefully without crashing UI
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      role="group"
      aria-label={tCommon('localeLabel')}
      className={`inline-flex items-center gap-1 rounded-xl border border-slate-800/90 bg-slate-950/80 p-1 backdrop-blur-md ${className}`.trim()}
    >
      <Globe className="ml-1.5 mr-0.5 h-3.5 w-3.5 text-teal-400" aria-hidden="true" />
      {SUPPORTED_LOCALES.map((locale) => {
        const isActive = locale === currentLocale;
        const meta = LOCALE_META[locale];
        return (
          <button
            key={locale}
            type="button"
            disabled={isSubmitting || isPending}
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
  );
};
