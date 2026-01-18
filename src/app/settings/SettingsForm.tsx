/**
 * Settings Form Component
 * Minimalist design with shadcn/ui
 */

'use client';

import { Button, Card, Radio, Space, Typography } from 'antd';
import { Check } from 'lucide-react';
import { useState } from 'react';
import { api } from '~/trpc/react';

const { Text } = Typography;

type NotifyPreference = 'SITE_ONLY' | 'EMAIL_ONLY' | 'BOTH' | 'NONE';

interface SettingsFormProps {
  userEmail: string;
  userName: string;
}

const notifyOptions = [
  {
    value: 'BOTH' as const,
    label: '邮件和站内通知',
    description: '同时通过邮件和应用内接收通知',
  },
  {
    value: 'EMAIL_ONLY' as const,
    label: '仅邮件通知',
    description: '只接收邮件通知',
  },
  {
    value: 'SITE_ONLY' as const,
    label: '仅站内通知',
    description: '只接收应用内通知',
  },
  {
    value: 'NONE' as const,
    label: '关闭通知',
    description: '不接收任何通知',
  },
];

export function SettingsForm({ userEmail, userName }: SettingsFormProps) {
  const [notifyPref, setNotifyPref] = useState<NotifyPreference>('BOTH');
  const [saved, setSaved] = useState(false);

  const updateSettings = api.auth.updateSettings.useMutation({
    onSuccess: () => {
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings.mutate({ notifyPref });
  };

  const accountTitle = (
    <div>
      <div className="text-base font-semibold">账户信息</div>
      <Text type="secondary" className="text-sm font-normal">
        您的账户基本信息
      </Text>
    </div>
  );

  const notifyTitle = (
    <div>
      <div className="text-base font-semibold">通知偏好</div>
      <Text type="secondary" className="text-sm font-normal">
        选择接收通知的方式
      </Text>
    </div>
  );

  return (
    <div className="space-y-6">
      <Card title={accountTitle} variant="outlined">
        <div className="space-y-4">
          <div className="space-y-1">
            <Text type="secondary">邮箱</Text>
            <p className="font-medium">{userEmail}</p>
          </div>
          <div className="space-y-1">
            <Text type="secondary">用户名</Text>
            <p className="font-medium">{userName || '未设置'}</p>
          </div>
        </div>
      </Card>

      <Card title={notifyTitle} variant="outlined">
        <form onSubmit={handleSubmit} className="space-y-4">
          <Radio.Group
            value={notifyPref}
            onChange={(e) => setNotifyPref(e.target.value)}
            className="w-full"
          >
            <Space orientation="vertical" className="w-full">
              {notifyOptions.map((option) => (
                <Radio
                  key={option.value}
                  value={option.value}
                  className="w-full rounded-lg border p-4 transition-colors hover:bg-gray-50 [&.ant-radio-wrapper-checked]:border-primary [&.ant-radio-wrapper-checked]:bg-primary/5"
                >
                  <div className="ml-2">
                    <p className="font-medium">{option.label}</p>
                    <Text type="secondary" className="text-sm">
                      {option.description}
                    </Text>
                  </div>
                </Radio>
              ))}
            </Space>
          </Radio.Group>

          <div className="flex items-center gap-4 pt-2">
            <Button
              type="primary"
              htmlType="submit"
              disabled={updateSettings.isPending}
              loading={updateSettings.isPending}
            >
              {updateSettings.isPending ? '保存中...' : '保存设置'}
            </Button>
            {saved && (
              <span className="flex items-center gap-1 text-sm text-green-600">
                <Check className="size-4" />
                设置已保存
              </span>
            )}
          </div>
        </form>
      </Card>
    </div>
  );
}
