/**
 * GitHub Layout - Unified layout for Reports and Trending
 * SignalRank Dark Theme
 */

import { Inter, JetBrains_Mono, Playfair_Display } from 'next/font/google';
import { redirect } from 'next/navigation';
import { MainLayout } from '~/components/layout/MainLayout';
import { auth } from '~/server/auth';
import '~/styles/arxiv-theme.css';

const playfair = Playfair_Display({
  subsets: ['latin'],
  variable: '--font-playfair',
  display: 'swap',
});

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

const jetbrains = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-jetbrains',
  display: 'swap',
});

export default async function GitHubLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();

  if (!session?.user) {
    redirect('/login');
  }

  return (
    <div className={`${playfair.variable} ${inter.variable} ${jetbrains.variable}`}>
      <MainLayout>{children}</MainLayout>
    </div>
  );
}
