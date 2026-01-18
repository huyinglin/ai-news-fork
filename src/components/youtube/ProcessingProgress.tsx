/**
 * Processing Progress Component
 * Feature: 009-youtube-analysis
 *
 * Displays real-time progress of video processing using SSE subscription
 * with OpenAI-style "thinking" animation.
 */

'use client';

import { useRef, useState } from 'react';
import { api } from '~/trpc/react';
import { ThinkingPanel } from './ThinkingPanel';

interface ProcessingProgressProps {
  jobId: string;
  onComplete?: () => void;
}

interface ThinkingData {
  type: 'translating' | 'analyzing' | 'extracting' | 'transcribing' | string;
  content: string;
  preview?: string;
}

interface StatsData {
  processed: number;
  total: number;
  speed?: number;
}

interface ProgressStep {
  step: string;
  stepName: string;
  stepStatus: string;
  message: string;
  timestamp: Date;
  thinking?: ThinkingData;
  stats?: StatsData;
}

const stepLabels: Record<string, string> = {
  DOWNLOADING: '下载音频',
  EXTRACTING_AUDIO: '提取音频',
  ANALYZING: '分析中',
  TRANSCRIBING: '语音转录',
  TRANSLATING: '翻译中',
  SUMMARIZING: '生成摘要',
  EXTRACTING_HOTSPOTS: '提取热点',
  SAVING: '保存结果',
  CLEANUP: '清理临时文件',
};

const stepOrder = [
  'DOWNLOADING',
  'EXTRACTING_AUDIO',
  'TRANSCRIBING',
  'TRANSLATING',
  'SUMMARIZING',
  'EXTRACTING_HOTSPOTS',
  'SAVING',
  'CLEANUP',
];

