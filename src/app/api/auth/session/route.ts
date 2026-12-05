import { NextResponse } from 'next/server';
import type { ApiErrorResponse, SessionSuccessResponse } from '@/features/auth';
import { getSessionState } from '@/features/auth/server';
import {
  createAuthJsonResponse,
  getLocalizedErrorText,
  getRequestLocale,
} from '@/lib/security/authApiResponses';

export const GET = async (): Promise<NextResponse> => {
  const requestLocale = await getRequestLocale();

  try {
    const session = await getSessionState();
    return createAuthJsonResponse<SessionSuccessResponse>({ ok: true, session }, 200);
  } catch {
    return createAuthJsonResponse<ApiErrorResponse>(
      {
        ok: false,
        code: 'INTERNAL_ERROR',
        message: getLocalizedErrorText(requestLocale, 'sessionFailed'),
      },
      500
    );
  }
};
