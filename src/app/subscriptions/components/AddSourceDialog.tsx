/**
 * Add Source Dialog Component
 * Feature: Unified Subscription Management
 *
 * Dialog for adding new subscription sources with LLM type detection
 */

'use client';

import { Button, Input, Modal, Select, Typography } from 'antd';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  Check,
  Code2,
  FileText,
  Flame,
  Newspaper,
  Rss,
  Sparkles,
  X,
} from 'lucide-react';
import { useState } from 'react';
import type {
  SubscriptionSourceType,
  SyncFrequency,
} from '~/server/api/schemas/subscriptionSource';
import { api } from '~/trpc/react';

interface AddSourceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
}

const SOURCE_TYPE_ICONS: Record<SubscriptionSourceType, React.ElementType> = {
  GITHUB_REPO: Code2,
  YOUTUBE_CHANNEL: Flame,
  HACKER_NEWS: Newspaper,
  ARXIV: FileText,
  RSS_FEED: Rss,
};

const SOURCE_TYPE_LABELS: Record<SubscriptionSourceType, string> = {
  GITHUB_REPO: 'GitHub 仓库',
  YOUTUBE_CHANNEL: 'YouTube 频道',
  HACKER_NEWS: 'Hacker News',
  ARXIV: 'arXiv 论文',
  RSS_FEED: 'RSS 订阅',
};

const SYNC_FREQUENCY_LABELS: Record<SyncFrequency, string> = {
  REALTIME: '实时',
  HOURLY: '每小时',
  EVERY_4H: '每 4 小时',
  EVERY_8H: '每 8 小时',
  DAILY: '每天',
  WEEKLY: '每周',
};

