/**
 * RSS Detail Loading State
 * Feature: RSS Feed Detail Page
 */

export default function RssDetailLoading() {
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
      <div className="relative z-10 mx-auto max-w-4xl space-y-6">
        {/* Back button skeleton */}
        <div className="h-5 w-20 animate-pulse rounded" style={{ background: '#1a1a1a' }} />

        {/* Main card skeleton */}
        <div
          className="rounded-xl p-6"
          style={{ background: '#111111', border: '1px solid #27272a' }}
        >
          {/* Badge skeleton */}
          <div className="mb-4 flex gap-2">
            <div
              className="h-6 w-24 animate-pulse rounded-full"
              style={{ background: '#1a1a1a' }}
            />
            <div
              className="h-6 w-16 animate-pulse rounded-full"
              style={{ background: '#1a1a1a' }}
            />
          </div>

          {/* Title skeleton */}
          <div className="mb-3 h-8 w-4/5 animate-pulse rounded" style={{ background: '#1a1a1a' }} />

          {/* Meta info skeleton */}
          <div className="mb-6 flex flex-wrap gap-4">
            <div className="h-5 w-20 animate-pulse rounded" style={{ background: '#1a1a1a' }} />
            <div className="h-5 w-24 animate-pulse rounded" style={{ background: '#1a1a1a' }} />
            <div className="h-5 w-16 animate-pulse rounded" style={{ background: '#1a1a1a' }} />
          </div>

          {/* Summary section skeleton */}
          <div
            className="mb-6 rounded-lg p-4"
            style={{
              background: 'rgba(245, 158, 11, 0.08)',
              border: '1px solid rgba(245, 158, 11, 0.2)',
            }}
          >
            <div
              className="mb-2 h-4 w-16 animate-pulse rounded"
              style={{ background: 'rgba(245, 158, 11, 0.2)' }}
            />
            <div className="space-y-2">
              <div
                className="h-4 w-full animate-pulse rounded"
                style={{ background: 'rgba(245, 158, 11, 0.1)' }}
              />
              <div
                className="h-4 w-full animate-pulse rounded"
                style={{ background: 'rgba(245, 158, 11, 0.1)' }}
              />
              <div
                className="h-4 w-3/4 animate-pulse rounded"
                style={{ background: 'rgba(245, 158, 11, 0.1)' }}
              />
            </div>
          </div>

          {/* Content section skeleton */}
          <div className="mb-6">
            <div
              className="mb-3 h-6 w-24 animate-pulse rounded"
              style={{ background: '#1a1a1a' }}
            />
            <div className="space-y-2">
              <div className="h-4 w-full animate-pulse rounded" style={{ background: '#1a1a1a' }} />
              <div className="h-4 w-full animate-pulse rounded" style={{ background: '#1a1a1a' }} />
              <div className="h-4 w-full animate-pulse rounded" style={{ background: '#1a1a1a' }} />
              <div className="h-4 w-full animate-pulse rounded" style={{ background: '#1a1a1a' }} />
              <div className="h-4 w-2/3 animate-pulse rounded" style={{ background: '#1a1a1a' }} />
            </div>
          </div>

          {/* Action buttons skeleton */}
          <div className="flex gap-3 pt-6" style={{ borderTop: '1px solid #1a1a1a' }}>
            <div className="h-10 w-28 animate-pulse rounded-lg" style={{ background: '#1a1a1a' }} />
          </div>
        </div>

        {/* Fetch info skeleton */}
        <div className="flex justify-center">
          <div className="h-4 w-40 animate-pulse rounded" style={{ background: '#1a1a1a' }} />
        </div>
      </div>
    </div>
  );
}
