'use client';

import { useCallback, useState } from 'react';
import { z } from 'zod';
import type { AppLocale } from '@/i18n/localesConfig';
import {
  apiErrorResponseSchema,
  type AuthErrorCode,
  type LocaleSuccessResponse,
  localeSuccessResponseSchema,
  type LoginRequest,
  type LoginSuccessResponse,
  loginSuccessResponseSchema,
  type PinSuccessResponse,
  pinSuccessResponseSchema,
  type PinVerifyRequest,
  simpleOkResponseSchema,
} from '../schemas/authSchema';

export type AuthActionErrorCode = AuthErrorCode | 'NETWORK_ERROR';

export interface AuthActionFailure {
  readonly ok: false;
  readonly code: AuthActionErrorCode;
  readonly lockedUntil?: string | null;
  readonly remainingAttempts?: number;
}

export type LoginActionResult = LoginSuccessResponse | AuthActionFailure;
export type PinActionResult = PinSuccessResponse | AuthActionFailure;
export type LocaleActionResult = LocaleSuccessResponse | AuthActionFailure;
export type SimpleActionResult = { readonly ok: true } | AuthActionFailure;

const fallbackErrorCodeFromStatus = (status: number): AuthErrorCode => {
  if (status === 401) return 'UNAUTHORIZED';
  if (status === 403) return 'FORBIDDEN';
  if (status === 423) return 'PIN_LOCKED';
  return 'INTERNAL_ERROR';
};

const parseFailureResponse = async (response: Response): Promise<AuthActionFailure> => {
  try {
    const raw: unknown = await response.json();
    const parsed = apiErrorResponseSchema.safeParse(raw);
    if (parsed.success) {
      return {
        ok: false,
        code: parsed.data.code,
        lockedUntil: parsed.data.lockedUntil ?? null,
        remainingAttempts: parsed.data.remainingAttempts,
      };
    }
  } catch {
    // Non-JSON error body
  }

  return {
    ok: false,
    code: fallbackErrorCodeFromStatus(response.status),
  };
};

const postAuthJson = async <TOutput>(
  url: string,
  body: unknown,
  successSchema: z.ZodType<TOutput>,
): Promise<TOutput | AuthActionFailure> => {
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      return await parseFailureResponse(response);
    }

    const raw: unknown = await response.json();
    const parsed = successSchema.safeParse(raw);
    if (!parsed.success) {
      return { ok: false, code: 'INTERNAL_ERROR' };
    }

    return parsed.data;
  } catch {
    return { ok: false, code: 'NETWORK_ERROR' };
  }
};

export const useAuthActions = () => {
  const [isSubmitting, setIsSubmitting] = useState(false);

  const login = useCallback(async (input: LoginRequest): Promise<LoginActionResult> => {
    setIsSubmitting(true);
    try {
      return await postAuthJson('/api/auth/login', input, loginSuccessResponseSchema);
    } finally {
      setIsSubmitting(false);
    }
  }, []);

  const verifyPin = useCallback(async (input: PinVerifyRequest): Promise<PinActionResult> => {
    setIsSubmitting(true);
    try {
      return await postAuthJson('/api/auth/pin', input, pinSuccessResponseSchema);
    } finally {
      setIsSubmitting(false);
    }
  }, []);

  const lockPin = useCallback(async (): Promise<SimpleActionResult> => {
    setIsSubmitting(true);
    try {
      return await postAuthJson('/api/auth/lock', {}, simpleOkResponseSchema);
    } finally {
      setIsSubmitting(false);
    }
  }, []);

  const logout = useCallback(async (): Promise<SimpleActionResult> => {
    setIsSubmitting(true);
    try {
      return await postAuthJson('/api/auth/logout', {}, simpleOkResponseSchema);
    } finally {
      setIsSubmitting(false);
    }
  }, []);

  const updateLocale = useCallback(async (locale: AppLocale): Promise<LocaleActionResult> => {
    setIsSubmitting(true);
    try {
      return await postAuthJson('/api/auth/locale', { locale }, localeSuccessResponseSchema);
    } finally {
      setIsSubmitting(false);
    }
  }, []);

  return {
    isSubmitting,
    login,
    verifyPin,
    lockPin,
    logout,
    updateLocale,
  };
};
