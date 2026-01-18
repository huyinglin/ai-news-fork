/**
 * Hacker News Detail Loading State
 * Feature: 005-hackernews-aggregator
 * R20: Loading skeleton for detail page
 */

export default function HackerNewsDetailLoading() {
  return (
    <div className="container mx-auto max-w-4xl px-4 py-8">
      {/* Back button skeleton */}
      <div className="mb-6 h-5 w-20 animate-pulse rounded bg-gray-200" />

      {/* Main card skeleton */}
      <div className="overflow-hidden rounded-lg border bg-white shadow-sm">
        <div className="p-6">
          {/* Rank badge skeleton */}
          <div className="mb-2 h-6 w-20 animate-pulse rounded-full bg-gray-200" />

          {/* Title skeleton */}
          <div className="mb-3 h-8 w-4/5 animate-pulse rounded bg-gray-200" />

          {/* Meta info skeleton */}
          <div className="mb-6 flex flex-wrap gap-4">
            <div className="h-5 w-20 animate-pulse rounded bg-gray-200" />
            <div className="h-5 w-24 animate-pulse rounded bg-gray-200" />
            <div className="h-5 w-16 animate-pulse rounded bg-gray-200" />
            <div className="h-5 w-20 animate-pulse rounded bg-gray-200" />
          </div>

          {/* Summary section skeleton */}
          <div className="mb-6 rounded-lg bg-blue-50 p-4">
            <div className="mb-2 h-4 w-16 animate-pulse rounded bg-blue-200" />
            <div className="space-y-2">
              <div className="h-4 w-full animate-pulse rounded bg-blue-100" />
              <div className="h-4 w-full animate-pulse rounded bg-blue-100" />
              <div className="h-4 w-3/4 animate-pulse rounded bg-blue-100" />
            </div>
          </div>

          {/* Content section skeleton */}
          <div className="mb-6">
            <div className="mb-3 h-6 w-24 animate-pulse rounded bg-gray-200" />
            <div className="space-y-2">
              <div className="h-4 w-full animate-pulse rounded bg-gray-200" />
              <div className="h-4 w-full animate-pulse rounded bg-gray-200" />
              <div className="h-4 w-full animate-pulse rounded bg-gray-200" />
              <div className="h-4 w-full animate-pulse rounded bg-gray-200" />
              <div className="h-4 w-2/3 animate-pulse rounded bg-gray-200" />
            </div>
          </div>

          {/* Action buttons skeleton */}
          <div className="flex gap-3 border-t pt-6">
            <div className="h-10 w-28 animate-pulse rounded-md bg-gray-200" />
            <div className="h-10 w-32 animate-pulse rounded-md bg-gray-200" />
          </div>
        </div>
      </div>

      {/* Fetch info skeleton */}
      <div className="mt-6 flex justify-center">
        <div className="h-4 w-40 animate-pulse rounded bg-gray-200" />
      </div>
    </div>
  );
}
