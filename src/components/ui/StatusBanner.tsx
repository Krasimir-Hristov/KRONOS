'use client';

import type React from 'react';
import { motion } from 'motion/react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { useTranslations } from 'next-intl';

export type StatusBannerVariant = 'error' | 'warning' | 'info' | 'success';

export interface StatusBannerProps {
  readonly variant: StatusBannerVariant;
  readonly message: string;
  readonly title?: string;
  readonly onDismiss?: () => void;
  readonly className?: string;
}

const VARIANT_STYLES: Record<
  StatusBannerVariant,
  { container: string; iconClass: string; Icon: React.FC<{ className?: string }> }
> = {
  error: {
    container: 'border-rose-500/35 bg-rose-950/45 text-rose-100',
    iconClass: 'text-rose-400',
    Icon: AlertCircle,
  },
  warning: {
    container: 'border-amber-500/35 bg-amber-950/45 text-amber-100',
    iconClass: 'text-amber-400',
    Icon: AlertTriangle,
  },
  info: {
    container: 'border-cyan-500/35 bg-cyan-950/40 text-cyan-100',
    iconClass: 'text-cyan-400',
    Icon: Info,
  },
  success: {
    container: 'border-emerald-500/35 bg-emerald-950/40 text-emerald-100',
    iconClass: 'text-emerald-400',
    Icon: CheckCircle2,
  },
};

export const StatusBanner: React.FC<StatusBannerProps> = ({
  variant,
  message,
  title,
  onDismiss,
  className = '',
}) => {
  const tCommon = useTranslations('common');
  const { container, iconClass, Icon } = VARIANT_STYLES[variant];
  const role = variant === 'error' || variant === 'warning' ? 'alert' : 'status';

  return (
    <motion.div
      role={role}
      aria-live={role === 'alert' ? 'assertive' : 'polite'}
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className={`flex items-start gap-3 rounded-xl border px-3.5 py-3 text-sm backdrop-blur-md ${container} ${className}`.trim()}
    >
      <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${iconClass}`} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        {title ? <p className="font-semibold leading-snug">{title}</p> : null}
        <p className="leading-relaxed opacity-95">{message}</p>
      </div>
      {onDismiss ? (
        <button
          type="button"
          onClick={onDismiss}
          aria-label={tCommon('close')}
          className="rounded-md p-1 opacity-75 transition-opacity hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 cursor-pointer"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      ) : null}
    </motion.div>
  );
};
