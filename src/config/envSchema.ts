import { z } from 'zod';

const optionalNonEmptyString = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  z.string().trim().min(1).optional()
);

const httpUrlSchema = z.url({ protocol: /^https?$/ });

export const publicEnvSchema = z.object({
  NEXT_PUBLIC_APP_URL: httpUrlSchema,
  NEXT_PUBLIC_SUPABASE_URL: httpUrlSchema,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
});

export const serverEnvSchema = publicEnvSchema.extend({
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  SUPABASE_STORAGE_BUCKET: z.string().min(1).default('kronos-vault'),
  KRONOS_PIN_SECRET: z.string().min(32),
  KRONOS_VAULT_ENCRYPTION_KEY: z.string().min(32),
  CRON_SECRET: optionalNonEmptyString,
  OPENROUTER_API_KEY: optionalNonEmptyString,
  OPENROUTER_JEV_MODEL: optionalNonEmptyString,
  OPENROUTER_CHAT_FAST_MODEL: optionalNonEmptyString,
  OPENROUTER_CHAT_PRO_MODEL: optionalNonEmptyString,
  OPENROUTER_VISION_OCR_MODEL: optionalNonEmptyString,
  OPENROUTER_EMBEDDING_MODEL: optionalNonEmptyString,
  OPENROUTER_IMAGE_FAST_MODEL: optionalNonEmptyString,
  OPENROUTER_IMAGE_PRO_MODEL: optionalNonEmptyString,
  OPENROUTER_STT_MODEL: optionalNonEmptyString,
  OPENROUTER_TTS_MODEL: optionalNonEmptyString,
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
});

export type PublicEnv = z.infer<typeof publicEnvSchema>;
export type ServerEnv = z.infer<typeof serverEnvSchema>;

const formatZodFieldErrors = (issues: readonly z.core.$ZodIssue[]): string => {
  const fields = issues.map((issue) => {
    const path = issue.path.length > 0 ? issue.path.join('.') : 'env';
    return `${path}: ${issue.message}`;
  });
  return fields.join('; ');
};

export const parsePublicEnv = (raw: Record<string, string | undefined>): PublicEnv => {
  const parsed = publicEnvSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(`Invalid public environment configuration (${formatZodFieldErrors(parsed.error.issues)}).`);
  }
  return parsed.data;
};

export const parseServerEnv = (raw: Record<string, string | undefined>): ServerEnv => {
  const parsed = serverEnvSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(`Invalid server environment configuration (${formatZodFieldErrors(parsed.error.issues)}).`);
  }
  return parsed.data;
};

export const getPublicEnv = (): PublicEnv => {
  return parsePublicEnv({
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  });
};

export const getServerEnv = (): ServerEnv => {
  if (typeof window !== 'undefined') {
    throw new Error('getServerEnv() cannot be invoked in a browser environment.');
  }
  return parseServerEnv(process.env);
};