export function AddSourceDialog({ open, onOpenChange, onSuccess }: AddSourceDialogProps) {
  const [step, setStep] = useState<'input' | 'confirm' | 'details'>('input');
  const [userInput, setUserInput] = useState('');
  const [sourceName, setSourceName] = useState('');
  const [selectedType, setSelectedType] = useState<SubscriptionSourceType | null>(null);
  const [syncFrequency, setSyncFrequency] = useState<SyncFrequency>('DAILY');
  const [detectedInfo, setDetectedInfo] = useState<{
    normalizedUrl?: string;
    sourceId?: string;
    name?: string;
  } | null>(null);
  const [confidence, setConfidence] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const utils = api.useUtils();

  const detectMutation = api.subscriptionSource.detectType.useMutation({
    onSuccess: (data) => {
      setSelectedType(data.detectedType);
      setDetectedInfo(data.extractedInfo);
      setConfidence(data.confidence);
      setSourceName(data.extractedInfo.name ?? '');
      setStep('confirm');
    },
    onError: (err) => {
      setError(err.message);
    },
  });

  const addMutation = api.subscriptionSource.add.useMutation({
    onSuccess: () => {
      void utils.subscriptionSource.list.invalidate();
      void utils.subscriptionSource.getStats.invalidate();
      onOpenChange(false);
      resetForm();
      onSuccess?.();
    },
    onError: (err) => {
      setError(err.message);
    },
  });

  const handleDetect = () => {
    if (!userInput.trim()) {
      setError('请输入 URL 或关键词');
      return;
    }
    setError(null);
    detectMutation.mutate({ input: userInput.trim() });
  };

  const handleConfirm = () => {
    setStep('details');
  };

  const handleSubmit = () => {
    if (!selectedType || !detectedInfo?.normalizedUrl) {
      setError('缺少必要信息');
      return;
    }

    addMutation.mutate({
      type: selectedType,
      name: sourceName || detectedInfo.name || userInput,
      sourceUrl: detectedInfo.normalizedUrl || userInput,
      sourceId: detectedInfo.sourceId,
      syncFrequency,
    });
  };

  const resetForm = () => {
    setStep('input');
    setUserInput('');
    setSourceName('');
    setSelectedType(null);
    setDetectedInfo(null);
    setConfidence(0);
    setSyncFrequency('DAILY');
    setError(null);
  };

  const handleOpenChange = (isOpen: boolean) => {
    if (!isOpen) {
      resetForm();
    }
    onOpenChange(isOpen);
  };

  return (
    <Modal
      open={open}
      onCancel={() => handleOpenChange(false)}
      title={
        <div className="flex items-center gap-2 text-white">
          <Sparkles className="h-5 w-5 text-blue-400" />
          添加订阅源
        </div>
      }
      footer={
        step === 'details' ? (
          <div className="flex justify-end gap-2">
            <Button
              type="default"
              onClick={() => setStep('confirm')}
              className="border-zinc-700 bg-transparent text-zinc-300 hover:bg-zinc-800"
            >
              返回
            </Button>
            <Button
              type="primary"
              onClick={handleSubmit}
              disabled={addMutation.isPending}
              loading={addMutation.isPending}
              className="bg-blue-600 hover:bg-blue-700"
            >
              {addMutation.isPending ? '添加中...' : '添加订阅源'}
            </Button>
          </div>
        ) : null
      }
      width={512}
      className="subscription-add-modal"
      classNames={{
        root: 'bg-zinc-900 border border-zinc-800',
        header: 'bg-zinc-900 border-b-0',
        body: 'bg-zinc-900',
      }}
    >
      <AnimatePresence mode="wait">
        {step === 'input' && (
          <motion.div
            key="input"
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            className="space-y-4"
          >
            <div>
              <Typography.Text strong className="text-zinc-300">
                输入 URL 或关键词
              </Typography.Text>
              <p className="mt-1 text-xs text-zinc-500">
                支持 GitHub 仓库、YouTube 频道、RSS 订阅源等
              </p>
              <div className="mt-2 flex gap-2">
                <Input
                  value={userInput}
                  onChange={(e) => setUserInput(e.target.value)}
                  placeholder="例如: github.com/facebook/react 或 @fireship"
                  className="flex-1"
                  onKeyDown={(e) => e.key === 'Enter' && handleDetect()}
                />
                <Button
                  type="primary"
                  onClick={handleDetect}
                  disabled={detectMutation.isPending || !userInput.trim()}
                  loading={detectMutation.isPending}
                  className="bg-blue-600 hover:bg-blue-700"
                >
                  检测
                </Button>
              </div>
            </div>

            {error && (
              <div className="flex items-center gap-2 rounded-lg bg-red-500/10 p-3 text-sm text-red-400">
                <AlertCircle className="h-4 w-4" />
                {error}
              </div>
            )}

            <div className="rounded-lg border border-zinc-800 bg-zinc-800/50 p-4">
              <p className="text-sm text-zinc-400">支持的订阅源类型：</p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {Object.entries(SOURCE_TYPE_LABELS).map(([type, label]) => {
                  const Icon = SOURCE_TYPE_ICONS[type as SubscriptionSourceType];
                  return (
                    <div key={type} className="flex items-center gap-2 text-sm text-zinc-500">
                      <Icon className="h-4 w-4" />
                      <span>{label}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </motion.div>
        )}

        {step === 'confirm' && selectedType && (
          <motion.div
            key="confirm"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            className="space-y-4"
          >
            <div className="rounded-lg border border-zinc-700 bg-zinc-800/50 p-4">
              <div className="flex items-start gap-4">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-500/10">
                  {(() => {
                    const Icon = SOURCE_TYPE_ICONS[selectedType];
                    return <Icon className="h-6 w-6 text-blue-400" />;
                  })()}
                </div>
                <div className="flex-1">
                  <h3 className="text-lg font-medium text-white">
                    {SOURCE_TYPE_LABELS[selectedType]}
                  </h3>
                  <p className="mt-1 text-sm text-zinc-400">{detectedInfo?.normalizedUrl}</p>
                  <div className="mt-2 flex items-center gap-2">
                    <div
                      className={`rounded-full px-2 py-0.5 text-xs ${
                        confidence >= 0.8
                          ? 'bg-emerald-500/10 text-emerald-400'
                          : confidence >= 0.5
                            ? 'bg-amber-500/10 text-amber-400'
                            : 'bg-red-500/10 text-red-400'
                      }`}
                    >
                      置信度: {Math.round(confidence * 100)}%
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex gap-2">
              <Button
                type="default"
                onClick={() => setStep('input')}
                className="flex-1 border-zinc-700 bg-transparent text-zinc-300 hover:bg-zinc-800"
                icon={<X className="h-4 w-4" />}
              >
                修改
              </Button>
              <Button
                type="primary"
                onClick={handleConfirm}
                className="flex-1 bg-blue-600 hover:bg-blue-700"
                icon={<Check className="h-4 w-4" />}
              >
                确认
              </Button>
            </div>

            {/* Type override */}
            <div>
              <Typography.Text type="secondary" className="text-xs">
                类型不正确？手动选择：
              </Typography.Text>
              <div className="mt-2 flex flex-wrap gap-2">
                {Object.entries(SOURCE_TYPE_LABELS).map(([type, label]) => (
                  <button
                    key={type}
                    onClick={() => setSelectedType(type as SubscriptionSourceType)}
                    className={`rounded-lg px-3 py-1.5 text-xs transition-colors ${
                      selectedType === type
                        ? 'bg-blue-600 text-white'
                        : 'bg-zinc-800 text-zinc-400 hover:bg-zinc-700'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </motion.div>
        )}

        {step === 'details' && (
          <motion.div
            key="details"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Typography.Text strong className="text-zinc-300">
                名称
              </Typography.Text>
              <Input
                value={sourceName}
                onChange={(e) => setSourceName(e.target.value)}
                placeholder="输入显示名称"
              />
            </div>

            <div className="space-y-1.5">
              <Typography.Text strong className="text-zinc-300">
                同步频率
              </Typography.Text>
              <Select
                value={syncFrequency}
                onChange={(v) => setSyncFrequency(v as SyncFrequency)}
                style={{ width: '100%' }}
                options={Object.entries(SYNC_FREQUENCY_LABELS).map(([value, label]) => ({
                  value,
                  label,
                }))}
              />
            </div>

            {error && (
              <div className="flex items-center gap-2 rounded-lg bg-red-500/10 p-3 text-sm text-red-400">
                <AlertCircle className="h-4 w-4" />
                {error}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </Modal>
  );
}
