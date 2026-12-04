'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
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
  const router = useRouter();
  const locale = useLocale();
  const tPin = useTranslations('auth.pin');
  const tErrors = useTranslations('errors');
  const { isSubmitting, verifyPin, logout } = useAuthActions();

  const [pinSetupRequired, setPinSetupRequired] = useState(initialPinSetupRequired);
  const [setupStep, setSetupStep] = useState<'enter' | 'confirm'>('enter');
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [lockedUntil, setLockedUntil] = useState<string | null>(initialLockedUntil);
  const [remainingAttempts, setRemainingAttempts] = useState(initialRemainingAttempts);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number | null>(null);

  const lockedUntilMs = lockedUntil ? new Date(lockedUntil).getTime() : null;
  const isLocked =
    lockedUntilMs !== null &&
    !Number.isNaN(lockedUntilMs) &&
    (nowMs === null || lockedUntilMs > nowMs);

  useEffect(() => {
    if (!lockedUntil) return;

    const tick = () => {
      const current = Date.now();
      setNowMs(current);
      const target = new Date(lockedUntil).getTime();
      if (Number.isNaN(target) || target <= current) {
        setLockedUntil(null);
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

  const submitPin = useCallback(async () => {
    if (isLocked || isSubmitting) return;
    setErrorMessage(null);

    if (pinSetupRequired && setupStep === 'enter') {
      if (!PIN_REGEX.test(pin)) {
        setErrorMessage(tPin('errorInvalidPin'));
        return;
      }
      setConfirmPin('');
      setSetupStep('confirm');
      return;
    }

    if (pinSetupRequired && setupStep === 'confirm') {
      if (!PIN_REGEX.test(confirmPin)) {
        setErrorMessage(tPin('errorConfirmRequired'));
        return;
      }
      if (confirmPin !== pin) {
        setConfirmPin('');
        setErrorMessage(tPin('errorMismatch'));
        return;
      }
    }

    const parsed = pinVerifyRequestSchema.safeParse(
      pinSetupRequired ? { pin, confirmPin } : { pin },
    );
    if (!parsed.success) {
      setErrorMessage(tPin('errorInvalidPin'));
      return;
    }

    const result = await verifyPin(parsed.data);
    if (!result.ok) {
      if (result.code === 'UNAUTHORIZED') {
        setErrorMessage(tPin('errorUnauthorized'));
        router.push('/login');
        router.refresh();
        return;
      }
      if (result.code === 'PIN_ALREADY_SET') {
        setPinSetupRequired(false);
        setSetupStep('enter');
        setPin('');
        setConfirmPin('');
        setErrorMessage(tPin('errorGeneric'));
        return;
      }
      if (result.code === 'PIN_LOCKED') {
        setPin('');
        setLockedUntil(result.lockedUntil ?? null);
        setRemainingAttempts(0);
        return;
      }
      if (result.code === 'PIN_INVALID') {
        setPin('');
        if (typeof result.remainingAttempts === 'number') {
          setRemainingAttempts(result.remainingAttempts);
        }
        setErrorMessage(tPin('errorInvalidPin'));
        return;
      }
      if (result.code === 'PIN_MISMATCH') {
        setConfirmPin('');
        setErrorMessage(tPin('errorMismatch'));
        return;
      }
      if (result.code === 'PIN_CONFIRM_REQUIRED') {
        setErrorMessage(tPin('errorConfirmRequired'));
        return;
      }
      setErrorMessage(result.code === 'NETWORK_ERROR' ? tErrors('network') : tPin('errorGeneric'));
      return;
    }

    router.push(result.nextRoute);
    router.refresh();
  }, [
    confirmPin,
    isLocked,
    isSubmitting,
    pin,
    pinSetupRequired,
    router,
    setupStep,
    tErrors,
    tPin,
    verifyPin,
  ]);

  const appendDigit = useCallback(
    (digit: string) => {
      if (isLocked || isSubmitting) return;
      setErrorMessage(null);
      setActiveValue((prev) => (prev.length < PIN_LENGTH ? `${prev}${digit}` : prev));
    },
    [isLocked, isSubmitting, setActiveValue],
  );

  const handleBackspace = useCallback(() => {
    if (isLocked || isSubmitting) return;
    setErrorMessage(null);
    setActiveValue((prev) => prev.slice(0, -1));
  }, [isLocked, isSubmitting, setActiveValue]);

  const handleClear = useCallback(() => {
    if (isLocked || isSubmitting) return;
    setErrorMessage(null);
    setActiveValue('');
  }, [isLocked, isSubmitting, setActiveValue]);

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

  const handleSwitchAccount = useCallback(async () => {
    await logout();
    router.push('/login');
    router.refresh();
  }, [logout, router]);

  const handleBackToEnter = useCallback(() => {
    setSetupStep('enter');
    setConfirmPin('');
    setErrorMessage(null);
  }, []);

  const lockedBannerMessage = (() => {
    if (!isLocked || lockedUntilMs === null || nowMs === null) return null;
    const formattedClock = new Intl.DateTimeFormat(locale, {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).format(new Date(lockedUntilMs));
    const countdown = formatRemainingSeconds(lockedUntilMs - nowMs);
    return tPin('lockedMessage', { time: `${formattedClock} (${countdown})` });
  })();

  return {
    pinSetupRequired,
    setupStep,
    activeValue,
    setActiveValue,
    isLocked,
    isSubmitting,
    remainingAttempts,
    errorMessage,
    setErrorMessage,
    lockedBannerMessage,
    submitPin,
    appendDigit,
    handleBackspace,
    handleClear,
    handleBackToEnter,
    handleSwitchAccount,
  };
};
