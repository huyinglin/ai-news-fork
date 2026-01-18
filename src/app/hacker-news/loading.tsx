/**
 * Hacker News List Loading State
 * Feature: 005-hackernews-aggregator
 * R20: Loading skeleton for list page
 */

function NewsCardSkeleton() {
  return (
    <div className="rounded-lg border bg-white p-4 shadow-sm">
      {/* Title skeleton */}
      <div className="mb-3 h-5 w-3/4 animate-pulse rounded bg-gray-200" />

      {/* Summary skeleton - 2 lines */}
      <div className="mb-2 h-4 w-full animate-pulse rounded bg-gray-200" />
      <div className="mb-4 h-4 w-2/3 animate-pulse rounded bg-gray-200" />

      {/* Meta info skeleton */}
      <div className="flex items-center gap-4">
        <div className="h-4 w-16 animate-pulse rounded bg-gray-200" />
        <div className="h-4 w-20 animate-pulse rounded bg-gray-200" />
        <div className="h-4 w-24 animate-pulse rounded bg-gray-200" />
      </div>
    </div>
  );
}

export default function HackerNewsLoading() {
  return (
    <div className="container mx-auto max-w-4xl px-4 py-8">
      {/* Header skeleton */}
      <div className="mb-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 animate-pulse rounded-lg bg-gray-200" />
            <div>
              <div className="mb-1 h-6 w-32 animate-pulse rounded bg-gray-200" />
              <div className="h-4 w-48 animate-pulse rounded bg-gray-200" />
            </div>
          </div>
          <div className="h-10 w-24 animate-pulse rounded-lg bg-gray-200" />
        </div>
      </div>

      {/* Fetch status skeleton */}
      <div className="mb-4 h-12 animate-pulse rounded-lg bg-gray-100" />

      {/* Search bar skeleton */}
      <div className="mb-4 h-12 animate-pulse rounded-lg bg-gray-100" />

      {/* Stats skeleton */}
      <div className="mb-6 flex gap-4">
        <div className="h-5 w-20 animate-pulse rounded bg-gray-200" />
        <div className="h-5 w-24 animate-pulse rounded bg-gray-200" />
        <div className="h-5 w-32 animate-pulse rounded bg-gray-200" />
      </div>

      {/* Card skeletons */}
      <div className="space-y-4">
        {[1, 2, 3, 4, 5].map((i) => (
          <NewsCardSkeleton key={i} />
        ))}
      </div>
    </div>
  );
}
