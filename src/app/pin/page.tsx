import { Suspense } from 'react';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { LocalizedSpinner } from '@/components/ui';
import { PinPadForm } from '@/features/auth';
import { getSessionState } from '@/features/auth/server';

export const generateMetadata = async (): Promise<Metadata> => {
  const tPin = await getTranslations('auth.pin');
  return {
    title: tPin('metaTitle'),
    description: tPin('metaDescription'),
  };
};

const PinGate = async () => {
  await connection();
  const session = await getSessionState();

  if (!session.authenticated || !session.user) {
    redirect('/login?reason=session_error');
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
            <LocalizedSpinner size="lg" />
          </div>
        }
      >
        <PinGate />
      </Suspense>
    </main>
  );
};

export default PinPage;
