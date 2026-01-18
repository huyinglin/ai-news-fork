/**
 * Report Detail Page - Redirects to /github/reports/[id]
 */

import { redirect } from 'next/navigation';

interface ReportDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function ReportDetailPage({ params }: ReportDetailPageProps) {
  const { id } = await params;
  redirect(`/github/reports/${id}`);
}
