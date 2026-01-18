/**
 * Unified Subscription Management Page
 * Feature: Unified Subscription Management
 *
 * Manages all subscription sources: GitHub, YouTube, HackerNews, arXiv, RSS
 */

import { redirect } from 'next/navigation';

import { auth } from '~/server/auth';
import { SourceList } from './components/SourceList';

interface SubscriptionsPageProps {
  searchParams: Promise<{ type?: string }>;
}

export default async function SubscriptionsPage({ searchParams }: SubscriptionsPageProps) {
  const session = await auth();

  if (!session?.user) {
    redirect('/login');
  }

  const params = await searchParams;
  const initialType = params.type as
    | 'GITHUB_REPO'
    | 'YOUTUBE_CHANNEL'
    | 'HACKER_NEWS'
    | 'ARXIV'
    | 'RSS_FEED'
    | 'ALL'
    | undefined;

  return (
    <div
      className="subscriptions-theme relative min-h-[calc(100vh-4rem)]"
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
      {/* Ambient glow effect - blue tint for subscriptions */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 80% 50% at 50% -20%, rgba(59, 130, 246, 0.08), transparent)',
          zIndex: 0,
        }}
      />

      {/* Content */}
      <div className="relative z-10 mx-auto max-w-6xl">
        <SourceList initialType={initialType ?? 'ALL'} />
      </div>
    </div>
  );
}
