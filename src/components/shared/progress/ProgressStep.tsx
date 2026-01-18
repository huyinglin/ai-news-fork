/**
 * ProgressStep Component
 * Renders a single step in the progress panel with status icon, progress bar, and message
 */

'use client';

import { Check, Loader2, X } from 'lucide-react';
import { memo } from 'react';
import type { StepState, StepStatus } from './types';

export interface ProgressStepProps {
  /** The step state to render */
  step: StepState;
  /** Accent color for the progress bar and in-progress state (hex format) */
  accentColor: string;
}

/**
 * Normalizes status values to lowercase format for consistent handling
 * Supports both uppercase (PENDING) and lowercase (pending) formats
 */
function normalizeStatus(status: StepStatus): 'pending' | 'in_progress' | 'completed' | 'failed' {
  const s = status.toLowerCase();
  if (s === 'pending') return 'pending';
  if (s === 'in_progress') return 'in_progress';
  if (s === 'completed') return 'completed';
  if (s === 'failed') return 'failed';
  return 'pending';
}

/**
 * Get accessible status label for screen readers
 */
function getAriaStatusLabel(status: 'pending' | 'in_progress' | 'completed' | 'failed'): string {
  switch (status) {
    case 'pending':
      return 'pending';
    case 'in_progress':
      return 'in progress';
    case 'completed':
      return 'completed';
    case 'failed':
      return 'failed';
  }
}

function ProgressStepComponent({ step, accentColor }: ProgressStepProps) {
  const normalizedStatus = normalizeStatus(step.status);
  const showProgress = normalizedStatus === 'in_progress' && step.total > 0;
  const progressPercent = showProgress ? Math.round((step.current / step.total) * 100) : 0;
  const ariaStatusLabel = getAriaStatusLabel(normalizedStatus);

  return (
    <div
      className="flex items-center gap-3 rounded-xl px-4 py-3 transition-all duration-200"
      style={{
        background:
          normalizedStatus === 'in_progress'
            ? `${accentColor}08`
            : normalizedStatus === 'completed'
              ? 'rgba(34, 197, 94, 0.05)'
              : normalizedStatus === 'failed'
                ? 'rgba(239, 68, 68, 0.05)'
                : 'rgba(39, 39, 42, 0.3)',
        border: `1px solid ${
          normalizedStatus === 'in_progress'
            ? `${accentColor}30`
            : normalizedStatus === 'completed'
              ? 'rgba(34, 197, 94, 0.2)'
              : normalizedStatus === 'failed'
                ? 'rgba(239, 68, 68, 0.2)'
                : 'transparent'
        }`,
      }}
      role="listitem"
      aria-label={`${step.name}: ${ariaStatusLabel}`}
      data-testid="progress-step"
      data-status={normalizedStatus}
    >
      {/* Status Icon */}
      <div className="flex-shrink-0" aria-hidden="true">
        {normalizedStatus === 'pending' && (
          <div className="size-5 rounded-full" style={{ background: '#27272a' }} />
        )}
        {normalizedStatus === 'in_progress' && (
          <Loader2 className="size-5 animate-spin" style={{ color: accentColor }} />
        )}
        {normalizedStatus === 'completed' && (
          <div
            className="flex size-5 items-center justify-center rounded-full"
            style={{ background: '#22c55e' }}
          >
            <Check className="size-3 text-white" strokeWidth={3} />
          </div>
        )}
        {normalizedStatus === 'failed' && (
          <div
            className="flex size-5 items-center justify-center rounded-full"
            style={{ background: '#ef4444' }}
          >
            <X className="size-3 text-white" strokeWidth={3} />
          </div>
        )}
      </div>

      {/* Content */}
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between">
          <span
            className="text-sm font-medium"
            style={{
              color: normalizedStatus === 'pending' ? '#71717a' : '#fafafa',
            }}
            data-testid="step-name"
          >
            {step.name}
          </span>
          {showProgress && (
            <span
              className="text-xs tabular-nums"
              style={{ color: accentColor }}
              aria-label={`${step.current} of ${step.total}`}
              data-testid="step-progress-count"
            >
              {step.current}/{step.total}
            </span>
          )}
        </div>

        {/* Progress Bar */}
        {showProgress && (
          <div
            className="mt-2 h-1 overflow-hidden rounded-full"
            style={{ background: '#27272a' }}
            role="progressbar"
            aria-valuenow={progressPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`${step.name} progress: ${progressPercent}%`}
            data-testid="step-progress-bar"
          >
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${progressPercent}%`,
                background: `linear-gradient(90deg, ${accentColor}, ${accentColor}cc)`,
              }}
            />
          </div>
        )}

        {/* Message */}
        {step.message && normalizedStatus === 'in_progress' && (
          <p
            className="mt-1 truncate text-xs"
            style={{ color: '#71717a' }}
            title={step.message}
            data-testid="step-message"
          >
            {step.message}
          </p>
        )}
      </div>
    </div>
  );
}

export const ProgressStep = memo(ProgressStepComponent);
export default ProgressStep;
