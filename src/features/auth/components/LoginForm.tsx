'use client';

import type React from 'react';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { motion } from 'motion/react';
import { Eye, EyeOff, LockKeyhole, Mail, ShieldCheck } from 'lucide-react';
import { LocaleSwitcher, StatusBanner, Button } from '@/components/ui';
import { useAuthActions } from '../hooks/useAuthActions';
import { loginRequestSchema } from '../schemas/authSchema';

export const LoginForm: React.FC = () => {
  const tLogin = useTranslations('auth.login');
  const tCommon = useTranslations('common');
  const tErrors = useTranslations('errors');
  const { isSubmitting, login } = useAuthActions();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);

    const parsed = loginRequestSchema.safeParse({ email, password });
    if (!parsed.success) {
      setErrorMessage(tLogin('errorValidation'));
      return;
    }

    const result = await login(parsed.data);
    if (!result.ok) {
      if (result.code === 'INVALID_CREDENTIALS') {
        setErrorMessage(tLogin('errorInvalidCredentials'));
      } else if (result.code === 'VALIDATION_ERROR') {
        setErrorMessage(tLogin('errorValidation'));
      } else if (result.code === 'NETWORK_ERROR') {
        setErrorMessage(tErrors('network'));
      } else {
        setErrorMessage(tLogin('errorGeneric'));
      }
      return;
    }

    window.location.assign(result.nextRoute);
  };

  return (
    <div className="relative flex min-h-screen w-full flex-col items-center justify-center overflow-hidden bg-linear-to-b from-[#060a0e] via-[#09121a] to-[#060a0e] px-4 py-10">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 left-1/2 h-96 w-96 -translate-x-1/2 rounded-full bg-teal-500/10 blur-3xl"
      />

      <div className="relative z-10 mb-6 flex w-full max-w-md items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-teal-500/30 bg-teal-500/10 text-teal-400">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="text-sm font-semibold tracking-wider text-slate-100">
            {tCommon('appName')}
          </span>
        </div>
        <LocaleSwitcher />
      </div>

      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease: 'easeOut' }}
        className="relative z-10 w-full max-w-md rounded-2xl border border-slate-800/90 bg-slate-950/80 p-7 shadow-2xl shadow-black/70 backdrop-blur-xl sm:p-8"
      >
        <div className="inline-flex items-center gap-2 rounded-full border border-teal-500/30 bg-teal-500/10 px-3 py-1 text-xs font-mono uppercase tracking-[0.18em] text-teal-300">
          <span>{tLogin('badge')}</span>
        </div>

        <h1 className="mt-4 text-2xl font-semibold tracking-tight text-slate-50">
          {tLogin('title')}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-400">{tLogin('subtitle')}</p>

        {errorMessage ? (
          <StatusBanner
            variant="error"
            message={errorMessage}
            onDismiss={() => setErrorMessage(null)}
            className="mt-5"
          />
        ) : null}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
          <div>
            <label
              htmlFor="kronos-login-email"
              className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-300"
            >
              {tLogin('emailLabel')}
            </label>
            <div className="relative">
              <Mail
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
                aria-hidden="true"
              />
              <input
                id="kronos-login-email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => {
                  setErrorMessage(null);
                  setEmail(event.target.value);
                }}
                placeholder={tLogin('emailPlaceholder')}
                aria-label={tLogin('emailLabel')}
                className="w-full rounded-xl border border-slate-800 bg-slate-900/85 py-2.5 pl-10 pr-3.5 text-sm text-slate-100 placeholder:text-slate-500 transition-colors focus:border-teal-500/60 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="kronos-login-password"
              className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-300"
            >
              {tLogin('passwordLabel')}
            </label>
            <div className="relative">
              <LockKeyhole
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
                aria-hidden="true"
              />
              <input
                id="kronos-login-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={password}
                onChange={(event) => {
                  setErrorMessage(null);
                  setPassword(event.target.value);
                }}
                placeholder={tLogin('passwordPlaceholder')}
                aria-label={tLogin('passwordLabel')}
                className="w-full rounded-xl border border-slate-800 bg-slate-900/85 py-2.5 pl-10 pr-11 text-sm text-slate-100 placeholder:text-slate-500 transition-colors focus:border-teal-500/60 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={tLogin('passwordLabel')}
                aria-pressed={showPassword}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            isLoading={isSubmitting}
            loadingLabel={tLogin('submitting')}
            aria-label={tLogin('submit')}
            className="mt-2 w-full"
          >
            {isSubmitting ? tLogin('submitting') : tLogin('submit')}
          </Button>
        </form>
      </motion.section>
    </div>
  );
};
