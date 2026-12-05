'use client';

import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from './Button';

export interface CopyButtonProps {
  readonly value: string;
  readonly label?: string;
  readonly className?: string;
}

export const CopyButton: React.FC<CopyButtonProps> = ({ value, label, className = '' }) => {
  const tCommon = useTranslations('common');
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
      }
      timerRef.current = setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const displayLabel = copied ? tCommon('copied') : (label ?? tCommon('copy'));

  return (
    <Button
      variant="secondary"
      size="sm"
      onClick={handleCopy}
      aria-label={displayLabel}
      className={className}
    >
      <span className="inline-flex items-center gap-1.5">
        {copied ? (
          <Check className="h-3.5 w-3.5 text-teal-400" aria-hidden="true" />
        ) : (
          <Copy className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
        )}
        <span>{displayLabel}</span>
      </span>
    </Button>
  );
};
