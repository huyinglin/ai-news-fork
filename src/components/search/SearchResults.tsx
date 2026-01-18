/**
 * Search Results Component
 * T091: Displays list of search results
 */

'use client';

import { useState } from 'react';
import { api } from '~/trpc/react';
import { SearchBar } from './SearchBar';
import { SearchResultCard } from './SearchResultCard';

export function SearchResults() {
  const [query, setQuery] = useState('');
  const [searchEnabled, setSearchEnabled] = useState(false);

  const {
    data: results,
    isLoading,
    isError,
    error,
  } = api.search.repositories.useQuery(
    { query, limit: 20 },
    { enabled: searchEnabled && query.length > 0 }
  );

  const handleSearch = (newQuery: string) => {
    setQuery(newQuery);
    setSearchEnabled(true);
  };

  return (
    <div className="space-y-6">
      <SearchBar onSearch={handleSearch} isLoading={isLoading} />

      {isLoading && (
        <div className="flex items-center justify-center py-12">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-blue-500 border-t-transparent" />
        </div>
      )}

      {isError && (
        <div className="rounded-md bg-red-50 p-4 text-red-700">
          Error searching: {error.message}
        </div>
      )}

      {results && results.length === 0 && (
        <div className="py-12 text-center">
          <p className="text-gray-500">No repositories found for "{query}"</p>
          <p className="mt-2 text-sm text-gray-400">
            Try different keywords or check your spelling.
          </p>
        </div>
      )}

      {results && results.length > 0 && (
        <div className="space-y-4">
          <p className="text-sm text-gray-500">
            Found {results.length} repositories for "{query}"
          </p>
          <div className="space-y-3">
            {results.map((repo) => (
              <SearchResultCard
                key={repo.fullName}
                fullName={repo.fullName}
                description={repo.description}
                stars={repo.stars}
                url={repo.url}
                isSubscribed={repo.isSubscribed}
              />
            ))}
          </div>
        </div>
      )}

      {!searchEnabled && (
        <div className="py-12 text-center">
          <p className="text-gray-500">Search for GitHub repositories to subscribe</p>
          <p className="mt-2 text-sm text-gray-400">
            Enter keywords to find repositories by name, description, or topic.
          </p>
        </div>
      )}
    </div>
  );
}
