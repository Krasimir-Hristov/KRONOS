'use client';

import type React from 'react';
import { useTranslations } from 'next-intl';
import { motion } from 'motion/react';
import { Clock, ShieldCheck } from 'lucide-react';

export const WorkspaceHomeView: React.FC = () => {
  const tWorkspace = useTranslations('workspace');

  return (
    <section
      aria-label={tWorkspace('welcomeTitle')}
      className="relative flex min-h-[65vh] flex-col items-center justify-center px-4 text-center"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute h-72 w-72 rounded-full bg-teal-500/10 blur-3xl"
      />

      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease: 'easeOut' }}
        className="relative z-10 flex max-w-xl flex-col items-center"
      >
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-teal-500/35 bg-linear-to-br from-teal-500/20 via-cyan-500/10 to-slate-900/80 text-teal-300 shadow-lg shadow-teal-500/10">
          <Clock className="h-8 w-8" aria-hidden="true" />
        </div>

        <h1 className="mt-6 text-3xl font-semibold tracking-tight text-slate-50 sm:text-4xl">
          {tWorkspace('welcomeTitle')}
        </h1>

        <p className="mt-3 text-sm leading-relaxed text-slate-400 sm:text-base">
          {tWorkspace('welcomeSubtitle')}
        </p>

        <span className="mt-6 inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-1.5 text-xs font-medium text-emerald-300">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{tWorkspace('pinActiveBadge')}</span>
        </span>
      </motion.div>
    </section>
  );
};
