import type React from 'react';
import { redirect } from 'next/navigation';
import { WorkspaceShell } from '@/features/auth';
import { getSessionState } from '@/features/auth/server';

export interface WorkspaceAuthGateProps {
  readonly children: React.ReactNode;
}

export const WorkspaceAuthGate: React.FC<WorkspaceAuthGateProps> = async ({ children }) => {
  const session = await getSessionState();

  if (!session.authenticated || !session.user) {
    redirect('/login');
  }

  if (!session.pinVerified) {
    redirect('/pin');
  }

  return <WorkspaceShell session={session}>{children}</WorkspaceShell>;
};
