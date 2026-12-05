'use client';

import type React from 'react';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { motion } from 'motion/react';
import { Clock, Lock, LogOut } from 'lucide-react';
import {
  Button,
  ConfirmDialog,
  LocaleSwitcher,
  StatusBanner,
} from '@/components/ui';
import { useAuthActions } from '../hooks/useAuthActions';
import type { SessionStatus } from '../schemas/authSchema';

export interface WorkspaceShellProps {
  readonly session: SessionStatus;
  readonly children: React.ReactNode;
}

export const WorkspaceShell: React.FC<WorkspaceShellProps> = ({
  session,
  children,
}) => {
  const tWorkspace = useTranslations('workspace');
  const tCommon = useTranslations('common');
  const tErrors = useTranslations('errors');
  const { isSubmitting, lockPin, logout } = useAuthActions();

  const [logoutOpen, setLogoutOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const user = session.user;

  const handleLockPin = async () => {
    setActionError(null);
    const result = await lockPin();
    if (!result.ok) {
      setActionError(
        result.code === 'NETWORK_ERROR' ? tErrors('network') : tErrors('internal'),
      );
      return;
    }
    window.location.assign(new URL('/pin', window.location.origin).toString());
  };

  const handleConfirmLogout = async () => {
    setActionError(null);
    const result = await logout();
    if (!result.ok) {
      setLogoutOpen(false);
      setActionError(
        result.code === 'NETWORK_ERROR' ? tErrors('network') : tErrors('internal'),
      );
      return;
    }
    setLogoutOpen(false);
    window.location.assign(new URL('/login', window.location.origin).toString());
  };

  return (
    <div className="relative flex min-h-screen flex-col bg-linear-to-b from-[#060a0e] via-[#091219] to-[#060a0e] text-slate-100">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -top-40 right-0 h-96 w-96 rounded-full bg-teal-500/8 blur-3xl"
      />

      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#060a0e]/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-teal-500/35 bg-linear-to-br from-teal-500/20 to-cyan-500/10 text-teal-300">
              <Clock className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <span className="text-sm font-semibold tracking-wider text-slate-50">
              {tWorkspace('brandTitle')}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {user ? (
              <span className="hidden max-w-52 truncate rounded-xl border border-slate-800/80 bg-slate-900/60 px-3 py-1.5 text-xs font-mono text-slate-400 sm:inline-block">
                {user.email}
              </span>
            ) : null}

            <LocaleSwitcher />

            <Button
              variant="secondary"
              size="sm"
              disabled={isSubmitting}
              onClick={() => {
                void handleLockPin();
              }}
              aria-label={tWorkspace('lockButton')}
            >
              <span className="inline-flex items-center gap-1.5">
                <Lock className="h-3.5 w-3.5 text-teal-400" aria-hidden="true" />
                <span>{tWorkspace('lockButton')}</span>
              </span>
            </Button>

            <Button
              variant="ghost"
              size="sm"
              disabled={isSubmitting}
              onClick={() => setLogoutOpen(true)}
              aria-label={tWorkspace('logoutButton')}
            >
              <span className="inline-flex items-center gap-1.5 text-rose-300">
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{tWorkspace('logoutButton')}</span>
              </span>
            </Button>
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
        {actionError ? (
          <StatusBanner
            variant="error"
            message={actionError}
            onDismiss={() => setActionError(null)}
            className="mb-6"
          />
        ) : null}

        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22 }}
        >
          {children}
        </motion.div>
      </main>

      <ConfirmDialog
        open={logoutOpen}
        title={tWorkspace('logoutConfirmTitle')}
        description={tWorkspace('logoutConfirmDescription')}
        confirmLabel={tWorkspace('logoutConfirmAction')}
        cancelLabel={tCommon('cancel')}
        variant="danger"
        isLoading={isSubmitting}
        onConfirm={() => {
          void handleConfirmLogout();
        }}
        onCancel={() => setLogoutOpen(false)}
      />
    </div>
  );
};
