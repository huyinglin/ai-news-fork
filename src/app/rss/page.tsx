/**
 * RSS Feed List Page
 * Feature: RSS Feed Management
 */

import { redirect } from 'next/navigation';

// Force dynamic rendering to avoid prerender issues with tRPC context
export const dynamic = 'force-dynamic';

import { RssPageHeader } from '~/components/rss';
import { auth } from '~/server/auth';

export default async function RssPage() {
  const session = await auth();

  if (!session) {
    redirect('/login');
  }

  return (
    <div
      className="rss-theme relative min-h-[calc(100vh-4rem)]"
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
      {/* Ambient glow effect - amber tint for RSS */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 80% 50% at 50% -20%, rgba(245, 158, 11, 0.08), transparent)',
          zIndex: 0,
        }}
      />

      {/* Content */}
      <div className="relative z-10 mx-auto max-w-4xl">
        <RssPageHeader />
      </div>
    </div>
  );
}
