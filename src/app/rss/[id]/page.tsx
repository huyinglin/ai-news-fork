/**
 * RSS Item Detail Page
 * Feature: RSS Feed Detail Page
 */

import { notFound, redirect } from 'next/navigation';

import { RssItemDetail } from '~/components/rss/RssItemDetail';
import { auth } from '~/server/auth';
import { db } from '~/server/db';

interface PageProps {
  params: Promise<{
    id: string;
  }>;
}

export default async function RssDetailPage({ params }: PageProps) {
  const session = await auth();

  if (!session) {
    redirect('/login');
  }

  const { id } = await params;

  const item = await db.rssFeedItem.findUnique({
    where: { id },
    include: {
      feed: {
        include: {
          source: {
            select: {
              id: true,
              name: true,
              iconUrl: true,
            },
          },
        },
      },
    },
  });

  if (!item) {
    notFound();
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
        <RssItemDetail
          item={{
            id: item.id,
            title: item.title,
            titleCn: item.titleCn,
            link: item.link,
            description: item.description,
            descriptionCn: item.descriptionCn,
            content: item.content,
            contentCn: item.contentCn,
            summaryCn: item.summaryCn,
            author: item.author,
            categories: item.categories,
            pubDate: item.pubDate,
            fetchedAt: item.fetchedAt,
            feed: {
              feedTitle: item.feed.feedTitle,
              source: item.feed.source,
            },
          }}
        />
      </div>
    </div>
  );
}
