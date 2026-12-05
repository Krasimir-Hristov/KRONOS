'use client';

import type React from 'react';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { NextIntlClientProvider, type AbstractIntlMessages } from 'next-intl';
import { DEFAULT_LOCALE, type AppLocale } from '@/i18n/localesConfig';
import bgMessages from '../../../messages/bg.json';
import deMessages from '../../../messages/de.json';
import elMessages from '../../../messages/el.json';
import enMessages from '../../../messages/en.json';

const MESSAGES_BY_LOCALE: Record<AppLocale, AbstractIntlMessages> = {
  bg: bgMessages,
  en: enMessages,
  el: elMessages,
  de: deMessages,
};

interface LocaleSwitchContextValue {
  readonly locale: AppLocale;
  readonly setLocale: (nextLocale: AppLocale) => void;
}

const LocaleSwitchContext = createContext<LocaleSwitchContextValue>({
  locale: DEFAULT_LOCALE,
  setLocale: () => undefined,
});

export const useAppLocaleSwitch = (): LocaleSwitchContextValue => useContext(LocaleSwitchContext);

export interface ClientIntlProviderProps {
  readonly initialLocale: AppLocale;
  readonly children: React.ReactNode;
}

export const ClientIntlProvider: React.FC<ClientIntlProviderProps> = ({
  initialLocale,
  children,
}) => {
  const [locale, setLocaleState] = useState<AppLocale>(initialLocale);

  useEffect(() => {
    if (typeof document !== 'undefined' && document.documentElement.lang !== locale) {
      document.documentElement.lang = locale;
    }
  }, [locale]);

  const setLocale = useCallback((nextLocale: AppLocale) => {
    setLocaleState(nextLocale);
  }, []);

  const contextValue = useMemo<LocaleSwitchContextValue>(
    () => ({ locale, setLocale }),
    [locale, setLocale]
  );

  return (
    <LocaleSwitchContext.Provider value={contextValue}>
      <NextIntlClientProvider
        locale={locale}
        messages={MESSAGES_BY_LOCALE[locale]}
        timeZone="Europe/Berlin"
      >
        {children}
      </NextIntlClientProvider>
    </LocaleSwitchContext.Provider>
  );
};
