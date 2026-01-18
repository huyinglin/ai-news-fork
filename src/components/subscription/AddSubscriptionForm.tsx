/**
 * Add Subscription Form Component
 * Minimalist design with shadcn/ui
 */

'use client';

import { Button, Card, Input, Select, Typography } from 'antd';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api } from '~/trpc/react';

const { Text } = Typography;

type UpdateCycle = 'DAILY' | 'WEEKLY';

export function AddSubscriptionForm() {
  const router = useRouter();
  const [repoUrl, setRepoUrl] = useState('');
  const [updateCycle, setUpdateCycle] = useState<UpdateCycle>('WEEKLY');
  const [error, setError] = useState<string | null>(null);

  const utils = api.useUtils();

  const createSubscription = api.subscription.create.useMutation({
    onSuccess: () => {
      void utils.subscription.list.invalidate();
      void utils.subscription.stats.invalidate();
      router.push('/subscriptions');
    },
    onError: (err) => {
      setError(err.message);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!repoUrl) {
      setError('请输入仓库 URL');
      return;
    }

    if (!repoUrl.match(/^https?:\/\/github\.com\/[^/]+\/[^/]+\/?$/)) {
      setError('请输入有效的 GitHub 仓库 URL（如：https://github.com/owner/repo）');
      return;
    }

    createSubscription.mutate({ repoUrl, updateCycle });
  };

  const cardTitle = (
    <div>
      <div className="text-base font-semibold">添加新订阅</div>
      <Text type="secondary" className="text-sm font-normal">
        订阅 GitHub 仓库以接收更新通知
      </Text>
    </div>
  );

  return (
    <Card title={cardTitle} variant="outlined">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-2">
          <Text strong>GitHub 仓库 URL</Text>
          <Input
            type="url"
            placeholder="https://github.com/owner/repo"
            value={repoUrl}
            onChange={(e) => setRepoUrl(e.target.value)}
            required
          />
          <p className="text-xs text-muted-foreground">输入您要追踪的 GitHub 仓库完整 URL</p>
        </div>

        <div className="space-y-2">
          <Text strong>更新频率</Text>
          <Select
            value={updateCycle}
            onChange={(v) => setUpdateCycle(v as UpdateCycle)}
            style={{ width: '100%' }}
            options={[
              { value: 'DAILY', label: '每日' },
              { value: 'WEEKLY', label: '每周' },
            ]}
          />
          <p className="text-xs text-muted-foreground">选择获取更新和生成报告的频率</p>
        </div>

        {error && (
          <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
            {error}
          </div>
        )}

        <div className="flex gap-3 pt-2">
          <Button
            type="primary"
            htmlType="submit"
            disabled={createSubscription.isPending}
            loading={createSubscription.isPending}
            className="flex-1"
          >
            {createSubscription.isPending ? '添加中...' : '添加订阅'}
          </Button>
          <Button type="default" htmlType="button" onClick={() => router.back()} className="flex-1">
            取消
          </Button>
        </div>
      </form>
    </Card>
  );
}
