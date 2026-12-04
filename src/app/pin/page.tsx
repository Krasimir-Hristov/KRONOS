import { Suspense } from 'react';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Spinner } from '@/components/ui';
import { PinPadForm } from '@/features/auth';
import { getSessionState } from '@/features/auth/server';

export const metadata: Metadata = {
  title: 'PIN Verification | KRONOS',
  description: 'Two-step 6-digit PIN unlock for the KRONOS secure workspace.',
};

const PinGate = async () => {
  const session = await getSessionState();

  if (!session.authenticated || !session.user) {
    redirect('/login');
  }

  if (session.pinVerified) {
    redirect('/');
  }

  return (
    <PinPadForm
      initialPinSetupRequired={session.pinSetupRequired}
      initialLockedUntil={session.pinLockedUntil}
      initialRemainingAttempts={session.remainingAttempts}
      userEmail={session.user.email}
    />
  );
};

const PinPage = () => {
  return (
    <main className="flex flex-1 flex-col">
      <Suspense
        fallback={
          <div className="flex min-h-screen items-center justify-center bg-[#060a0e]">
            <Spinner size="lg" />
          </div>
        }
      >
        <PinGate />
      </Suspense>
    </main>
  );
};

export default PinPage;
