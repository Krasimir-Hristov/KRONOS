import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { getServerEnv } from '@/config/envSchema';
import type { Database } from '@/types/databaseTypes';

export const createAdminSupabaseClient = () => {
  const { NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = getServerEnv();

  return createClient<Database>(NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
};
