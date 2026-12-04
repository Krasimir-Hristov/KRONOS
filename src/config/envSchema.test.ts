import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  getPublicEnv,
  getServerEnv,
  parsePublicEnv,
  parseServerEnv,
} from '@/config/envSchema';

const VALID_PUBLIC_ENV: Record<string, string | undefined> = {
  NEXT_PUBLIC_APP_URL: 'https://kronos.example.com',
  NEXT_PUBLIC_SUPABASE_URL: 'https://palvqeenplzvvfbzvumq.supabase.co',
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test_key_value',
};

const VALID_SERVER_ENV: Record<string, string | undefined> = {
  ...VALID_PUBLIC_ENV,
  SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_test_service_role_key',
  KRONOS_PIN_SECRET: 'pin-secret-at-least-32-characters-long',
  KRONOS_VAULT_ENCRYPTION_KEY: 'vault-encryption-key-32-chars-minimum',
};

describe('envSchema', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  describe('parsePublicEnv', () => {
    it('parses valid public environment variables', () => {
      const parsed = parsePublicEnv(VALID_PUBLIC_ENV);

      expect(parsed).toEqual({
        NEXT_PUBLIC_APP_URL: 'https://kronos.example.com',
        NEXT_PUBLIC_SUPABASE_URL: 'https://palvqeenplzvvfbzvumq.supabase.co',
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test_key_value',
      });
    });

    it('rejects invalid URLs, non-HTTP(S) schemes, and missing publishable keys, while accepting local HTTP URLs', () => {
      expect(() =>
        parsePublicEnv({
          NEXT_PUBLIC_APP_URL: 'not-a-url',
          NEXT_PUBLIC_SUPABASE_URL: 'https://palvqeenplzvvfbzvumq.supabase.co',
          NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: '',
        })
      ).toThrow(/Invalid public environment configuration/);

      expect(() =>
        parsePublicEnv({
          NEXT_PUBLIC_APP_URL: 'https://kronos.example.com',
          NEXT_PUBLIC_SUPABASE_URL: 'mailto:ops@example.com',
          NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test_key_value',
        })
      ).toThrow(/Invalid public environment configuration/);

      const localEnv = parsePublicEnv({
        NEXT_PUBLIC_APP_URL: 'http://localhost:3000',
        NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321',
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test_key_value',
      });
      expect(localEnv.NEXT_PUBLIC_SUPABASE_URL).toBe('http://127.0.0.1:54321');
    });
  });

  describe('parseServerEnv', () => {
    it('applies default SUPABASE_STORAGE_BUCKET and NODE_ENV when omitted', () => {
      const parsed = parseServerEnv(VALID_SERVER_ENV);

      expect(parsed.SUPABASE_STORAGE_BUCKET).toBe('kronos-vault');
      expect(parsed.NODE_ENV).toBe('development');
      expect(parsed.KRONOS_PIN_SECRET).toBe(VALID_SERVER_ENV.KRONOS_PIN_SECRET);
      expect(parsed.KRONOS_VAULT_ENCRYPTION_KEY).toBe(
        VALID_SERVER_ENV.KRONOS_VAULT_ENCRYPTION_KEY
      );
    });

    it('accepts explicit bucket, NODE_ENV, and optional OpenRouter keys', () => {
      const parsed = parseServerEnv({
        ...VALID_SERVER_ENV,
        SUPABASE_STORAGE_BUCKET: 'custom-bucket',
        NODE_ENV: 'production',
        CRON_SECRET: 'cron-secret-value',
        OPENROUTER_API_KEY: 'sk-or-test-key',
      });

      expect(parsed.SUPABASE_STORAGE_BUCKET).toBe('custom-bucket');
      expect(parsed.NODE_ENV).toBe('production');
      expect(parsed.CRON_SECRET).toBe('cron-secret-value');
      expect(parsed.OPENROUTER_API_KEY).toBe('sk-or-test-key');
    });

    it('rejects KRONOS_PIN_SECRET shorter than 32 characters', () => {
      expect(() =>
        parseServerEnv({
          ...VALID_SERVER_ENV,
          KRONOS_PIN_SECRET: 'too-short-secret-31-chars-12345',
        })
      ).toThrow(/Invalid server environment configuration.*KRONOS_PIN_SECRET/);
    });

    it('rejects KRONOS_VAULT_ENCRYPTION_KEY shorter than 32 characters', () => {
      expect(() =>
        parseServerEnv({
          ...VALID_SERVER_ENV,
          KRONOS_VAULT_ENCRYPTION_KEY: 'short-vault-key',
        })
      ).toThrow(/Invalid server environment configuration.*KRONOS_VAULT_ENCRYPTION_KEY/);
    });

    it('rejects missing SUPABASE_SERVICE_ROLE_KEY while treating empty optional keys as undefined', () => {
      expect(() =>
        parseServerEnv({
          ...VALID_SERVER_ENV,
          SUPABASE_SERVICE_ROLE_KEY: undefined,
        })
      ).toThrow(/Invalid server environment configuration/);

      const parsedWithEmptyOptional = parseServerEnv({
        ...VALID_SERVER_ENV,
        CRON_SECRET: '',
        OPENROUTER_API_KEY: '   ',
      });
      expect(parsedWithEmptyOptional.CRON_SECRET).toBeUndefined();
      expect(parsedWithEmptyOptional.OPENROUTER_API_KEY).toBeUndefined();
    });
  });

  describe('getPublicEnv & getServerEnv', () => {
    it('reads validated values from process.env and applies bucket default when unset', () => {
      for (const [key, value] of Object.entries(VALID_SERVER_ENV)) {
        if (value !== undefined) {
          vi.stubEnv(key, value);
        }
      }
      vi.stubEnv('SUPABASE_STORAGE_BUCKET', undefined);
      vi.stubEnv('OPENROUTER_API_KEY', '');

      expect(getPublicEnv()).toEqual(VALID_PUBLIC_ENV);
      expect(getServerEnv().SUPABASE_STORAGE_BUCKET).toBe('kronos-vault');
      expect(getServerEnv().OPENROUTER_API_KEY).toBeUndefined();
    });
  });
});
