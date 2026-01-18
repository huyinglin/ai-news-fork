/**
 * Subscription Detail Page
 * Minimalist design with shadcn/ui
 */

import { notFound, redirect } from 'next/navigation';

import { SubscriptionDetail } from '~/components/subscription/SubscriptionDetail';
import { auth } from '~/server/auth';

interface SubscriptionDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function SubscriptionDetailPage({ params }: SubscriptionDetailPageProps) {
  const session = await auth();

  if (!session) {
    redirect('/login');
  }

  const { id } = await params;

  if (!id) {
    notFound();
  }

  return (
    <div className="mx-auto max-w-4xl">
      <SubscriptionDetail id={id} />
    </div>
  );
}
