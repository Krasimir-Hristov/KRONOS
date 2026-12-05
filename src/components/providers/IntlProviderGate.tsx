import type React from 'react';
import { getLocale } from 'next-intl/server';
import { resolveAppLocale } from '@/i18n/localesConfig';
import { ClientIntlProvider } from './ClientIntlProvider';

export interface IntlProviderGateProps {
  readonly children: React.ReactNode;
}

export const IntlProviderGate: React.FC<IntlProviderGateProps> = async ({ children }) => {
  const rawLocale = await getLocale();
  const initialLocale = resolveAppLocale(rawLocale);

  return (
    <ClientIntlProvider key={initialLocale} initialLocale={initialLocale}>
      {children}
    </ClientIntlProvider>
  );
};
