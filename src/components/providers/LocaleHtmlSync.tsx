'use client';

import type React from 'react';
import { useEffect } from 'react';

export interface LocaleHtmlSyncProps {
  readonly locale: string;
}

export const LocaleHtmlSync: React.FC<LocaleHtmlSyncProps> = ({ locale }) => {
  useEffect(() => {
    if (typeof document !== 'undefined' && document.documentElement.lang !== locale) {
      document.documentElement.lang = locale;
    }
  }, [locale]);

  return null;
};
