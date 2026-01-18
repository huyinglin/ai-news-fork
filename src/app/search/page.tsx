/**
 * Search Page
 * Minimalist design with shadcn/ui
 */

import { Search } from 'lucide-react';
import { redirect } from 'next/navigation';

import { SearchResults } from '~/components/search';
import { auth } from '~/server/auth';

export default async function SearchPage() {
  const session = await auth();

  if (!session) {
    redirect('/login');
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex items-center gap-3">
        <div className="flex size-10 items-center justify-center rounded-lg bg-gradient-primary shadow-md shadow-primary/20">
          <Search className="size-5 text-primary-foreground" />
        </div>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-gradient">搜索仓库</h1>
          <p className="text-sm text-muted-foreground">查找 GitHub 仓库并订阅追踪更新</p>
        </div>
      </div>

      <SearchResults />
    </div>
  );
}
