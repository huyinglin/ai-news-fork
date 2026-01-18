import '~/styles/globals.css';

import { AntdRegistry } from '@ant-design/nextjs-registry';
import type { Metadata } from 'next';
import { Geist } from 'next/font/google';

import { TRPCReactProvider } from '~/trpc/react';
import { Providers } from './providers';

export const metadata: Metadata = {
  title: 'GitHub Sentinel',
  description: 'AI-powered GitHub repository monitoring platform',
  icons: [{ rel: 'icon', url: '/favicon.ico' }],
};

const geist = Geist({
  subsets: ['latin'],
  variable: '--font-geist-sans',
});

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${geist.variable}`}>
      <body>
        <AntdRegistry>
          <TRPCReactProvider>
            <Providers>{children}</Providers>
          </TRPCReactProvider>
        </AntdRegistry>
      </body>
    </html>
  );
}
