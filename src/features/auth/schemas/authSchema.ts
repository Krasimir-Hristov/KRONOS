import { z } from 'zod';
import { appLocaleSchema } from '@/i18n/localesConfig';

export const PIN_LENGTH = 6;
export const PIN_REGEX = /^\d{6}$/;
export const PIN_COOKIE_NAME = 'kronos_pin_session';
export const PIN_SESSION_TTL_SECONDS = 43_200;
export const PIN_MAX_FAILED_ATTEMPTS = 5;
export const PIN_LOCKOUT_MINUTES = 15;

export const userRoleSchema = z.enum(['admin', 'member']);
export type UserRole = z.infer<typeof userRoleSchema>;

export const loginRequestSchema = z.object({
  email: z.string().trim().pipe(z.email()),
  password: z.string().min(8).max(256),
});
export type LoginRequest = z.infer<typeof loginRequestSchema>;

export const pinVerifyRequestSchema = z
  .object({
    pin: z.string().regex(PIN_REGEX),
    confirmPin: z.string().regex(PIN_REGEX).optional(),
  })
  .refine((value) => value.confirmPin === undefined || value.pin === value.confirmPin, {
    message: 'PIN_MISMATCH',
    path: ['confirmPin'],
  });
export type PinVerifyRequest = z.infer<typeof pinVerifyRequestSchema>;

export const localeUpdateRequestSchema = z.object({
  locale: appLocaleSchema,
});
export type LocaleUpdateRequest = z.infer<typeof localeUpdateRequestSchema>;

export const pinCookiePayloadSchema = z.object({
  userId: z.uuid(),
  iat: z.number().int().nonnegative(),
  exp: z.number().int().positive(),
});
export type PinCookiePayload = z.infer<typeof pinCookiePayloadSchema>;

export const authUserSummarySchema = z.object({
  id: z.uuid(),
  email: z.email(),
  displayName: z.string(),
  role: userRoleSchema,
  preferredLocale: appLocaleSchema,
});
export type AuthUserSummary = z.infer<typeof authUserSummarySchema>;

export const sessionStatusSchema = z.object({
  authenticated: z.boolean(),
  pinSetupRequired: z.boolean(),
  pinVerified: z.boolean(),
  pinLockedUntil: z.iso.datetime({ offset: true }).nullable(),
  remainingAttempts: z.number().int().min(0).max(PIN_MAX_FAILED_ATTEMPTS),
  user: authUserSummarySchema.nullable(),
});
export type SessionStatus = z.infer<typeof sessionStatusSchema>;

export const authErrorCodeSchema = z.enum([
  'VALIDATION_ERROR',
  'INVALID_CREDENTIALS',
  'UNAUTHORIZED',
  'FORBIDDEN',
  'PIN_REQUIRED',
  'PIN_INVALID',
  'PIN_MISMATCH',
  'PIN_CONFIRM_REQUIRED',
  'PIN_ALREADY_SET',
  'PIN_LOCKED',
  'INTERNAL_ERROR',
]);
export type AuthErrorCode = z.infer<typeof authErrorCodeSchema>;

export const apiErrorResponseSchema = z.object({
  ok: z.literal(false),
  code: authErrorCodeSchema,
  message: z.string(),
  lockedUntil: z.iso.datetime({ offset: true }).nullable().optional(),
  remainingAttempts: z.number().int().min(0).optional(),
});
export type ApiErrorResponse = z.infer<typeof apiErrorResponseSchema>;

export const loginSuccessResponseSchema = z.object({
  ok: z.literal(true),
  nextRoute: z.enum(['/pin', '/']),
  pinSetupRequired: z.boolean(),
  preferredLocale: appLocaleSchema,
});
export type LoginSuccessResponse = z.infer<typeof loginSuccessResponseSchema>;

export const pinSuccessResponseSchema = z.object({
  ok: z.literal(true),
  mode: z.enum(['verify', 'setup']),
  nextRoute: z.literal('/'),
  pinVerified: z.literal(true),
});
export type PinSuccessResponse = z.infer<typeof pinSuccessResponseSchema>;

export const localeSuccessResponseSchema = z.object({
  ok: z.literal(true),
  locale: appLocaleSchema,
});
export type LocaleSuccessResponse = z.infer<typeof localeSuccessResponseSchema>;

export const sessionSuccessResponseSchema = z.object({
  ok: z.literal(true),
  session: sessionStatusSchema,
});
export type SessionSuccessResponse = z.infer<typeof sessionSuccessResponseSchema>;

export const simpleOkResponseSchema = z.object({
  ok: z.literal(true),
});
export type SimpleOkResponse = z.infer<typeof simpleOkResponseSchema>;
