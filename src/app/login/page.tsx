import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { LoginForm } from '@/features/auth';

export const generateMetadata = async (): Promise<Metadata> => {
  const tLogin = await getTranslations('auth.login');
  return {
    title: tLogin('metaTitle'),
    description: tLogin('metaDescription'),
  };
};

const LoginPage = () => {
  return (
    <main className="flex flex-1 flex-col">
      <LoginForm />
    </main>
  );
};

export default LoginPage;
