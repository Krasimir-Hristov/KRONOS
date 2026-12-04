import type { Metadata } from 'next';
import { LoginForm } from '@/features/auth';

export const metadata: Metadata = {
  title: 'Sign In | KRONOS',
  description: 'Secure sign-in to the KRONOS personal AI supervisor and document vault.',
};

const LoginPage = () => {
  return (
    <main className="flex flex-1 flex-col">
      <LoginForm />
    </main>
  );
};

export default LoginPage;
