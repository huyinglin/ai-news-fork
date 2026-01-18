/**
 * RSS Page Loading State
 */

export default function RssLoading() {
  return (
    <div
      className="min-h-[calc(100vh-4rem)]"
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
      <div className="mx-auto max-w-4xl space-y-8">
        {/* Header skeleton */}
        <div className="space-y-4">
          <div className="h-6 w-24 animate-pulse rounded" style={{ background: '#1a1a1a' }} />
          <div className="h-12 w-48 animate-pulse rounded" style={{ background: '#1a1a1a' }} />
          <div className="h-4 w-64 animate-pulse rounded" style={{ background: '#1a1a1a' }} />
        </div>

        {/* Filter skeleton */}
        <div className="flex gap-2">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-8 w-20 animate-pulse rounded-full"
              style={{ background: '#1a1a1a' }}
            />
          ))}
        </div>

        {/* List skeleton */}
        <div className="space-y-3">
          {[1, 2, 3, 4, 5].map((i) => (
            <div
              key={i}
              className="animate-pulse rounded-xl p-5"
              style={{ background: '#111111', border: '1px solid #1a1a1a' }}
            >
              <div className="space-y-3">
                <div className="h-5 w-4/5 rounded" style={{ background: '#1a1a1a' }} />
                <div className="h-3 w-24 rounded" style={{ background: '#1a1a1a' }} />
                <div className="h-4 w-full rounded" style={{ background: '#1a1a1a' }} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
