/**
 * arXiv Paper Detail Page - SignalRank Dark Theme
 */

import { notFound, redirect } from 'next/navigation';

import { PaperDetail } from '~/components/arxiv';
import { auth } from '~/server/auth';
import { db } from '~/server/db';

interface PageProps {
  params: Promise<{
    id: string;
  }>;
}

export default async function ArxivDetailPage({ params }: PageProps) {
  const session = await auth();

  if (!session) {
    redirect('/login');
  }

  const { id } = await params;

  const paper = await db.arxivPaper.findUnique({
    where: { id },
  });

  if (!paper) {
    notFound();
  }

  return (
    <div
      className="arxiv-theme relative min-h-[calc(100vh-4rem)]"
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
      {/* Ambient glow effect - green tint for arXiv */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 80% 50% at 50% -20%, rgba(0, 255, 136, 0.08), transparent)',
          zIndex: 0,
        }}
      />

      {/* Content */}
      <div className="relative z-10 mx-auto max-w-4xl">
        <PaperDetail
          paper={{
            id: paper.id,
            arxivId: paper.arxivId,
            title: paper.title,
            titleCn: paper.titleCn,
            authors: paper.authors,
            abstract: paper.abstract,
            abstractCn: paper.abstractCn,
            conclusions: paper.conclusions,
            categories: paper.categories,
            pdfUrl: paper.pdfUrl,
            arxivUrl: paper.arxivUrl,
            publishedAt: paper.publishedAt,
            fetchedAt: paper.fetchedAt,
            hotRank: paper.hotRank,
          }}
        />
      </div>
    </div>
  );
}
