/**
 * YouTube Channels Management Page
 * Feature: 009-youtube-analysis
 */

'use client';

import { App, Select } from 'antd';
import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api } from '~/trpc/react';

// Common timezones for selection
const TIMEZONES = [
  { value: 'Asia/Shanghai', label: '中国标准时间 (UTC+8)' },
  { value: 'Asia/Tokyo', label: '日本标准时间 (UTC+9)' },
  { value: 'Asia/Singapore', label: '新加坡时间 (UTC+8)' },
  { value: 'America/New_York', label: '美国东部时间 (UTC-5)' },
  { value: 'America/Los_Angeles', label: '美国太平洋时间 (UTC-8)' },
  { value: 'Europe/London', label: '伦敦时间 (UTC+0)' },
  { value: 'UTC', label: 'UTC' },
];

export default function YouTubeChannelsPage() {
  const [channelInput, setChannelInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [isEditingSettings, setIsEditingSettings] = useState(false);
  const [syncingChannelId, setSyncingChannelId] = useState<string | null>(null);
  const { message } = App.useApp();

  // Editable settings state
  const [editSyncHour, setEditSyncHour] = useState(4);
  const [editSyncTimezone, setEditSyncTimezone] = useState('Asia/Shanghai');
  const [editAutoFetch, setEditAutoFetch] = useState(true);
  const [editAutoProcess, setEditAutoProcess] = useState(true);
  const [editMaxVideos, setEditMaxVideos] = useState(10);
  const [editMaxDuration, setEditMaxDuration] = useState(1800);
  const [editMaxVideosPerSync, setEditMaxVideosPerSync] = useState(10);

  const utils = api.useUtils();

  const { data: channels, isLoading } = api.youtube.listChannels.useQuery({
    pageSize: 50,
    isActive: true,
  });

  const { data: settings } = api.youtube.getSettings.useQuery();

  // Sync edit state with fetched settings
  useEffect(() => {
    if (settings) {
      setEditSyncHour(settings.syncHour);
      setEditSyncTimezone(settings.syncTimezone);
      setEditAutoFetch(settings.autoFetchEnabled);
      setEditAutoProcess(settings.autoProcessNewVideos);
      setEditMaxVideos(settings.maxVideosPerChannelPerDay);
      setEditMaxDuration(settings.maxVideoDuration);
      setEditMaxVideosPerSync(settings.maxVideosPerSync);
    }
  }, [settings]);

  const updateSettings = api.youtube.updateSettings.useMutation({
    onSuccess: () => {
      setSettingsError(null);
      setIsEditingSettings(false);
      void utils.youtube.getSettings.invalidate();
    },
    onError: (err) => {
      setSettingsError(err.message);
    },
  });

  const addChannel = api.youtube.addChannel.useMutation({
    onSuccess: () => {
      setChannelInput('');
      setError(null);
      void utils.youtube.listChannels.invalidate();
      void utils.youtube.getStats.invalidate();
    },
    onError: (err) => {
      setError(err.message);
    },
  });

  const removeChannel = api.youtube.removeChannel.useMutation({
    onSuccess: () => {
      void utils.youtube.listChannels.invalidate();
      void utils.youtube.getStats.invalidate();
      message.success('频道已删除');
    },
    onError: (err) => {
      message.error(`删除失败：${err.message}`);
    },
  });

  const syncChannel = api.youtube.syncChannel.useMutation({
    onSuccess: (result) => {
      setSyncingChannelId(null);
      void utils.youtube.listChannels.invalidate();
      void utils.youtube.listVideos.invalidate();
      void utils.youtube.getStats.invalidate();
      if (result.newCount > 0) {
        message.success(
          `同步完成！发现 ${result.newCount} 个新视频，共同步 ${result.syncedCount} 个视频`
        );
      } else if (result.syncedCount > 0) {
        message.info(`同步完成！共 ${result.syncedCount} 个视频，无新增`);
      } else {
        message.info('同步完成，暂无新视频');
      }
    },
    onError: (err) => {
      setSyncingChannelId(null);
      message.error(`同步失败：${err.message}`);
    },
  });

  const handleAddChannel = (e: React.FormEvent) => {
    e.preventDefault();
    if (!channelInput.trim()) return;
    addChannel.mutate({ channelIdOrUrl: channelInput.trim() });
  };

  const handleRemove = (channelId: string) => {
    const confirmed = window.confirm('确定要删除此频道吗？关联的视频也将被删除。');
    if (confirmed) {
      removeChannel.mutate({ channelId });
    }
  };

  const handleSync = (channelId: string) => {
    setSyncingChannelId(channelId);
    syncChannel.mutate({ channelId, maxVideos: settings?.maxVideosPerChannelPerDay ?? 10 });
  };

  return (
    <div
      className="youtube-theme relative min-h-[calc(100vh-4rem)]"
      style={{
        background: '#0a0a0a',
        marginLeft: '-1rem',
        marginRight: '-1rem',
        marginTop: '-1.5rem',
        marginBottom: '-1.5rem',
        paddingLeft: '1rem',
        paddingRight: '1rem',
        paddingTop: '3rem',
        paddingBottom: '3rem',
      }}
    >
      {/* Ambient glow effect */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 80% 50% at 50% -20%, rgba(239, 68, 68, 0.08), transparent)',
          zIndex: 0,
        }}
      />

      <div className="relative z-10 mx-auto max-w-4xl">
        {/* Breadcrumb */}
        <div className="mb-6 flex items-center justify-between">
          <Link href="/youtube" className="text-gray-400 hover:text-white">
            ← 返回视频列表
          </Link>
          <Link
            href="/subscriptions?type=YOUTUBE_CHANNEL"
            className="text-sm text-blue-400 hover:text-blue-300"
          >
            统一订阅管理 →
          </Link>
        </div>

        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-white">频道管理</h1>
          <p className="mt-2 text-gray-400">添加和管理 YouTube 频道</p>
        </div>

        {/* Add Channel Form */}
        <div className="mb-8 rounded-lg bg-zinc-900 p-6">
          <h2 className="mb-4 text-xl font-semibold text-white">添加频道</h2>
          <form onSubmit={handleAddChannel} className="flex gap-4">
            <input
              type="text"
              value={channelInput}
              onChange={(e) => setChannelInput(e.target.value)}
              placeholder="输入频道 URL、ID (UCxxxx) 或 Handle (@xxx)"
              className="flex-1 rounded-lg border border-zinc-700 bg-zinc-800 px-4 py-2 text-white placeholder-gray-500 focus:border-red-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={addChannel.isPending || !channelInput.trim()}
              className="rounded-lg bg-red-600 px-6 py-2 font-semibold text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {addChannel.isPending ? '添加中...' : '添加'}
            </button>
          </form>
          {error && <p className="mt-2 text-sm text-red-400">{error}</p>}
          <p className="mt-2 text-sm text-gray-500">
            支持格式：https://youtube.com/@handle, https://youtube.com/channel/UCxxxx, UCxxxx,
            @handle
          </p>
        </div>

        {/* Settings Section */}
        {settings && (
          <div className="mb-8 rounded-lg bg-zinc-900 p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-xl font-semibold text-white">定时同步设置</h2>
              {!isEditingSettings && (
                <button
                  onClick={() => setIsEditingSettings(true)}
                  className="rounded px-3 py-1 text-sm text-blue-400 transition-colors hover:bg-blue-500/20"
                >
                  编辑
                </button>
              )}
            </div>

            {isEditingSettings ? (
              /* Editable Settings Form */
              <div className="space-y-4">
                {/* Auto Fetch Toggle */}
                <div className="flex items-center justify-between">
                  <label className="text-sm text-gray-400">自动同步</label>
                  <button
                    type="button"
                    onClick={() => setEditAutoFetch(!editAutoFetch)}
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                      editAutoFetch ? 'bg-red-600' : 'bg-zinc-600'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                        editAutoFetch ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                {/* Sync Time */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="mb-1 block text-sm text-gray-400">同步时间 (小时)</label>
                    <Select
                      value={editSyncHour}
                      onChange={(val) => setEditSyncHour(val)}
                      options={[...Array(24)].map((_, hour) => ({
                        value: hour,
                        label: `${String(hour).padStart(2, '0')}:00`,
                      }))}
                      style={{ width: '100%' }}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-sm text-gray-400">时区</label>
                    <Select
                      value={editSyncTimezone}
                      onChange={(val) => setEditSyncTimezone(val)}
                      options={TIMEZONES}
                      style={{ width: '100%' }}
                    />
                  </div>
                </div>

                {/* Auto Process Toggle */}
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-white">自动分析新视频</span>
                    <p className="text-xs text-gray-500">同步后自动触发 AI 分析</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditAutoProcess(!editAutoProcess)}
                    className={`relative h-6 w-11 rounded-full transition-colors ${
                      editAutoProcess ? 'bg-red-600' : 'bg-zinc-700'
                    }`}
                  >
                    <span
                      className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white transition-transform ${
                        editAutoProcess ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* Max Videos Per Sync (only show if auto-process is enabled) */}
                {editAutoProcess && (
                  <div>
                    <label className="mb-1 block text-sm text-gray-400">
                      每次同步最大处理数 (1-50)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={editMaxVideosPerSync}
                      onChange={(e) => {
                        const count = Math.min(50, Math.max(1, Number(e.target.value) || 1));
                        setEditMaxVideosPerSync(count);
                      }}
                      className="w-full rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-white focus:border-red-500 focus:outline-none"
                    />
                    <p className="mt-1 text-xs text-gray-500">
                      限制每次定时同步后自动分析的视频数量
                    </p>
                  </div>
                )}

                {/* Max Videos Per Channel */}
                <div>
                  <label className="mb-1 block text-sm text-gray-400">
                    每频道每日最大视频数 (1-50)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={editMaxVideos}
                    onChange={(e) => {
                      const count = Math.min(50, Math.max(1, Number(e.target.value) || 1));
                      setEditMaxVideos(count);
                    }}
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-white focus:border-red-500 focus:outline-none"
                  />
                </div>

                {/* Max Video Duration */}
                <div>
                  <label className="mb-1 block text-sm text-gray-400">
                    最大视频时长 (分钟, 1-720)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={720}
                    value={Math.floor(editMaxDuration / 60)}
                    onChange={(e) => {
                      const minutes = Math.min(720, Math.max(1, Number(e.target.value) || 1));
                      setEditMaxDuration(minutes * 60);
                    }}
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-white focus:border-red-500 focus:outline-none"
                  />
                  {editMaxDuration > 7200 && (
                    <p className="mt-1 text-xs text-amber-400">
                      ⚠️ 超过 2 小时的视频将自动分段处理以优化性能
                    </p>
                  )}
                </div>

                {settingsError && <p className="text-sm text-red-400">{settingsError}</p>}

                {/* Action Buttons */}
                <div className="flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setIsEditingSettings(false);
                      setSettingsError(null);
                      // Reset to original values
                      if (settings) {
                        setEditSyncHour(settings.syncHour);
                        setEditSyncTimezone(settings.syncTimezone);
                        setEditAutoFetch(settings.autoFetchEnabled);
                        setEditAutoProcess(settings.autoProcessNewVideos);
                        setEditMaxVideos(settings.maxVideosPerChannelPerDay);
                        setEditMaxDuration(settings.maxVideoDuration);
                        setEditMaxVideosPerSync(settings.maxVideosPerSync);
                      }
                    }}
                    className="rounded-lg px-4 py-2 text-gray-400 transition-colors hover:bg-zinc-800"
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      updateSettings.mutate({
                        autoFetchEnabled: editAutoFetch,
                        autoProcessNewVideos: editAutoProcess,
                        syncHour: editSyncHour,
                        syncTimezone: editSyncTimezone,
                        maxVideosPerChannelPerDay: editMaxVideos,
                        maxVideoDuration: editMaxDuration,
                        maxVideosPerSync: editMaxVideosPerSync,
                      });
                    }}
                    disabled={updateSettings.isPending}
                    className="rounded-lg bg-red-600 px-4 py-2 font-semibold text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {updateSettings.isPending ? '保存中...' : '保存设置'}
                  </button>
                </div>
              </div>
            ) : (
              /* Read-only Settings Display */
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <span className="text-gray-400">自动同步：</span>
                  <span
                    className={`ml-2 ${settings.autoFetchEnabled ? 'text-green-400' : 'text-gray-500'}`}
                  >
                    {settings.autoFetchEnabled ? '已启用' : '已禁用'}
                  </span>
                </div>
                <div>
                  <span className="text-gray-400">同步时间：</span>
                  <span className="ml-2 text-white">
                    {String(settings.syncHour).padStart(2, '0')}:00 ({settings.syncTimezone})
                  </span>
                </div>
                <div>
                  <span className="text-gray-400">自动分析新视频：</span>
                  <span
                    className={`ml-2 ${settings.autoProcessNewVideos ? 'text-green-400' : 'text-gray-500'}`}
                  >
                    {settings.autoProcessNewVideos
                      ? `已启用 (最多 ${settings.maxVideosPerSync} 个/次)`
                      : '已禁用'}
                  </span>
                </div>
                <div>
                  <span className="text-gray-400">每频道最大视频数：</span>
                  <span className="ml-2 text-white">{settings.maxVideosPerChannelPerDay}/天</span>
                </div>
                <div>
                  <span className="text-gray-400">最大视频时长：</span>
                  <span className="ml-2 text-white">
                    {Math.floor(settings.maxVideoDuration / 60)} 分钟
                  </span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Channel List */}
        <div className="rounded-lg bg-zinc-900 p-6">
          <h2 className="mb-4 text-xl font-semibold text-white">
            已添加频道 ({channels?.items.length ?? 0})
          </h2>

          {isLoading ? (
            <div className="space-y-4">
              {[...Array(3)].map((_, i) => (
                <div key={i} className="h-20 animate-pulse rounded-lg bg-zinc-800" />
              ))}
            </div>
          ) : channels?.items.length === 0 ? (
            <div className="py-8 text-center text-gray-500">暂未添加任何频道</div>
          ) : (
            <div className="space-y-4">
              {channels?.items.map((channel) => (
                <div
                  key={channel.id}
                  className="flex items-center justify-between rounded-lg bg-zinc-800 p-4"
                >
                  <div className="flex items-center gap-4">
                    {channel.thumbnailUrl ? (
                      <Image
                        src={channel.thumbnailUrl}
                        alt={channel.channelName}
                        width={48}
                        height={48}
                        className="h-12 w-12 rounded-full"
                        unoptimized
                      />
                    ) : (
                      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-zinc-700 text-xl">
                        📺
                      </div>
                    )}
                    <div>
                      <a
                        href={channel.channelUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold text-white hover:text-red-400"
                      >
                        {channel.channelName}
                      </a>
                      <div className="flex gap-4 text-sm text-gray-400">
                        {channel.subscriberCount && (
                          <span>{channel.subscriberCount.toLocaleString()} 订阅</span>
                        )}
                        {channel.videoCount && (
                          <span>{channel.videoCount.toLocaleString()} 视频</span>
                        )}
                        {channel.lastSyncAt && (
                          <span>
                            上次同步: {new Date(channel.lastSyncAt).toLocaleString('zh-CN')}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleSync(channel.id)}
                      disabled={syncingChannelId === channel.id}
                      className="rounded px-3 py-1 text-sm text-blue-400 transition-colors hover:bg-blue-500/20 disabled:opacity-50"
                    >
                      {syncingChannelId === channel.id ? '同步中...' : '同步视频'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemove(channel.id)}
                      disabled={removeChannel.isPending}
                      className="rounded px-3 py-1 text-sm text-red-400 transition-colors hover:bg-red-500/20 disabled:opacity-50"
                    >
                      {removeChannel.isPending ? '删除中...' : '删除'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
