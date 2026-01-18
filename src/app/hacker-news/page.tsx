/**
 * Hacker News List Page - SignalRank Dark Theme
 */

import { redirect } from 'next/navigation';

import { PageHeader } from '~/components/hacker-news';
import { auth } from '~/server/auth';

export default async function HackerNewsPage() {
  const session = await auth();

  if (!session) {
    redirect('/login');
  }

  return (
    <div
      className="hacker-news-theme relative min-h-[calc(100vh-4rem)]"
      style={{
        background: '#0a0a0a',
        marginLeft: '-1rem',
        marginRight: '-1rem',
        marginTop: '-1.5rem',
        marginBottom: '-1.5rem',
        paddingLeft: '1rem',
        paddingRight: '1rem',
        paddingTop: '3rem',
        paddingBottom: '3rem',
      }}
    >
      {/* Ambient glow effect - orange tint for hacker news */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 80% 50% at 50% -20%, rgba(249, 115, 22, 0.08), transparent)',
          zIndex: 0,
        }}
      />

      {/* Content */}
      <div className="relative z-10 mx-auto max-w-4xl">
        <PageHeader />
      </div>
    </div>
  );
}
