'use client';

import type React from 'react';
import { useTranslations } from 'next-intl';
import { motion, type HTMLMotionProps } from 'motion/react';
import { Spinner } from './Spinner';

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends Omit<HTMLMotionProps<'button'>, 'children'> {
  readonly variant?: ButtonVariant;
  readonly size?: ButtonSize;
  readonly isLoading?: boolean;
  readonly loadingLabel?: string;
  readonly children?: React.ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-linear-to-r from-teal-500 to-cyan-500 text-slate-950 font-semibold shadow-lg shadow-teal-500/20 hover:from-teal-400 hover:to-cyan-400 focus-visible:ring-teal-400',
  secondary:
    'border border-slate-700/80 bg-slate-900/80 text-slate-100 hover:border-teal-500/50 hover:bg-slate-800/90 focus-visible:ring-teal-400',
  danger:
    'bg-linear-to-r from-rose-600 to-red-600 text-white font-semibold shadow-lg shadow-rose-950/40 hover:from-rose-500 hover:to-red-500 focus-visible:ring-rose-400',
  ghost:
    'bg-transparent text-slate-300 hover:bg-slate-800/70 hover:text-slate-100 focus-visible:ring-slate-400',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'px-3 py-1.5 text-xs rounded-lg gap-1.5',
  md: 'px-4 py-2.5 text-sm rounded-xl gap-2',
  lg: 'px-5 py-3 text-base rounded-xl gap-2.5',
};

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  isLoading = false,
  loadingLabel,
  disabled = false,
  type = 'button',
  className = '',
  children,
  ...rest
}) => {
  const tCommon = useTranslations('common');
  const resolvedLoadingLabel = loadingLabel ?? tCommon('loading');
  const isDisabled = disabled || isLoading;

  return (
    <motion.button
      type={type}
      disabled={isDisabled}
      whileHover={isDisabled ? undefined : { y: -1 }}
      whileTap={isDisabled ? undefined : { scale: 0.98 }}
      transition={{ duration: 0.14 }}
      className={`inline-flex items-center justify-center font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-[#060a0e] disabled:pointer-events-none disabled:opacity-50 cursor-pointer ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`.trim()}
      {...rest}
    >
      {isLoading ? <Spinner size="sm" label={resolvedLoadingLabel} /> : null}
      <span>{children}</span>
    </motion.button>
  );
};
