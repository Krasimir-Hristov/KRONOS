import { NextRequest, NextResponse, type NextFetchEvent } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PIN_COOKIE_NAME } from '@/features/auth';
import { scrubRequestHeaders } from '@/lib/security/headerScrubbing';
import { signPinSessionToken } from '@/lib/security/pinCrypto';
import { proxy } from '@/proxy';

interface MockCookieToSet {
  name: string;
  value: string;
  options?: {
    path?: string;
    httpOnly?: boolean;
    sameSite?: 'lax' | 'strict' | 'none';
    secure?: boolean;
    maxAge?: number;
  };
}

interface MockServerClientOptions {
  cookies: {
    getAll: () => Array<{ name: string; value: string }>;
    setAll: (cookiesToSet: MockCookieToSet[]) => void;
  };
}

const TEST_USER_ID = '62fa2e93-fcdc-44a8-aeb4-72c9bd5af555';
const OTHER_USER_ID = '11111111-2222-4333-8444-555555555555';
const TEST_PIN_SECRET = 'kronos-test-pin-secret-with-more-than-32-chars';

const mockGetUser = vi.fn<() => Promise<{ data: { user: { id: string; email: string } | null }; error: null }>>();
let pendingRefreshCookies: MockCookieToSet[] = [];

vi.mock('@supabase/ssr', () => ({
  createServerClient: vi.fn((_url: string, _key: string, options: MockServerClientOptions) => ({
    auth: {
      getUser: async () => {
        if (pendingRefreshCookies.length > 0) {
          options.cookies.setAll(pendingRefreshCookies);
        }
        return mockGetUser();
      },
    },
  })),
}));

const stubTestEnv = (): void => {
  vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://kronos.test');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_test_key_placeholder');
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'sb_secret_test_key_placeholder_value');
  vi.stubEnv('KRONOS_PIN_SECRET', TEST_PIN_SECRET);
  vi.stubEnv('KRONOS_VAULT_ENCRYPTION_KEY', 'kronos-test-vault-key-with-more-than-32-chars');
};

const invokeProxy = async (request: NextRequest): Promise<NextResponse> => {
  const mockEvent = {
    waitUntil: vi.fn(),
    passThroughOnException: vi.fn(),
    sourcePage: '',
  } as unknown as NextFetchEvent;
  const result = await proxy(request, mockEvent);
  if (!(result instanceof NextResponse)) {
    throw new Error('Expected NextResponse from proxy()');
  }
  return result;
};

describe('scrubRequestHeaders (CVE-2025-29927 defense)', () => {
  it('strips x-middleware-* and arbitrary x-* spoof headers while preserving allowlisted and standard headers', () => {
    const incoming = new Headers({
      'x-middleware-subrequest': 'src/middleware:src/middleware:src/middleware',
      'X-Middleware-Invoke': '1',
      'x-middleware-next': '1',
      'x-custom-spoof': 'forged-identity',
      'x-forwarded-host': 'kronos.example.com',
      'x-forwarded-proto': 'https',
      'x-forwarded-for': '203.0.113.10',
      'x-real-ip': '203.0.113.10',
      'x-nextjs-request-id': 'req-123',
      'x-nextjs-html-request-id': 'html-456',
      authorization: 'Bearer test-token',
      cookie: 'kronos_locale=bg',
      'content-type': 'application/json',
    });

    const scrubbed = scrubRequestHeaders(incoming);

    expect(scrubbed.get('x-middleware-subrequest')).toBeNull();
    expect(scrubbed.get('x-middleware-invoke')).toBeNull();
    expect(scrubbed.get('x-middleware-next')).toBeNull();
    expect(scrubbed.get('x-custom-spoof')).toBeNull();

    expect(scrubbed.get('x-forwarded-host')).toBe('kronos.example.com');
    expect(scrubbed.get('x-forwarded-proto')).toBe('https');
    expect(scrubbed.get('x-forwarded-for')).toBe('203.0.113.10');
    expect(scrubbed.get('x-real-ip')).toBe('203.0.113.10');
    expect(scrubbed.get('x-nextjs-request-id')).toBe('req-123');
    expect(scrubbed.get('x-nextjs-html-request-id')).toBe('html-456');

    expect(scrubbed.get('authorization')).toBe('Bearer test-token');
    expect(scrubbed.get('cookie')).toBe('kronos_locale=bg');
    expect(scrubbed.get('content-type')).toBe('application/json');

    // Original incoming Headers object must remain unmutated
    expect(incoming.get('x-middleware-subrequest')).toBe('src/middleware:src/middleware:src/middleware');
  });
});

