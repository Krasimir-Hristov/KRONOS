export {
  PIN_LENGTH,
  PIN_REGEX,
  PIN_COOKIE_NAME,
  PIN_SESSION_TTL_SECONDS,
  PIN_MAX_FAILED_ATTEMPTS,
  PIN_LOCKOUT_MINUTES,
  userRoleSchema,
  loginRequestSchema,
  pinVerifyRequestSchema,
  localeUpdateRequestSchema,
  pinCookiePayloadSchema,
  authUserSummarySchema,
  sessionStatusSchema,
  authErrorCodeSchema,
  apiErrorResponseSchema,
  loginSuccessResponseSchema,
  pinSuccessResponseSchema,
  localeSuccessResponseSchema,
  sessionSuccessResponseSchema,
  simpleOkResponseSchema,
} from './schemas/authSchema';

export type {
  UserRole,
  LoginRequest,
  PinVerifyRequest,
  LocaleUpdateRequest,
  PinCookiePayload,
  AuthUserSummary,
  SessionStatus,
  AuthErrorCode,
  ApiErrorResponse,
  LoginSuccessResponse,
  PinSuccessResponse,
  LocaleSuccessResponse,
  SessionSuccessResponse,
  SimpleOkResponse,
} from './schemas/authSchema';

export { LoginForm } from './components/LoginForm';
export { PinPadForm } from './components/PinPadForm';
export type { PinPadFormProps } from './components/PinPadForm';
export { WorkspaceShell } from './components/WorkspaceShell';
export type { WorkspaceShellProps } from './components/WorkspaceShell';
export { WorkspaceHomeView } from './components/WorkspaceHomeView';
export { useAuthActions } from './hooks/useAuthActions';
export type {
  AuthActionErrorCode,
  AuthActionFailure,
  LoginActionResult,
  PinActionResult,
  LocaleActionResult,
  SimpleActionResult,
} from './hooks/useAuthActions';
