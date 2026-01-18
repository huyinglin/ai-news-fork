/**
 * Add Subscription Page
 * Minimalist design with shadcn/ui
 */

import { Button } from 'antd';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AddSubscriptionForm } from '~/components/subscription';
import { auth } from '~/server/auth';

export default async function NewSubscriptionPage() {
  const session = await auth();

  if (!session?.user) {
    redirect('/login');
  }

  return (
    <div className="mx-auto max-w-lg space-y-6">
      {/* Back Link */}
      <Link href="/subscriptions">
        <Button type="text" size="small" className="gap-1" icon={<ArrowLeft className="size-4" />}>
          返回订阅列表
        </Button>
      </Link>

      <AddSubscriptionForm />
    </div>
  );
}
