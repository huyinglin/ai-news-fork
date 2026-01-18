/**
 * ThinkingPanel Component
 * Feature: 009-youtube-analysis
 *
 * Displays OpenAI-style "thinking" animation during video processing.
 * Shows processing content with typewriter effect and fast scrolling.
 */

'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

interface ThinkingPanelProps {
  thinking?: {
    type: 'translating' | 'analyzing' | 'extracting' | 'transcribing' | string;
    content: string;
    preview?: string;
  };
  stats?: {
    processed: number;
    total: number;
    speed?: number;
  };
  isActive: boolean;
  stepName?: string;
}

const THINKING_LABELS: Record<string, string> = {
  translating: '正在翻译',
  analyzing: '正在分析',
  extracting: '正在提取关键点',
  transcribing: '正在转录',
};

export function ThinkingPanel({ thinking, stats, isActive, stepName }: ThinkingPanelProps) {
  const [displayedContent, setDisplayedContent] = useState('');
  const [displayedPreview, setDisplayedPreview] = useState('');
  const [historyLines, setHistoryLines] = useState<string[]>([]);
  const contentRef = useRef<HTMLDivElement>(null);
  const lastContentRef = useRef<string>('');

  // Typewriter effect for content
  useEffect(() => {
    if (!thinking?.content || !isActive) {
      setDisplayedContent('');
      return;
    }

    const content = thinking.content;

    // If content changed, add old content to history
    if (lastContentRef.current && lastContentRef.current !== content) {
      setHistoryLines((prev) => {
        const newLines = [...prev, lastContentRef.current];
        // Keep only last 10 lines
        return newLines.slice(-10);
      });
    }
    lastContentRef.current = content;

    let index = 0;
    setDisplayedContent('');

    const timer = setInterval(() => {
      if (index < content.length) {
        setDisplayedContent(content.substring(0, index + 1));
        index++;
      } else {
        clearInterval(timer);
      }
    }, 15); // 15ms per character for fast typewriter

    return () => clearInterval(timer);
  }, [thinking?.content, isActive]);

  // Typewriter effect for preview
  useEffect(() => {
    if (!thinking?.preview || !isActive) {
      setDisplayedPreview('');
      return;
    }

    const preview = thinking.preview;
    let index = 0;
    setDisplayedPreview('');

    // Start preview after content is mostly done
    const delay = setTimeout(() => {
      const timer = setInterval(() => {
        if (index < preview.length) {
          setDisplayedPreview(preview.substring(0, index + 1));
          index++;
        } else {
          clearInterval(timer);
        }
      }, 20);

      return () => clearInterval(timer);
    }, 300);

    return () => clearTimeout(delay);
  }, [thinking?.preview, isActive]);

  // Auto-scroll to bottom
  useEffect(() => {
    if (contentRef.current) {
      contentRef.current.scrollTop = contentRef.current.scrollHeight;
    }
  });

  // Reset history when not active
  useEffect(() => {
    if (!isActive) {
      setHistoryLines([]);
      lastContentRef.current = '';
    }
  }, [isActive]);

  // Progress percentage
  const progressPercent = useMemo(() => {
    if (!stats || stats.total === 0) return 0;
    return Math.round((stats.processed / stats.total) * 100);
  }, [stats]);

  if (!isActive) return null;

  const thinkingLabel = thinking?.type
    ? THINKING_LABELS[thinking.type] || '正在处理'
    : stepName || '正在处理';

  return (
    <div className="mb-4 overflow-hidden rounded-lg border border-zinc-700/50 bg-zinc-900/80 backdrop-blur-sm">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-zinc-700/50 px-4 py-2">
        <div className="flex items-center gap-2">
          {/* Pulsing indicator */}
          <div className="relative">
            <div className="h-2 w-2 rounded-full bg-blue-500" />
            <div className="absolute inset-0 h-2 w-2 animate-ping rounded-full bg-blue-400 opacity-75" />
          </div>
          <span className="text-sm font-medium text-zinc-300">{thinkingLabel}...</span>
        </div>
        {stats && stats.total > 0 && (
          <div className="flex items-center gap-2 text-xs text-zinc-500">
            <span>
              {stats.processed.toLocaleString()} / {stats.total.toLocaleString()}
            </span>
            <span className="text-zinc-600">|</span>
            <span>{progressPercent}%</span>
            {stats.speed && (
              <>
                <span className="text-zinc-600">|</span>
                <span>{Math.round(stats.speed)} 字符/秒</span>
              </>
            )}
          </div>
        )}
      </div>

      {/* Content area with gradient mask */}
      <div
        ref={contentRef}
        className="thinking-panel-content relative max-h-32 overflow-y-auto px-4 py-3"
        style={{
          maskImage:
            'linear-gradient(to bottom, transparent 0%, black 15%, black 85%, transparent 100%)',
          WebkitMaskImage:
            'linear-gradient(to bottom, transparent 0%, black 15%, black 85%, transparent 100%)',
        }}
      >
        {/* History lines (faded) */}
        {historyLines.map((line, index) => (
          <div
            key={index}
            className="font-mono text-xs leading-relaxed text-zinc-600"
            style={{ opacity: 0.3 + (index / historyLines.length) * 0.4 }}
          >
            {line.substring(0, 80)}
            {line.length > 80 ? '...' : ''}
          </div>
        ))}

        {/* Current content being processed */}
        {thinking?.content && (
          <div className="mt-1">
            <div className="font-mono text-xs leading-relaxed text-zinc-400">
              {displayedContent}
              <span className="animate-pulse text-blue-400">|</span>
            </div>
          </div>
        )}

        {/* Preview/Result */}
        {thinking?.preview && displayedPreview && (
          <div className="mt-2 flex items-start gap-2">
            <span className="font-mono text-xs leading-relaxed text-blue-400">→</span>
            <div className="font-mono text-xs leading-relaxed text-zinc-300">
              {displayedPreview}
              {displayedPreview.length < (thinking.preview?.length || 0) && (
                <span className="animate-pulse text-green-400">|</span>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Progress bar */}
      {stats && stats.total > 0 && (
        <div className="h-0.5 bg-zinc-800">
          <div
            className="h-full bg-gradient-to-r from-blue-500 to-cyan-400 transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      )}
    </div>
  );
}

export default ThinkingPanel;
