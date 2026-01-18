/**
 * GitHub Report Detail Page - SignalRank Dark Theme
 */

import { notFound } from 'next/navigation';

import { ReportDetail } from '~/components/report';

interface ReportDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function GitHubReportDetailPage({ params }: ReportDetailPageProps) {
  const { id } = await params;

  if (!id) {
    notFound();
  }

  return (
    <div
      className="reports-theme relative min-h-[calc(100vh-4rem)]"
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
      {/* Ambient glow effect - emerald tint for reports */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 80% 50% at 50% -20%, rgba(16, 185, 129, 0.08), transparent)',
          zIndex: 0,
        }}
      />

      {/* Content */}
      <div className="relative z-10 mx-auto max-w-4xl">
        <ReportDetail id={id} />
      </div>
    </div>
  );
}
