import 'server-only';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { getPublicEnv } from '@/config/envSchema';
import type { Database } from '@/types/databaseTypes';

export type ServerCookieStore = Awaited<ReturnType<typeof cookies>>;

export const createServerSupabaseClient = async (cookieStore?: ServerCookieStore) => {
  const resolvedCookieStore = cookieStore ?? (await cookies());
  const { NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY } = getPublicEnv();

  return createServerClient<Database>(
    NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll: () => resolvedCookieStore.getAll(),
        setAll: (cookiesToSet) => {
          try {
            for (const { name, value, options } of cookiesToSet) {
              resolvedCookieStore.set(name, value, options);
            }
          } catch {
            // Safe no-op when invoked from a read-only Server Component render context.
            // Response cache-control headers on refresh responses are enforced in src/proxy.ts and Auth Route Handlers.
          }
        },
      },
    }
  );
};
