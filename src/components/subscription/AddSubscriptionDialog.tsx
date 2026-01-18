/**
 * Add Subscription Dialog Component
 * SignalRank Dark Theme
 */

'use client';

import { Loader2, Plus, X } from 'lucide-react';
import { useState } from 'react';

import { api } from '~/trpc/react';

type UpdateCycle = 'DAILY' | 'WEEKLY';

export function AddSubscriptionDialog() {
  const [open, setOpen] = useState(false);
  const [repoUrl, setRepoUrl] = useState('');
  const [updateCycle, setUpdateCycle] = useState<UpdateCycle>('WEEKLY');
  const [error, setError] = useState<string | null>(null);

  const utils = api.useUtils();

  const createSubscription = api.subscription.create.useMutation({
    onSuccess: () => {
      void utils.subscription.list.invalidate();
      void utils.subscription.stats.invalidate();
      setOpen(false);
      resetForm();
    },
    onError: (err) => {
      setError(err.message);
    },
  });

  const resetForm = () => {
    setRepoUrl('');
    setUpdateCycle('WEEKLY');
    setError(null);
  };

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

  const handleOpenChange = (newOpen: boolean) => {
    setOpen(newOpen);
    if (!newOpen) {
      resetForm();
    }
  };

  return (
    <>
      {/* Trigger Button */}
      <button
        onClick={() => setOpen(true)}
        className="flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium transition-all"
        style={{
          background: 'linear-gradient(135deg, #3b82f6 0%, #2563eb 100%)',
          color: '#fafafa',
          boxShadow: '0 0 20px rgba(59, 130, 246, 0.3)',
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.boxShadow = '0 0 30px rgba(59, 130, 246, 0.5)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.boxShadow = '0 0 20px rgba(59, 130, 246, 0.3)';
        }}
      >
        <Plus className="size-4" />
        添加订阅
      </button>

      {/* Dialog */}
      {open && (
        <>
          {/* Backdrop */}
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            style={{ background: 'rgba(0, 0, 0, 0.8)' }}
            onClick={() => handleOpenChange(false)}
          >
            {/* Dialog Content */}
            <div
              className="w-full max-w-md rounded-xl p-6"
              style={{
                background: '#111111',
                border: '1px solid #27272a',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="mb-6 flex items-start justify-between">
                <div>
                  <h2 className="text-xl font-semibold" style={{ color: '#fafafa' }}>
                    添加新订阅
                  </h2>
                  <p className="mt-1 text-sm" style={{ color: '#71717a' }}>
                    订阅 GitHub 仓库以接收更新通知
                  </p>
                </div>
                <button
                  onClick={() => handleOpenChange(false)}
                  className="rounded-lg p-1 transition-colors"
                  style={{ color: '#52525b' }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = '#1a1a1a';
                    e.currentTarget.style.color = '#a1a1aa';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = 'transparent';
                    e.currentTarget.style.color = '#52525b';
                  }}
                >
                  <X className="size-5" />
                </button>
              </div>

              {/* Form */}
              <form onSubmit={handleSubmit} className="space-y-5">
                {/* Repo URL */}
                <div className="space-y-2">
                  <label
                    htmlFor="repoUrl"
                    className="text-sm font-medium"
                    style={{ color: '#a1a1aa' }}
                  >
                    GitHub 仓库 URL
                  </label>
                  <input
                    id="repoUrl"
                    type="url"
                    placeholder="https://github.com/owner/repo"
                    value={repoUrl}
                    onChange={(e) => setRepoUrl(e.target.value)}
                    required
                    className="w-full rounded-lg px-4 py-3 text-sm transition-all focus:outline-none"
                    style={{
                      background: '#0a0a0a',
                      border: '1px solid #27272a',
                      color: '#fafafa',
                    }}
                    onFocus={(e) => {
                      e.currentTarget.style.borderColor = '#3b82f6';
                      e.currentTarget.style.boxShadow = '0 0 0 2px rgba(59, 130, 246, 0.2)';
                    }}
                    onBlur={(e) => {
                      e.currentTarget.style.borderColor = '#27272a';
                      e.currentTarget.style.boxShadow = 'none';
                    }}
                  />
                  <p className="text-xs" style={{ color: '#52525b' }}>
                    输入您要追踪的 GitHub 仓库完整 URL
                  </p>
                </div>

                {/* Update Cycle */}
                <div className="space-y-2">
                  <label className="text-sm font-medium" style={{ color: '#a1a1aa' }}>
                    更新频率
                  </label>
                  <div className="flex gap-2">
                    {(['DAILY', 'WEEKLY'] as const).map((cycle) => (
                      <button
                        key={cycle}
                        type="button"
                        onClick={() => setUpdateCycle(cycle)}
                        className="flex-1 rounded-lg px-4 py-2.5 text-sm font-medium transition-all"
                        style={{
                          background:
                            updateCycle === cycle ? 'rgba(59, 130, 246, 0.15)' : '#0a0a0a',
                          border:
                            updateCycle === cycle
                              ? '1px solid rgba(59, 130, 246, 0.3)'
                              : '1px solid #27272a',
                          color: updateCycle === cycle ? '#3b82f6' : '#71717a',
                        }}
                      >
                        {cycle === 'DAILY' ? '每日' : '每周'}
                      </button>
                    ))}
                  </div>
                  <p className="text-xs" style={{ color: '#52525b' }}>
                    选择获取更新和生成报告的频率
                  </p>
                </div>

                {/* Error */}
                {error && (
                  <div
                    className="rounded-lg p-3 text-sm"
                    style={{
                      background: 'rgba(239, 68, 68, 0.1)',
                      border: '1px solid rgba(239, 68, 68, 0.3)',
                      color: '#ef4444',
                    }}
                  >
                    {error}
                  </div>
                )}

                {/* Actions */}
                <div className="flex gap-3 pt-2">
                  <button
                    type="submit"
                    disabled={createSubscription.isPending}
                    className="flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-3 text-sm font-medium transition-all disabled:cursor-not-allowed disabled:opacity-50"
                    style={{
                      background: 'linear-gradient(135deg, #3b82f6 0%, #2563eb 100%)',
                      color: '#fafafa',
                    }}
                  >
                    {createSubscription.isPending && <Loader2 className="size-4 animate-spin" />}
                    {createSubscription.isPending ? '添加中...' : '添加订阅'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenChange(false)}
                    className="flex-1 rounded-lg px-4 py-3 text-sm font-medium transition-colors"
                    style={{
                      background: 'transparent',
                      border: '1px solid #27272a',
                      color: '#a1a1aa',
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.background = '#1a1a1a';
                      e.currentTarget.style.color = '#fafafa';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.background = 'transparent';
                      e.currentTarget.style.color = '#a1a1aa';
                    }}
                  >
                    取消
                  </button>
                </div>
              </form>
            </div>
          </div>
        </>
      )}
    </>
  );
}
