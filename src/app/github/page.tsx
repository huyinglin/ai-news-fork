/**
 * GitHub Root Page - Redirects to Reports
 */

import { redirect } from 'next/navigation';

export default function GitHubPage() {
  redirect('/github/reports');
}
