import type React from 'react';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale, getMessages } from 'next-intl/server';
import { LocaleHtmlSync } from './LocaleHtmlSync';

export interface IntlProviderGateProps {
  readonly children: React.ReactNode;
}

export const IntlProviderGate: React.FC<IntlProviderGateProps> = async ({ children }) => {
  const [locale, messages] = await Promise.all([getLocale(), getMessages()]);

  return (
    <NextIntlClientProvider locale={locale} messages={messages}>
      <LocaleHtmlSync locale={locale} />
      {children}
    </NextIntlClientProvider>
  );
};
