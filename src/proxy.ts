import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextProxy, type NextRequest } from 'next/server';
import { getServerEnv } from '@/config/envSchema';
import { PIN_COOKIE_NAME, type ApiErrorResponse } from '@/features/auth';
import { scrubRequestHeaders } from '@/lib/security/headerScrubbing';
import { verifyPinSessionToken } from '@/lib/security/pinCrypto';
import type { Database } from '@/types/databaseTypes';

const PUBLIC_AUTH_API_PATHS = new Set<string>([
  '/api/auth/login',
  '/api/auth/logout',
  '/api/auth/locale',
  '/api/auth/session',
]);

const PIN_API_PATHS = new Set<string>(['/api/auth/pin', '/api/auth/lock']);

const normalizePathname = (pathname: string): string =>
  pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;

const NO_STORE_HEADERS: Readonly<Record<string, string>> = {
  'Cache-Control': 'private, no-store, max-age=0',
  Pragma: 'no-cache',
  Expires: '0',
};

const applyNoStoreHeaders = (
  target: NextResponse,
  extraHeaders?: Record<string, string>
): NextResponse => {
  if (extraHeaders) {
    for (const [key, value] of Object.entries(extraHeaders)) {
      target.headers.set(key, value);
    }
  }
  for (const [key, value] of Object.entries(NO_STORE_HEADERS)) {
    target.headers.set(key, value);
  }
  return target;
};

const copyResponseMetadata = (source: NextResponse, target: NextResponse): NextResponse => {
  for (const cookie of source.cookies.getAll()) {
    target.cookies.set(cookie);
  }
  for (const headerName of ['cache-control', 'pragma', 'expires'] as const) {
    const value = source.headers.get(headerName);
    if (value !== null) {
      target.headers.set(headerName, value);
    }
  }
  return applyNoStoreHeaders(target);
};

const redirectWithCookies = (targetUrl: URL, sourceResponse: NextResponse): NextResponse =>
  copyResponseMetadata(sourceResponse, NextResponse.redirect(targetUrl));

const jsonWithCookies = (
  body: ApiErrorResponse,
  status: number,
  sourceResponse: NextResponse
): NextResponse => copyResponseMetadata(sourceResponse, NextResponse.json(body, { status }));

export const proxy: NextProxy = async (request: NextRequest) => {
  const scrubbedHeaders = scrubRequestHeaders(request.headers);
  let response = NextResponse.next({
    request: {
      headers: scrubbedHeaders,
    },
  });

  const serverEnv = getServerEnv();

  const supabase = createServerClient<Database>(
    serverEnv.NEXT_PUBLIC_SUPABASE_URL,
    serverEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (cookiesToSet, headers) => {
          for (const { name, value } of cookiesToSet) {
            request.cookies.set(name, value);
          }

          const updatedCookieHeader = request.headers.get('cookie');
          if (updatedCookieHeader !== null) {
            scrubbedHeaders.set('cookie', updatedCookieHeader);
          } else {
            scrubbedHeaders.delete('cookie');
          }

          response = NextResponse.next({
            request: {
              headers: scrubbedHeaders,
            },
          });

          applyNoStoreHeaders(response, headers);

          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
        },
      },
    }
  );

  let userId: string | null = null;
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    userId = user?.id ?? null;
  } catch {
    userId = null;
  }

  const pinValid =
    userId !== null &&
    verifyPinSessionToken(
      request.cookies.get(PIN_COOKIE_NAME)?.value,
      userId,
      serverEnv.KRONOS_PIN_SECRET
    ) !== null;

  const pathname = normalizePathname(request.nextUrl.pathname);

  if (PUBLIC_AUTH_API_PATHS.has(pathname)) {
    return response;
  }

  if (PIN_API_PATHS.has(pathname)) {
    if (!userId) {
      return jsonWithCookies(
        { ok: false, code: 'UNAUTHORIZED', message: 'Authentication required.' },
        401,
        response
      );
    }
    return response;
  }

  if (pathname === '/api' || pathname.startsWith('/api/')) {
    if (!userId) {
      return jsonWithCookies(
        { ok: false, code: 'UNAUTHORIZED', message: 'Authentication required.' },
        401,
        response
      );
    }
    if (!pinValid) {
      return jsonWithCookies(
        { ok: false, code: 'PIN_REQUIRED', message: 'PIN verification required.' },
        403,
        response
      );
    }
    return response;
  }

  if (pathname === '/login' || pathname.startsWith('/login/')) {
    const hasSessionError = request.nextUrl.searchParams.get('reason') === 'session_error';
    if (hasSessionError) {
      return response;
    }
    if (userId && pinValid) {
      return redirectWithCookies(new URL('/', request.url), response);
    }
    if (userId && !pinValid) {
      return redirectWithCookies(new URL('/pin', request.url), response);
    }
    return response;
  }

  if (pathname === '/pin' || pathname.startsWith('/pin/')) {
    if (!userId) {
      return redirectWithCookies(new URL('/login', request.url), response);
    }
    if (pinValid) {
      return redirectWithCookies(new URL('/', request.url), response);
    }
    return response;
  }

  if (!userId) {
    return redirectWithCookies(new URL('/login', request.url), response);
  }

  if (!pinValid) {
    return redirectWithCookies(new URL('/pin', request.url), response);
  }

  return response;
};

export const config = {
  matcher: [
    '/((?!_next/|__nextjs_|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
};
