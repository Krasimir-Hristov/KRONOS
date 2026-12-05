'use client';

import type React from 'react';
import { useTranslations } from 'next-intl';
import { Spinner, type SpinnerProps } from './Spinner';

export type LocalizedSpinnerProps = Omit<SpinnerProps, 'label'> & {
  readonly label?: string;
};

export const LocalizedSpinner: React.FC<LocalizedSpinnerProps> = ({ label, ...rest }) => {
  const tCommon = useTranslations('common');
  return <Spinner label={label ?? tCommon('loading')} {...rest} />;
};
