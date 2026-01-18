/**
 * FetchProgress Component
 * T18: Displays progress of ongoing data fetch operations
 * Refactored to use shadcn/ui Progress and Card components
 */

'use client';

import { Button, Card, Progress, Tag, Typography } from 'antd';
import { AlertCircle, Ban, CheckCircle2, Loader2, XCircle } from 'lucide-react';

const { Text } = Typography;

export type FetchStatus =
  | 'PENDING'
  | 'RUNNING'
  | 'COMPLETED'
  | 'FAILED'
  | 'NOT_FOUND'
  | 'CANCELLED';

export interface FetchProgressItem {
  workflowId: string;
  subscriptionId: string;
  date: string;
  status: FetchStatus;
  error?: string;
  itemsCount?: number;
}

export interface FetchProgressProps {
  items: FetchProgressItem[];
  onCancel?: () => void;
  showDetails?: boolean;
}

const statusConfig: Record<FetchStatus, { label: string; color: string; icon: React.ReactNode }> = {
  PENDING: {
    label: '等待中',
    color: 'processing',
    icon: <div className="size-4 rounded-full border-2 border-muted-foreground/30" />,
  },
  RUNNING: {
    label: '运行中',
    color: 'default',
    icon: <Loader2 className="size-4 animate-spin text-primary" />,
  },
  COMPLETED: {
    label: '已完成',
    color: 'success',
    icon: <CheckCircle2 className="size-4 text-green-500" />,
  },
  FAILED: {
    label: '失败',
    color: 'error',
    icon: <XCircle className="size-4 text-destructive" />,
  },
  NOT_FOUND: {
    label: '未找到',
    color: 'processing',
    icon: <AlertCircle className="size-4 text-muted-foreground" />,
  },
  CANCELLED: {
    label: '已取消',
    color: 'processing',
    icon: <Ban className="size-4 text-muted-foreground" />,
  },
};

export function FetchProgress({ items, onCancel, showDetails = false }: FetchProgressProps) {
  if (items.length === 0) {
    return null;
  }

  const completed = items.filter((i) => i.status === 'COMPLETED').length;
  const failed = items.filter((i) => i.status === 'FAILED').length;
  const running = items.filter((i) => i.status === 'RUNNING' || i.status === 'PENDING').length;
  const total = items.length;
  const progress = Math.round(((completed + failed) / total) * 100);
  const isComplete = running === 0;

  const cardTitle = (
    <div className="flex items-center justify-between">
      <div className="flex items-center gap-2 text-base font-semibold">
        {!isComplete && <Loader2 className="size-5 animate-spin text-primary" />}
        {isComplete ? '获取完成' : '正在获取数据...'}
      </div>
      <div className="flex items-center gap-3">
        <Text type="secondary" className="text-sm">
          {completed}/{total} 已完成
          {failed > 0 && <span className="text-destructive"> ({failed} 失败)</span>}
        </Text>
        {!isComplete && onCancel && (
          <Button type="text" size="small" onClick={onCancel}>
            取消
          </Button>
        )}
      </div>
    </div>
  );

  return (
    <Card
      title={cardTitle}
      variant="outlined"
      styles={{
        header: { paddingBottom: 12 },
        body: { paddingTop: 0 },
      }}
    >
      <div className="space-y-4">
        {/* Progress bar */}
        <Progress
          percent={progress}
          size="small"
          showInfo={false}
          strokeColor={failed > 0 ? '#F59E0B' : undefined}
        />

        {/* Details list */}
        {showDetails && (
          <div className="max-h-48 space-y-1 overflow-y-auto">
            {items.map((item) => {
              const config = statusConfig[item.status];
              return (
                <div
                  key={item.workflowId}
                  className="flex items-center justify-between rounded-md px-2 py-1.5 text-sm hover:bg-muted/50"
                >
                  <div className="flex items-center gap-2">
                    {config.icon}
                    <span className="text-muted-foreground">{item.date}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {item.itemsCount !== undefined && (
                      <span className="text-xs text-muted-foreground">{item.itemsCount} 项</span>
                    )}
                    <Tag color={config.color} className="text-xs">
                      {config.label}
                    </Tag>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Card>
  );
}
