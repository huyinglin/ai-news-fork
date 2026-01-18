/**
 * GitHub Reports List Page - SignalRank Dark Theme
 */

import { GitHubPageHeader } from '~/components/github';
import { ReportList } from '~/components/report';

export default function GitHubReportsPage() {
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
      <div className="relative z-10 mx-auto max-w-6xl">
        <GitHubPageHeader />
        <ReportList />
      </div>
    </div>
  );
}
