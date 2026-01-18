/**
 * Trending Page - Redirects to /github/trending
 */

import { redirect } from 'next/navigation';

export default function TrendingPage() {
  redirect('/github/trending');
}
