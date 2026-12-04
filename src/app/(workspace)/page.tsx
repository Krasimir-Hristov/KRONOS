import { Suspense } from 'react';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Bot, Brain, FileText, KeyRound, ShieldCheck } from 'lucide-react';
import { Spinner } from '@/components/ui';

export const metadata: Metadata = {
  title: 'Workspace | KRONOS',
  description:
    'Protected KRONOS workspace: AI supervisor, documents, personal memory, and encrypted vault.',
};

const WorkspaceOverviewContent = async () => {
  const tWorkspace = await getTranslations('workspace');

  const moduleCards = [
    {
      key: 'chat',
      title: tWorkspace('navChat'),
      badge: tWorkspace('phaseBadge'),
      active: true,
      Icon: Bot,
    },
    {
      key: 'documents',
      title: tWorkspace('navDocuments'),
      badge: tWorkspace('comingSoonBadge'),
      active: false,
      Icon: FileText,
    },
    {
      key: 'memory',
      title: tWorkspace('navMemory'),
      badge: tWorkspace('comingSoonBadge'),
      active: false,
      Icon: Brain,
    },
    {
      key: 'vault',
      title: tWorkspace('navVault'),
      badge: tWorkspace('comingSoonBadge'),
      active: false,
      Icon: KeyRound,
    },
  ] as const;

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-teal-500/25 bg-linear-to-br from-slate-900/90 via-slate-950/90 to-[#060a0e] p-6 shadow-xl sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2 rounded-full border border-teal-500/35 bg-teal-500/10 px-3 py-1 text-xs font-mono uppercase tracking-[0.18em] text-teal-300">
            {tWorkspace('phaseBadge')}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{tWorkspace('pinActiveBadge')}</span>
          </span>
        </div>

        <h1 className="mt-4 text-2xl font-semibold tracking-tight text-slate-50 sm:text-3xl">
          {tWorkspace('welcomeTitle')}
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-400">
          {tWorkspace('welcomeSubtitle')}
        </p>
      </section>

      <section className="rounded-2xl border border-slate-800/90 bg-slate-950/75 p-6 shadow-lg backdrop-blur-md">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-cyan-500/30 bg-cyan-500/10 text-cyan-300">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              {tWorkspace('securityCardTitle')}
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-slate-400">
              {tWorkspace('securityCardDescription')}
            </p>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {moduleCards.map(({ key, title, badge, active, Icon }) => (
          <article
            key={key}
            className={`rounded-2xl border p-5 transition-colors ${
              active
                ? 'border-teal-500/35 bg-slate-900/75'
                : 'border-slate-800/80 bg-slate-950/60 opacity-80'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className={`flex h-9 w-9 items-center justify-center rounded-xl border ${
                  active
                    ? 'border-teal-500/30 bg-teal-500/10 text-teal-300'
                    : 'border-slate-800 bg-slate-900 text-slate-500'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <span
                className={`rounded-md border px-2 py-0.5 text-[11px] font-mono ${
                  active
                    ? 'border-teal-500/30 bg-teal-500/10 text-teal-300'
                    : 'border-slate-800 bg-slate-900 text-slate-400'
                }`}
              >
                {badge}
              </span>
            </div>
            <h3 className="mt-4 text-sm font-semibold text-slate-100">{title}</h3>
          </article>
        ))}
      </section>
    </div>
  );
};

const WorkspaceHomePage = () => {
  return (
    <Suspense
      fallback={
        <div className="flex py-16 items-center justify-center">
          <Spinner size="md" />
        </div>
      }
    >
      <WorkspaceOverviewContent />
    </Suspense>
  );
};

export default WorkspaceHomePage;
