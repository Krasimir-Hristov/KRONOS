'use client';

import { useCallback, useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import {
  PIN_LENGTH,
  PIN_MAX_FAILED_ATTEMPTS,
  PIN_REGEX,
  pinVerifyRequestSchema,
} from '../schemas/authSchema';
import { useAuthActions } from './useAuthActions';

export interface UsePinPadOptions {
  readonly initialPinSetupRequired: boolean;
  readonly initialLockedUntil: string | null;
  readonly initialRemainingAttempts: number;
}

const formatRemainingSeconds = (remainingMs: number): string => {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
};

export const usePinPad = ({
  initialPinSetupRequired,
  initialLockedUntil,
  initialRemainingAttempts,
}: UsePinPadOptions) => {
  const locale = useLocale();
  const tPin = useTranslations('auth.pin');
  const tErrors = useTranslations('errors');
  const { isSubmitting, verifyPin } = useAuthActions();

  const [pinSetupRequired, setPinSetupRequired] = useState(initialPinSetupRequired);
  const [setupStep, setSetupStep] = useState<'enter' | 'confirm'>('enter');
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [lockedUntil, setLockedUntil] = useState<string | null>(initialLockedUntil);
  const [lockedWithoutTimestamp, setLockedWithoutTimestamp] = useState(false);
  const [remainingAttempts, setRemainingAttempts] = useState(initialRemainingAttempts);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isValidationError, setIsValidationError] = useState(false);
  const [nowMs, setNowMs] = useState<number | null>(null);

  const lockedUntilMs = lockedUntil ? new Date(lockedUntil).getTime() : null;
  const hasActiveTimedLock =
    lockedUntilMs !== null &&
    !Number.isNaN(lockedUntilMs) &&
    (nowMs === null || lockedUntilMs > nowMs);
  const isLocked = hasActiveTimedLock || lockedWithoutTimestamp;

  useEffect(() => {
    if (!lockedUntil) return;

    const tick = () => {
      const current = Date.now();
      setNowMs(current);
      const target = new Date(lockedUntil).getTime();
      if (Number.isNaN(target) || target <= current) {
        setLockedUntil(null);
        setLockedWithoutTimestamp(false);
        setRemainingAttempts(PIN_MAX_FAILED_ATTEMPTS);
      }
    };

    const initTimer = setTimeout(tick, 0);
    const interval = setInterval(tick, 1000);

    return () => {
      clearTimeout(initTimer);
      clearInterval(interval);
    };
  }, [lockedUntil]);

  const activeValue = pinSetupRequired && setupStep === 'confirm' ? confirmPin : pin;
  const setActiveValue = pinSetupRequired && setupStep === 'confirm' ? setConfirmPin : setPin;

  const clearError = useCallback(() => {
    setErrorMessage(null);
    setIsValidationError(false);
  }, []);

  const submitPin = useCallback(async () => {
    if (isLocked || isSubmitting) return;
    clearError();

    if (pinSetupRequired && setupStep === 'enter') {
      if (!PIN_REGEX.test(pin)) {
        setIsValidationError(true);
        setErrorMessage(tPin('errorInvalidPin'));
        return;
      }
      setConfirmPin('');
      setSetupStep('confirm');
      return;
    }

    if (pinSetupRequired && setupStep === 'confirm') {
      if (!PIN_REGEX.test(confirmPin)) {
        setIsValidationError(true);
        setErrorMessage(tPin('errorConfirmRequired'));
        return;
      }
      if (confirmPin !== pin) {
        setConfirmPin('');
        setIsValidationError(true);
        setErrorMessage(tPin('errorMismatch'));
        return;
      }
    }

    const parsed = pinVerifyRequestSchema.safeParse(
      pinSetupRequired ? { pin, confirmPin } : { pin }
    );
    if (!parsed.success) {
      setIsValidationError(true);
      setErrorMessage(tPin('errorInvalidPin'));
      return;
    }

    const result = await verifyPin(parsed.data);
    if (!result.ok) {
      if (result.code === 'UNAUTHORIZED') {
        setIsValidationError(false);
        setErrorMessage(tPin('errorUnauthorized'));
        window.location.assign(new URL('/login', window.location.origin).toString());
        return;
      }
      if (result.code === 'PIN_ALREADY_SET') {
        setPinSetupRequired(false);
        setSetupStep('enter');
        setPin('');
        setConfirmPin('');
        setIsValidationError(false);
        setErrorMessage(tPin('errorGeneric'));
        return;
      }
      if (result.code === 'PIN_LOCKED') {
        setPin('');
        setRemainingAttempts(0);
        const lockTimeMs = result.lockedUntil ? new Date(result.lockedUntil).getTime() : NaN;
        if (result.lockedUntil && Number.isFinite(lockTimeMs) && lockTimeMs > Date.now()) {
          setLockedUntil(result.lockedUntil);
          setLockedWithoutTimestamp(false);
        } else {
          setLockedUntil(null);
          setLockedWithoutTimestamp(true);
        }
        return;
      }
      if (result.code === 'PIN_INVALID') {
        setPin('');
        if (typeof result.remainingAttempts === 'number') {
          setRemainingAttempts(result.remainingAttempts);
        }
        setIsValidationError(true);
        setErrorMessage(tPin('errorInvalidPin'));
        return;
      }
      if (result.code === 'PIN_MISMATCH') {
        setConfirmPin('');
        setIsValidationError(true);
        setErrorMessage(tPin('errorMismatch'));
        return;
      }
      if (result.code === 'PIN_CONFIRM_REQUIRED') {
        setIsValidationError(true);
        setErrorMessage(tPin('errorConfirmRequired'));
        return;
      }
      setIsValidationError(false);
      setErrorMessage(result.code === 'NETWORK_ERROR' ? tErrors('network') : tPin('errorGeneric'));
      return;
    }

    window.location.assign(result.nextRoute);
  }, [
    clearError,
    confirmPin,
    isLocked,
    isSubmitting,
    pin,
    pinSetupRequired,
    setupStep,
    tErrors,
    tPin,
    verifyPin,
  ]);

  const appendDigit = useCallback(
    (digit: string) => {
      if (isLocked || isSubmitting) return;
      clearError();
      setActiveValue((prev) => (prev.length < PIN_LENGTH ? `${prev}${digit}` : prev));
    },
    [clearError, isLocked, isSubmitting, setActiveValue]
  );

  const handleBackspace = useCallback(() => {
    if (isLocked || isSubmitting) return;
    clearError();
    setActiveValue((prev) => prev.slice(0, -1));
  }, [clearError, isLocked, isSubmitting, setActiveValue]);

  const handleClear = useCallback(() => {
    if (isLocked || isSubmitting) return;
    clearError();
    setActiveValue('');
  }, [clearError, isLocked, isSubmitting, setActiveValue]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target;
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement
      ) {
        return;
      }

      if (/^\d$/.test(event.key)) {
        event.preventDefault();
        appendDigit(event.key);
      } else if (event.key === 'Backspace') {
        event.preventDefault();
        handleBackspace();
      } else if (event.key === 'Escape') {
        event.preventDefault();
        handleClear();
      } else if (event.key === 'Enter' && !(target instanceof HTMLButtonElement)) {
        event.preventDefault();
        void submitPin();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [appendDigit, handleBackspace, handleClear, submitPin]);

  const handleBackToEnter = useCallback(() => {
    setSetupStep('enter');
    setConfirmPin('');
    clearError();
  }, [clearError]);

  const lockedAlertMessage = (() => {
    if (!isLocked) return null;
    if (lockedWithoutTimestamp || !hasActiveTimedLock || lockedUntilMs === null || nowMs === null) {
      return tPin('lockedGeneric');
    }
    const formattedClock = new Intl.DateTimeFormat(locale, {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).format(new Date(lockedUntilMs));
    return tPin('lockedMessage', { time: formattedClock });
  })();

  const lockedCountdown =
    hasActiveTimedLock && lockedUntilMs !== null && nowMs !== null
      ? formatRemainingSeconds(lockedUntilMs - nowMs)
      : null;

  return {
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
  };
};
