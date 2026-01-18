/**
 * Settings Form Component for Twitter
 * SignalRank Dark Theme
 */

'use client';

import { Clock, FileText, Languages, Save, Users } from 'lucide-react';
import { useEffect, useState } from 'react';

import { api } from '~/trpc/react';

export function SettingsForm() {
  const { data: settings, isLoading } = api.twitter.getSettings.useQuery();
  const utils = api.useUtils();

  const [formData, setFormData] = useState({
    targetUsername: '',
    maxFollowings: 50,
    tweetsPerUser: 5,
    syncEnabled: false,
    syncHour: 8,
    syncMinute: 0,
    enableTranslation: true,
  });

  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (settings) {
      setFormData({
        targetUsername: settings.targetUsername ?? '',
        maxFollowings: settings.maxFollowings,
        tweetsPerUser: settings.tweetsPerUser,
        syncEnabled: settings.syncEnabled,
        syncHour: settings.syncHour,
        syncMinute: settings.syncMinute,
        enableTranslation: settings.enableTranslation,
      });
    }
  }, [settings]);

  const updateSettings = api.twitter.updateSettings.useMutation({
    onSuccess: () => {
      setIsSaving(false);
      setSaveMessage({ type: 'success', text: '设置已保存' });
      void utils.twitter.getSettings.invalidate();
      setTimeout(() => setSaveMessage(null), 3000);
    },
    onError: (error) => {
      setIsSaving(false);
      setSaveMessage({ type: 'error', text: error.message });
    },
  });

  const handleSave = () => {
    setIsSaving(true);
    updateSettings.mutate({
      targetUsername: formData.targetUsername || null,
      maxFollowings: formData.maxFollowings,
      tweetsPerUser: formData.tweetsPerUser,
      syncEnabled: formData.syncEnabled,
      syncHour: formData.syncHour,
      syncMinute: formData.syncMinute,
      enableTranslation: formData.enableTranslation,
    });
  };

  if (isLoading) {
    return (
      <div className="animate-pulse space-y-6">
        {[1, 2, 3].map((i) => (
          <div key={i} className="space-y-2">
            <div className="h-4 w-24 rounded" style={{ background: '#27272a' }} />
            <div className="h-10 w-full rounded-lg" style={{ background: '#1a1a1a' }} />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Target Username */}
      <div className="space-y-3">
        <label className="flex items-center gap-2 text-sm font-medium" style={{ color: '#fafafa' }}>
          <Users className="size-4" style={{ color: '#1DA1F2' }} />
          目标 Twitter 用户名
        </label>
        <p className="text-sm" style={{ color: '#71717a' }}>
          输入要抓取关注列表的 Twitter 用户名（不包含 @）
        </p>
        <div className="relative">
          <span
            className="absolute left-4 top-1/2 -translate-y-1/2 text-sm"
            style={{ color: '#52525b' }}
          >
            @
          </span>
          <input
            type="text"
            value={formData.targetUsername}
            onChange={(e) => setFormData({ ...formData, targetUsername: e.target.value })}
            placeholder="username"
            className="w-full rounded-xl py-3 pl-8 pr-4 text-sm outline-none transition-all"
            style={{
              background: '#111111',
              border: '1px solid #27272a',
              color: '#fafafa',
            }}
            onFocus={(e) => {
              e.currentTarget.style.borderColor = 'rgba(29, 161, 242, 0.5)';
              e.currentTarget.style.boxShadow = '0 0 0 3px rgba(29, 161, 242, 0.1)';
            }}
            onBlur={(e) => {
              e.currentTarget.style.borderColor = '#27272a';
              e.currentTarget.style.boxShadow = 'none';
            }}
          />
        </div>
      </div>

      {/* Fetch Limits */}
      <div className="grid gap-6 sm:grid-cols-2">
        <div className="space-y-3">
          <label
            className="flex items-center gap-2 text-sm font-medium"
            style={{ color: '#fafafa' }}
          >
            <Users className="size-4" style={{ color: '#1DA1F2' }} />
            最大关注数
          </label>
          <p className="text-sm" style={{ color: '#71717a' }}>
            每次抓取最多获取多少个关注用户
          </p>
          <input
            type="number"
            value={formData.maxFollowings}
            onChange={(e) =>
              setFormData({ ...formData, maxFollowings: parseInt(e.target.value, 10) || 50 })
            }
            min={1}
            max={100}
            className="w-full rounded-xl px-4 py-3 text-sm outline-none transition-all"
            style={{
              background: '#111111',
              border: '1px solid #27272a',
              color: '#fafafa',
            }}
            onFocus={(e) => {
              e.currentTarget.style.borderColor = 'rgba(29, 161, 242, 0.5)';
            }}
            onBlur={(e) => {
              e.currentTarget.style.borderColor = '#27272a';
            }}
          />
        </div>

        <div className="space-y-3">
          <label
            className="flex items-center gap-2 text-sm font-medium"
            style={{ color: '#fafafa' }}
          >
            <FileText className="size-4" style={{ color: '#1DA1F2' }} />
            每用户推文数
          </label>
          <p className="text-sm" style={{ color: '#71717a' }}>
            每个用户获取多少条最新推文
          </p>
          <input
            type="number"
            value={formData.tweetsPerUser}
            onChange={(e) =>
              setFormData({ ...formData, tweetsPerUser: parseInt(e.target.value, 10) || 5 })
            }
            min={1}
            max={20}
            className="w-full rounded-xl px-4 py-3 text-sm outline-none transition-all"
            style={{
              background: '#111111',
              border: '1px solid #27272a',
              color: '#fafafa',
            }}
            onFocus={(e) => {
              e.currentTarget.style.borderColor = 'rgba(29, 161, 242, 0.5)';
            }}
            onBlur={(e) => {
              e.currentTarget.style.borderColor = '#27272a';
            }}
          />
        </div>
      </div>

      {/* Translation Toggle */}
      <div className="space-y-3">
        <label className="flex items-center gap-2 text-sm font-medium" style={{ color: '#fafafa' }}>
          <Languages className="size-4" style={{ color: '#1DA1F2' }} />
          自动翻译
        </label>
        <div className="flex items-center gap-3">
          <button
            onClick={() =>
              setFormData({ ...formData, enableTranslation: !formData.enableTranslation })
            }
            className="relative h-6 w-11 rounded-full transition-colors"
            style={{
              background: formData.enableTranslation ? '#1DA1F2' : '#27272a',
            }}
          >
            <span
              className="absolute top-0.5 size-5 rounded-full bg-white shadow-sm transition-transform"
              style={{
                left: formData.enableTranslation ? 'calc(100% - 22px)' : '2px',
              }}
            />
          </button>
          <span className="text-sm" style={{ color: '#a1a1aa' }}>
            {formData.enableTranslation ? '已启用 - 自动翻译推文为中文' : '已禁用'}
          </span>
        </div>
      </div>

      {/* Schedule Settings */}
      <div className="space-y-3">
        <label className="flex items-center gap-2 text-sm font-medium" style={{ color: '#fafafa' }}>
          <Clock className="size-4" style={{ color: '#1DA1F2' }} />
          定时抓取
        </label>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setFormData({ ...formData, syncEnabled: !formData.syncEnabled })}
            className="relative h-6 w-11 rounded-full transition-colors"
            style={{
              background: formData.syncEnabled ? '#1DA1F2' : '#27272a',
            }}
          >
            <span
              className="absolute top-0.5 size-5 rounded-full bg-white shadow-sm transition-transform"
              style={{
                left: formData.syncEnabled ? 'calc(100% - 22px)' : '2px',
              }}
            />
          </button>
          <span className="text-sm" style={{ color: '#a1a1aa' }}>
            {formData.syncEnabled ? '已启用' : '已禁用'}
          </span>
        </div>

        {formData.syncEnabled && (
          <div className="mt-4 flex items-center gap-3">
            <span className="text-sm" style={{ color: '#71717a' }}>
              每天
            </span>
            <input
              type="number"
              value={formData.syncHour}
              onChange={(e) =>
                setFormData({ ...formData, syncHour: parseInt(e.target.value, 10) || 0 })
              }
              min={0}
              max={23}
              className="w-16 rounded-lg px-3 py-2 text-center text-sm outline-none"
              style={{
                background: '#111111',
                border: '1px solid #27272a',
                color: '#fafafa',
              }}
            />
            <span className="text-sm" style={{ color: '#71717a' }}>
              :
            </span>
            <input
              type="number"
              value={formData.syncMinute}
              onChange={(e) =>
                setFormData({ ...formData, syncMinute: parseInt(e.target.value, 10) || 0 })
              }
              min={0}
              max={59}
              className="w-16 rounded-lg px-3 py-2 text-center text-sm outline-none"
              style={{
                background: '#111111',
                border: '1px solid #27272a',
                color: '#fafafa',
              }}
            />
            <span className="text-sm" style={{ color: '#71717a' }}>
              自动抓取
            </span>
          </div>
        )}

        {settings?.nextScheduledAt && formData.syncEnabled && (
          <p className="mt-2 text-sm" style={{ color: '#52525b' }}>
            下次抓取时间:{' '}
            {new Date(settings.nextScheduledAt).toLocaleString('zh-CN', {
              month: 'long',
              day: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            })}
          </p>
        )}
      </div>

      {/* Save Button */}
      <div className="flex items-center gap-4 pt-4">
        <button
          onClick={handleSave}
          disabled={isSaving}
          className="inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-medium transition-all disabled:cursor-not-allowed disabled:opacity-50"
          style={{
            background: 'linear-gradient(135deg, #1DA1F2 0%, #0d8ecf 100%)',
            color: '#fff',
          }}
          onMouseEnter={(e) => {
            if (!isSaving) {
              e.currentTarget.style.boxShadow = '0 4px 20px rgba(29, 161, 242, 0.3)';
            }
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.boxShadow = 'none';
          }}
        >
          <Save className="size-4" />
          {isSaving ? '保存中...' : '保存设置'}
        </button>

        {saveMessage && (
          <span
            className="text-sm"
            style={{
              color: saveMessage.type === 'success' ? '#22c55e' : '#ef4444',
            }}
          >
            {saveMessage.text}
          </span>
        )}
      </div>
    </div>
  );
}