export function ProcessingProgress({ jobId, onComplete }: ProcessingProgressProps) {
  const [steps, setSteps] = useState<ProgressStep[]>([]);
  const [currentStep, setCurrentStep] = useState<string>('');
  const [currentThinking, setCurrentThinking] = useState<ThinkingData | undefined>();
  const [currentStats, setCurrentStats] = useState<StatsData | undefined>();
  const [, setThinkingStep] = useState<string>(''); // Track which step thinking belongs to
  const [error, setError] = useState<string | null>(null);
  const [isCompleted, setIsCompleted] = useState(false);
  const completedRef = useRef(false);

  // Subscribe to progress updates
  api.youtube.subscribeProgress.useSubscription(
    { jobId },
    {
      onData: (trackedEvent) => {
        // TrackedData wraps the actual event data
        const event = 'data' in trackedEvent ? trackedEvent.data : trackedEvent;

        // Extract thinking and stats from detail
        const detail = event.detail as { thinking?: ThinkingData; stats?: StatsData } | undefined;

        const step: ProgressStep = {
          step: event.step,
          stepName: event.stepName || stepLabels[event.step] || event.step,
          stepStatus: event.stepStatus,
          message: event.message,
          timestamp: new Date(event.timestamp),
          thinking: detail?.thinking,
          stats: detail?.stats,
        };

        setSteps((prev) => {
          // Update existing step or add new one
          const existingIndex = prev.findIndex((s) => s.step === step.step);
          if (existingIndex >= 0) {
            const newSteps = [...prev];
            newSteps[existingIndex] = step;
            return newSteps;
          }
          return [...prev, step];
        });

        setCurrentStep(event.step);

        // Update thinking panel data
        if (detail?.thinking) {
          setCurrentThinking(detail.thinking);
          setThinkingStep(event.step); // Track which step this thinking belongs to
        }
        if (detail?.stats) {
          setCurrentStats(detail.stats);
        }

        // Clear thinking only when the SAME step completes (with delay for UX)
        if (event.stepStatus === 'COMPLETED' || event.stepStatus === 'FAILED') {
          // Use a closure to capture the current step
          const completedStep = event.step;
          setTimeout(() => {
            // Only clear if the thinking still belongs to this step
            setThinkingStep((currentThinkingStep) => {
              if (currentThinkingStep === completedStep) {
                setCurrentThinking(undefined);
                setCurrentStats(undefined);
                return '';
              }
              return currentThinkingStep;
            });
          }, 1000); // Increased delay to 1 second
        }

        if (event.stepStatus === 'FAILED') {
          setError(event.message || '处理失败');
        }

        // Check for completion
        if (
          (event.step === 'CLEANUP' || event.step === 'SAVING') &&
          event.stepStatus === 'COMPLETED' &&
          !completedRef.current
        ) {
          completedRef.current = true;
          setIsCompleted(true);
          setTimeout(() => {
            onComplete?.();
          }, 1500);
        }
      },
      onError: (err) => {
        console.error('[ProcessingProgress] Subscription error:', err);
        // Don't show subscription errors as they might be normal disconnections
      },
    }
  );

  const getStepStatus = (step: string): 'pending' | 'running' | 'completed' | 'failed' => {
    const stepData = steps.find((s) => s.step === step);
    if (!stepData) return 'pending';
    if (stepData.stepStatus === 'COMPLETED') return 'completed';
    if (stepData.stepStatus === 'FAILED') return 'failed';
    if (stepData.stepStatus === 'RUNNING' || step === currentStep) return 'running';
    return 'pending';
  };

  const completedSteps = steps.filter((s) => s.stepStatus === 'COMPLETED').length;
  const progressPercent = Math.round((completedSteps / stepOrder.length) * 100);

  return (
    <div className="mb-6 rounded-lg bg-zinc-900 p-6">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-lg font-semibold text-white">处理进度</h3>
        {isCompleted ? (
          <span className="rounded-full bg-green-500/20 px-3 py-1 text-sm text-green-400">
            完成
          </span>
        ) : error ? (
          <span className="rounded-full bg-red-500/20 px-3 py-1 text-sm text-red-400">失败</span>
        ) : (
          <span className="text-sm text-gray-400">{progressPercent}%</span>
        )}
      </div>

      {/* Progress Bar */}
      <div className="mb-4 h-2 overflow-hidden rounded-full bg-zinc-800">
        <div
          className={`h-full transition-all duration-500 ${
            error ? 'bg-red-500' : isCompleted ? 'bg-green-500' : 'bg-blue-500'
          }`}
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      {/* Thinking Panel - OpenAI-style processing visualization */}
      <ThinkingPanel
        thinking={currentThinking}
        stats={currentStats}
        isActive={!isCompleted && !error && !!currentThinking}
        stepName={stepLabels[currentStep]}
      />

      {/* Steps */}
      <div className="space-y-3">
        {stepOrder.map((step, index) => {
          const status = getStepStatus(step);
          const stepData = steps.find((s) => s.step === step);

          return (
            <div key={step} className="flex items-center gap-3">
              {/* Status Icon */}
              <div
                className={`flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full text-xs ${
                  status === 'completed'
                    ? 'bg-green-500/20 text-green-400'
                    : status === 'running'
                      ? 'animate-pulse bg-blue-500/20 text-blue-400'
                      : status === 'failed'
                        ? 'bg-red-500/20 text-red-400'
                        : 'bg-zinc-800 text-gray-500'
                }`}
              >
                {status === 'completed' ? (
                  '✓'
                ) : status === 'running' ? (
                  <span className="inline-block h-2 w-2 animate-spin rounded-full border border-blue-400 border-t-transparent" />
                ) : status === 'failed' ? (
                  '✗'
                ) : (
                  index + 1
                )}
              </div>

              {/* Step Info */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span
                    className={`text-sm font-medium ${
                      status === 'completed'
                        ? 'text-green-400'
                        : status === 'running'
                          ? 'text-white'
                          : status === 'failed'
                            ? 'text-red-400'
                            : 'text-gray-500'
                    }`}
                  >
                    {stepLabels[step] || step}
                  </span>
                </div>
                {stepData?.message && status !== 'pending' && (
                  <p className="truncate text-xs text-gray-500">{stepData.message}</p>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Error Message */}
      {error && (
        <div className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 p-3">
          <p className="text-sm text-red-400">{error}</p>
        </div>
      )}
    </div>
  );
}
