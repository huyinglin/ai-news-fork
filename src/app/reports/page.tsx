/**
 * Reports Page - Redirects to /github/reports
 */

import { redirect } from 'next/navigation';

export default function ReportsPage() {
  redirect('/github/reports');
}
