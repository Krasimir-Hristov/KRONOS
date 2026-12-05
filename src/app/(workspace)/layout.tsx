import { Suspense } from 'react';
import { WorkspaceAuthGate } from '@/components/layout/WorkspaceAuthGate';
import { LocalizedSpinner } from '@/components/ui';

const WorkspaceLayout = ({ children }: LayoutProps<'/'>) => {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#060a0e]">
          <LocalizedSpinner size="lg" />
        </div>
      }
    >
      <WorkspaceAuthGate>{children}</WorkspaceAuthGate>
    </Suspense>
  );
};

export default WorkspaceLayout;
