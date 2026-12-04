import type React from 'react';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { WorkspaceShell } from '@/features/auth';
import { getSessionState } from '@/features/auth/server';

export interface WorkspaceAuthGateProps {
  readonly children: React.ReactNode;
}

export const WorkspaceAuthGate: React.FC<WorkspaceAuthGateProps> = async ({ children }) => {
  await connection();
  const session = await getSessionState();

  if (!session.authenticated || !session.user) {
    redirect('/login?reason=session_error');
  }

  if (!session.pinVerified) {
    redirect('/pin');
  }

  return <WorkspaceShell session={session}>{children}</WorkspaceShell>;
};
