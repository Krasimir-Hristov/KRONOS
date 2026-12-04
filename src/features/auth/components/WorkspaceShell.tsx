'use client';

import type React from 'react';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { motion } from 'motion/react';
import {
  Bot,
  Brain,
  FileText,
  KeyRound,
  Lock,
  LogOut,
  ShieldCheck,
} from 'lucide-react';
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
  const router = useRouter();
  const tWorkspace = useTranslations('workspace');
  const tCommon = useTranslations('common');
  const tErrors = useTranslations('errors');
  const { isSubmitting, lockPin, logout } = useAuthActions();

  const [logoutOpen, setLogoutOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [localeNotice, setLocaleNotice] = useState(false);

  const user = session.user;
  const roleLabel =
    user?.role === 'admin' ? tWorkspace('roleAdmin') : tWorkspace('roleMember');

  const handleLockPin = async () => {
    setActionError(null);
    const result = await lockPin();
    if (!result.ok) {
      setActionError(
        result.code === 'NETWORK_ERROR' ? tErrors('network') : tErrors('internal'),
      );
      return;
    }
    router.push('/pin');
    router.refresh();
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
    router.push('/login');
    router.refresh();
  };

  const upcomingModules = [
    { key: 'documents', label: tWorkspace('navDocuments'), Icon: FileText },
    { key: 'memory', label: tWorkspace('navMemory'), Icon: Brain },
    { key: 'vault', label: tWorkspace('navVault'), Icon: KeyRound },
  ] as const;

  return (
    <div className="relative flex min-h-screen flex-col bg-linear-to-b from-[#060a0e] via-[#091219] to-[#060a0e] text-slate-100">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -top-40 right-0 h-96 w-96 rounded-full bg-teal-500/8 blur-3xl"
      />

      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#060a0e]/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-teal-500/35 bg-linear-to-br from-teal-500/20 to-cyan-500/10 text-teal-300">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold tracking-wider text-slate-50">
                  {tWorkspace('brandTitle')}
                </span>
                <span className="rounded-full border border-teal-500/30 bg-teal-500/10 px-2 py-0.5 text-[11px] font-mono text-teal-300">
                  {tWorkspace('phaseBadge')}
                </span>
              </div>
              <p className="text-xs text-slate-400">{tWorkspace('brandSubtitle')}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {user ? (
              <div className="hidden items-center gap-2 rounded-xl border border-slate-800/90 bg-slate-900/70 px-3 py-1.5 text-xs sm:inline-flex">
                <span className="max-w-44 truncate font-mono text-slate-300">
                  {user.email}
                </span>
                <span className="rounded-md border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 font-medium text-cyan-300">
                  {tWorkspace('roleLabel')}: {roleLabel}
                </span>
              </div>
            ) : null}

            <LocaleSwitcher
              onLocaleChanged={() => {
                setLocaleNotice(true);
              }}
            />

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

        <nav
          aria-label={tWorkspace('brandSubtitle')}
          className="mx-auto flex max-w-6xl flex-wrap items-center gap-2 border-t border-slate-800/60 px-4 py-2.5 sm:px-6"
        >
          <Link
            href="/"
            aria-label={tWorkspace('navChat')}
            aria-current="page"
            className="inline-flex items-center gap-2 rounded-xl border border-teal-500/40 bg-linear-to-r from-teal-500/20 to-cyan-500/10 px-3.5 py-1.5 text-xs font-medium text-teal-200 transition-colors hover:border-teal-400/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
          >
            <Bot className="h-3.5 w-3.5 text-teal-300" aria-hidden="true" />
            <span>{tWorkspace('navChat')}</span>
          </Link>

          {upcomingModules.map(({ key, label, Icon }) => (
            <button
              key={key}
              type="button"
              disabled
              aria-label={`${label} (${tWorkspace('comingSoonBadge')})`}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-800/80 bg-slate-900/45 px-3 py-1.5 text-xs font-medium text-slate-500 cursor-not-allowed opacity-75"
            >
              <Icon className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
              <span>{label}</span>
              <span className="rounded-md border border-slate-700/70 bg-slate-800/80 px-1.5 py-0.5 text-[10px] font-mono text-slate-400">
                {tWorkspace('comingSoonBadge')}
              </span>
            </button>
          ))}
        </nav>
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

        {localeNotice ? (
          <StatusBanner
            variant="success"
            message={tWorkspace('localeSaved')}
            onDismiss={() => setLocaleNotice(false)}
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
