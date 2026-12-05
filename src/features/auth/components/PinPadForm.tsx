'use client';

import type React from 'react';
import { useId } from 'react';
import { useTranslations } from 'next-intl';
import { motion } from 'motion/react';
import { ArrowLeft, KeyRound, ShieldAlert } from 'lucide-react';
import { Button, LocaleSwitcher, StatusBanner } from '@/components/ui';
import { usePinPad } from '../hooks/usePinPad';
import { PIN_LENGTH, PIN_MAX_FAILED_ATTEMPTS } from '../schemas/authSchema';
import { PinKeypad } from './PinKeypad';

export interface PinPadFormProps {
  readonly initialPinSetupRequired: boolean;
  readonly initialLockedUntil: string | null;
  readonly initialRemainingAttempts: number;
  readonly userEmail: string;
}

export const PinPadForm: React.FC<PinPadFormProps> = ({
  initialPinSetupRequired,
  initialLockedUntil,
  initialRemainingAttempts,
  userEmail,
}) => {
  const tPin = useTranslations('auth.pin');
  const tCommon = useTranslations('common');
  const pinErrorId = useId();
  const {
    pinSetupRequired,
    setupStep,
    activeValue,
    setActiveValue,
    isLocked,
    isSubmitting,
    remainingAttempts,
    errorMessage,
    isValidationError,
    clearError,
    lockedAlertMessage,
    lockedCountdown,
    submitPin,
    appendDigit,
    handleBackspace,
    handleClear,
    handleBackToEnter,
  } = usePinPad({
    initialPinSetupRequired,
    initialLockedUntil,
    initialRemainingAttempts,
  });

  const activeLabel =
    pinSetupRequired && setupStep === 'confirm' ? tPin('confirmPinLabel') : tPin('pinLabel');
  const hasValidationDescribedBy = isValidationError && Boolean(errorMessage);

  return (
    <div className="relative flex min-h-screen w-full flex-col items-center justify-center overflow-hidden bg-linear-to-b from-[#060a0e] via-[#09121a] to-[#060a0e] px-4 py-10">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 left-1/2 h-96 w-96 -translate-x-1/2 rounded-full bg-cyan-500/10 blur-3xl"
      />

      <div className="relative z-10 mb-5 flex w-full max-w-md items-center justify-between gap-3">
        <span className="truncate text-xs font-mono text-slate-400">{userEmail}</span>
        <LocaleSwitcher />
      </div>

      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24, ease: 'easeOut' }}
        className="relative z-10 w-full max-w-md rounded-2xl border border-slate-800/90 bg-slate-950/80 p-7 shadow-2xl shadow-black/70 backdrop-blur-xl sm:p-8"
      >
        <div className="inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3 py-1 text-xs font-mono uppercase tracking-[0.18em] text-cyan-300">
          <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{tPin('badge')}</span>
        </div>

        <h1 className="mt-4 text-2xl font-semibold tracking-tight text-slate-50">
          {pinSetupRequired ? tPin('setupTitle') : tPin('verifyTitle')}
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
          {pinSetupRequired ? tPin('setupSubtitle') : tPin('verifySubtitle')}
        </p>

        {lockedAlertMessage ? (
          <StatusBanner variant="error" message={lockedAlertMessage} className="mt-4" />
        ) : null}

        {lockedCountdown ? (
          <p aria-live="off" className="mt-2 text-center text-xs font-mono text-rose-300/90">
            {tPin('lockedCountdownLabel')}: {lockedCountdown}
          </p>
        ) : null}

        {!isLocked && !pinSetupRequired && remainingAttempts < PIN_MAX_FAILED_ATTEMPTS ? (
          <StatusBanner
            variant="warning"
            message={tPin('attemptsRemaining', { count: remainingAttempts })}
            className="mt-4"
          />
        ) : null}

        {errorMessage ? (
          <div id={pinErrorId} className="mt-4">
            <StatusBanner variant="error" message={errorMessage} onDismiss={clearError} />
          </div>
        ) : null}

        <form
          onSubmit={(event) => {
            event.preventDefault();
            void submitPin();
          }}
          className="mt-6"
        >
          <div className="flex items-center justify-between text-xs font-medium uppercase tracking-wider text-slate-300">
            <label htmlFor="kronos-pin-input">{activeLabel}</label>
            {pinSetupRequired && setupStep === 'confirm' ? (
              <button
                type="button"
                onClick={handleBackToEnter}
                aria-label={tCommon('back')}
                className="inline-flex items-center gap-1 text-teal-400 hover:text-teal-300 cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{tCommon('back')}</span>
              </button>
            ) : null}
          </div>

          <input
            id="kronos-pin-input"
            type="password"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={PIN_LENGTH}
            disabled={isLocked || isSubmitting}
            value={activeValue}
            aria-label={activeLabel}
            aria-invalid={isValidationError ? 'true' : undefined}
            aria-describedby={hasValidationDescribedBy ? pinErrorId : undefined}
            onChange={(event) => {
              const digits = event.target.value.replace(/\D/g, '').slice(0, PIN_LENGTH);
              clearError();
              setActiveValue(digits);
            }}
            className="sr-only"
          />

          <PinKeypad
            value={activeValue}
            disabled={isLocked || isSubmitting}
            clearLabel={tCommon('cancel')}
            backspaceLabel={tCommon('back')}
            onDigit={appendDigit}
            onBackspace={handleBackspace}
            onClear={handleClear}
            onFocusInput={() => {
              document.getElementById('kronos-pin-input')?.focus();
            }}
          />

          <Button
            type="submit"
            variant="primary"
            size="lg"
            isLoading={isSubmitting}
            loadingLabel={tPin('verifying')}
            disabled={isLocked || activeValue.length !== PIN_LENGTH}
            aria-label={
              pinSetupRequired && setupStep === 'confirm'
                ? tPin('submitSetup')
                : tPin('submitVerify')
            }
            className="mt-5 w-full"
          >
            {isSubmitting
              ? tPin('verifying')
              : pinSetupRequired && setupStep === 'confirm'
                ? tPin('submitSetup')
                : tPin('submitVerify')}
          </Button>
        </form>

        <div className="mt-5 flex items-center justify-center border-t border-slate-800/80 pt-4">
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
            <ShieldAlert className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
            <span>{tCommon('appName')}</span>
          </span>
        </div>
      </motion.section>
    </div>
  );
};
