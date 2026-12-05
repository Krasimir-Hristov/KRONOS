import { Suspense } from 'react';
import type { Metadata } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import { IntlProviderGate } from '@/components/providers/IntlProviderGate';
import { Spinner } from '@/components/ui';
import './globals.css';

const interSans = Inter({
  variable: '--font-inter-sans',
  subsets: ['latin', 'cyrillic', 'greek'],
});

const jetbrainsMono = JetBrains_Mono({
  variable: '--font-jetbrains-mono',
  subsets: ['latin', 'cyrillic', 'greek'],
});

export const metadata: Metadata = {
  title: 'KRONOS — Личен AI Супервайзър и Документен Сейф',
  description:
    'KRONOS обединява LangGraph супервайзър, многоезичен RAG сейф и сигурно управление на лични данни.',
};

const RootLayout = ({ children }: LayoutProps<'/'>) => {
  return (
    <html
      lang="bg"
      className={`${interSans.variable} ${jetbrainsMono.variable} h-full dark antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#060a0e] text-slate-100 font-sans">
        <Suspense
          fallback={
            <div className="flex min-h-screen items-center justify-center bg-[#060a0e]">
              <Spinner size="lg" label="KRONOS" />
            </div>
          }
        >
          <IntlProviderGate>{children}</IntlProviderGate>
        </Suspense>
      </body>
    </html>
  );
};

export default RootLayout;
