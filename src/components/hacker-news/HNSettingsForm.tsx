/**
 * HN Settings Form Component
 * Uses Ant Design Card and Radio components
 */

'use client';

import { Alert, Card, Radio, Skeleton, Space, Typography } from 'antd';
import { Check, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { api } from '~/trpc/react';

const { Text } = Typography;

const frequencyOptions = [
  { value: 'DAILY', label: '每天', description: '每天凌晨 2:00 UTC 抓取' },
  { value: 'EVERY_8H', label: '每 8 小时', description: '每天抓取 3 次' },
  { value: 'EVERY_4H', label: '每 4 小时', description: '每天抓取 6 次' },
] as const;

export function HNSettingsForm() {
  const [showSuccess, setShowSuccess] = useState(false);

  const settings = api.hackerNews.getSettings.useQuery(undefined, {
    retry: false,
  });

  const updateSettings = api.hackerNews.updateSettings.useMutation({
    onSuccess: () => {
      void settings.refetch();
      setShowSuccess(true);
      setTimeout(() => setShowSuccess(false), 3000);
    },
  });

  if (settings.error?.data?.code === 'FORBIDDEN') {
    return null;
  }

  if (settings.isLoading) {
    return (
      <Card
        title={
          <div>
            <Skeleton.Input active size="small" style={{ width: 192, height: 24 }} />
            <Skeleton.Input active size="small" style={{ width: 256, height: 16, marginTop: 4 }} />
          </div>
        }
      >
        <Skeleton active paragraph={{ rows: 3 }} />
      </Card>
    );
  }

  if (settings.error) {
    return null;
  }

  const currentFrequency = settings.data?.fetchFrequency ?? 'DAILY';

  const handleFrequencyChange = (frequency: 'DAILY' | 'EVERY_4H' | 'EVERY_8H') => {
    if (frequency !== currentFrequency) {
      updateSettings.mutate({ fetchFrequency: frequency });
    }
  };

  const cardTitle = (
    <div>
      <div className="text-base font-semibold">Hacker News 抓取设置</div>
      <Text type="secondary" className="text-sm font-normal">
        配置热点新闻的自动抓取频率
      </Text>
    </div>
  );

  return (
    <Card title={cardTitle}>
      <Space orientation="vertical" size="large" className="w-full">
        <div>
          <Text strong className="mb-3 block">
            抓取频率
          </Text>
          <Radio.Group
            value={currentFrequency}
            onChange={(e) => handleFrequencyChange(e.target.value)}
            disabled={updateSettings.isPending}
            className="w-full"
          >
            <Space orientation="vertical" className="w-full">
              {frequencyOptions.map((option) => (
                <Radio
                  key={option.value}
                  value={option.value}
                  className="w-full rounded-lg border border-stone-700 p-4 hover:border-primary/50"
                  style={{
                    background:
                      currentFrequency === option.value ? 'rgba(245, 158, 11, 0.05)' : undefined,
                    borderColor:
                      currentFrequency === option.value ? 'var(--ant-color-primary)' : undefined,
                  }}
                >
                  <div>
                    <Text strong>{option.label}</Text>
                    <Text type="secondary" className="block text-xs">
                      {option.description}
                    </Text>
                  </div>
                </Radio>
              ))}
            </Space>
          </Radio.Group>
        </div>

        <div className="space-y-2 rounded-lg bg-stone-800/50 p-4">
          <div className="flex justify-between text-sm">
            <Text type="secondary">上次抓取</Text>
            <Text strong>
              {settings.data?.lastFetchedAt
                ? new Date(settings.data.lastFetchedAt).toLocaleString('zh-CN')
                : '暂无记录'}
            </Text>
          </div>
          <div className="flex justify-between text-sm">
            <Text type="secondary">下次计划</Text>
            <Text strong>
              {settings.data?.nextScheduledAt
                ? new Date(settings.data.nextScheduledAt).toLocaleString('zh-CN')
                : '未知'}
            </Text>
          </div>
        </div>

        {showSuccess && (
          <Alert type="success" showIcon icon={<Check className="size-4" />} title="设置已保存" />
        )}

        {updateSettings.error && (
          <Alert type="error" title={`保存失败: ${updateSettings.error.message}`} />
        )}

        {updateSettings.isPending && (
          <div className="flex items-center gap-2 text-sm">
            <Loader2 className="size-4 animate-spin" />
            <Text type="secondary">正在保存...</Text>
          </div>
        )}
      </Space>
    </Card>
  );
}
