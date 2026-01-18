/**
 * Tweet Detail Page
 */

import { redirect } from 'next/navigation';
import { TweetDetail } from '~/components/twitter/TweetDetail';
import { auth } from '~/server/auth';

interface TweetDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function TweetDetailPage({ params }: TweetDetailPageProps) {
  const session = await auth();

  if (!session) {
    redirect('/login');
  }

  const { id } = await params;

  return (
    <div
      className="twitter-theme relative min-h-[calc(100vh-4rem)]"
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
      {/* Ambient glow effect */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 80% 50% at 50% -20%, rgba(29, 161, 242, 0.08), transparent)',
          zIndex: 0,
        }}
      />

      {/* Content */}
      <div className="relative z-10 mx-auto max-w-3xl">
        <TweetDetail id={id} />
      </div>
    </div>
  );
}
