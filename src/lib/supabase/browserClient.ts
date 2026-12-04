import { createBrowserClient } from '@supabase/ssr';
import { getPublicEnv } from '@/config/envSchema';
import type { Database } from '@/types/databaseTypes';

export const createBrowserSupabaseClient = () => {
  const { NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY } = getPublicEnv();
  return createBrowserClient<Database>(
    NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  );
};