describe('proxy() perimeter enforcement', () => {
  beforeEach(() => {
    stubTestEnv();
    pendingRefreshCookies = [];
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  it('returns 401 UNAUTHORIZED for unauthenticated requests to /api/documents', async () => {
    const request = new NextRequest('https://kronos.test/api/documents', {
      headers: {
        'x-middleware-subrequest': 'bypass-attempt',
      },
    });

    const response = await invokeProxy(request);
    const body = (await response.json()) as { ok: boolean; code: string };

    expect(response.status).toBe(401);
    expect(body.ok).toBe(false);
    expect(body.code).toBe('UNAUTHORIZED');
  });

  it('returns 403 PIN_REQUIRED for authenticated requests to /api/documents without a valid PIN cookie', async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: TEST_USER_ID, email: 'user@kronos.test' } },
      error: null,
    });

    const request = new NextRequest('https://kronos.test/api/documents');
    const response = await invokeProxy(request);
    const body = (await response.json()) as { ok: boolean; code: string };

    expect(response.status).toBe(403);
    expect(body.ok).toBe(false);
    expect(body.code).toBe('PIN_REQUIRED');
  });

  it('rejects a PIN cookie signed for a different user with 403 PIN_REQUIRED on /api/documents', async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: TEST_USER_ID, email: 'user@kronos.test' } },
      error: null,
    });
    const crossUserToken = signPinSessionToken(OTHER_USER_ID, TEST_PIN_SECRET);

    const request = new NextRequest('https://kronos.test/api/documents', {
      headers: {
        cookie: `${PIN_COOKIE_NAME}=${crossUserToken}`,
      },
    });

    const response = await invokeProxy(request);
    const body = (await response.json()) as { ok: boolean; code: string };

    expect(response.status).toBe(403);
    expect(body.ok).toBe(false);
    expect(body.code).toBe('PIN_REQUIRED');
  });

  it('redirects unauthenticated requests for / to /login', async () => {
    const request = new NextRequest('https://kronos.test/');
    const response = await invokeProxy(request);

    expect(response.status).toBeGreaterThanOrEqual(300);
    expect(response.status).toBeLessThan(400);
    const location = response.headers.get('location');
    expect(location).not.toBeNull();
    expect(new URL(location ?? '').pathname).toBe('/login');
  });

  it('redirects authenticated un-PINned requests for / to /pin and preserves refreshed Set-Cookie headers', async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: TEST_USER_ID, email: 'user@kronos.test' } },
      error: null,
    });
    pendingRefreshCookies = [
      {
        name: 'sb-kronos-auth-token',
        value: 'refreshed-jwt-payload',
        options: { path: '/', httpOnly: true, sameSite: 'lax' },
      },
    ];

    const request = new NextRequest('https://kronos.test/');
    const response = await invokeProxy(request);

    expect(response.status).toBeGreaterThanOrEqual(300);
    expect(response.status).toBeLessThan(400);
    const location = response.headers.get('location');
    expect(location).not.toBeNull();
    expect(new URL(location ?? '').pathname).toBe('/pin');

    expect(response.cookies.get('sb-kronos-auth-token')?.value).toBe('refreshed-jwt-payload');
    const setCookies = response.headers.getSetCookie();
    expect(setCookies.some((cookie) => cookie.includes('sb-kronos-auth-token=refreshed-jwt-payload'))).toBe(true);
    expect(response.headers.get('cache-control')).toContain('no-store');
  });

  it('does not redirect /login?reason=session_error back to / even when userId and pinValid are true', async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: TEST_USER_ID, email: 'user@kronos.test' } },
      error: null,
    });
    const validToken = signPinSessionToken(TEST_USER_ID, TEST_PIN_SECRET);

    const request = new NextRequest('https://kronos.test/login?reason=session_error', {
      headers: {
        cookie: `${PIN_COOKIE_NAME}=${validToken}`,
      },
    });

    const response = await invokeProxy(request);
    expect(response.status).toBe(200);
    expect(response.headers.get('location')).toBeNull();
  });

  it('forwards scrubbed headers on NextResponse.next for authenticated + PIN-verified requests to /', async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: TEST_USER_ID, email: 'user@kronos.test' } },
      error: null,
    });
    const validToken = signPinSessionToken(TEST_USER_ID, TEST_PIN_SECRET);

    const request = new NextRequest('https://kronos.test/', {
      headers: {
        cookie: `${PIN_COOKIE_NAME}=${validToken}`,
        'x-middleware-subrequest': 'spoofed-subrequest',
        'x-middleware-invoke': '1',
        'x-custom-spoof': 'evil',
        'x-forwarded-host': 'kronos.example.com',
        'x-forwarded-proto': 'https',
        'x-real-ip': '198.51.100.7',
      },
    });

    const response = await invokeProxy(request);

    expect(response.status).toBe(200);
    expect(response.headers.get('x-middleware-next')).toBe('1');
    expect(response.headers.get('x-middleware-request-x-middleware-subrequest')).toBeNull();
    expect(response.headers.get('x-middleware-request-x-middleware-invoke')).toBeNull();
    expect(response.headers.get('x-middleware-request-x-custom-spoof')).toBeNull();
    expect(response.headers.get('x-middleware-request-x-forwarded-host')).toBe('kronos.example.com');
    expect(response.headers.get('x-middleware-request-x-forwarded-proto')).toBe('https');
    expect(response.headers.get('x-middleware-request-x-real-ip')).toBe('198.51.100.7');

    const overriddenKeys = (response.headers.get('x-middleware-override-headers') ?? '')
      .split(',')
      .map((key) => key.trim().toLowerCase());
    expect(overriddenKeys).not.toContain('x-middleware-subrequest');
    expect(overriddenKeys).not.toContain('x-custom-spoof');
    expect(overriddenKeys).toContain('x-forwarded-host');
  });
});
