import { NextResponse } from 'next/server';
import type { ApiErrorResponse, SessionSuccessResponse } from '@/features/auth';
import { getSessionState } from '@/features/auth/server';

export const GET = async (): Promise<NextResponse> => {
  try {
    const session = await getSessionState();
    return NextResponse.json<SessionSuccessResponse>({ ok: true, session }, { status: 200 });
  } catch {
    return NextResponse.json<ApiErrorResponse>(
      { ok: false, code: 'INTERNAL_ERROR', message: 'Failed to retrieve session state.' },
      { status: 500 }
    );
  }
};
