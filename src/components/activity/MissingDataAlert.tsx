/**
 * MissingDataAlert Component
 * T18: Displays alert when activity data is missing for certain dates
 * Refactored to use Ant Design Alert component
 */

'use client';

import { Alert, Button, Flex } from 'antd';
import { RefreshCw } from 'lucide-react';

export interface MissingDataAlertProps {
  missingDates: string[];
  onFetch: () => void;
  isFetching: boolean;
  disabled?: boolean;
}

function formatDateRange(dates: string[]): string {
  if (dates.length === 0) return '';
  if (dates.length === 1) return dates[0] ?? '';

  const sorted = [...dates].sort();
  const first = sorted[0];
  const last = sorted[sorted.length - 1];

  if (dates.length === 2) {
    return `${first} 和 ${last}`;
  }

  return `${first} 至 ${last} (${dates.length} 天)`;
}

export function MissingDataAlert({
  missingDates,
  onFetch,
  isFetching,
  disabled = false,
}: MissingDataAlertProps) {
  if (missingDates.length === 0) {
    return null;
  }

  return (
    <Alert
      type="warning"
      showIcon
      title="数据缺失"
      description={
        <Flex justify="space-between" align="center" wrap gap={12}>
          <span>
            以下日期的数据不可用：
            <span className="font-medium"> {formatDateRange(missingDates)}</span>
          </span>
          <Button
            onClick={onFetch}
            disabled={disabled || isFetching}
            size="small"
            type="default"
            loading={isFetching}
            icon={!isFetching ? <RefreshCw className="size-4" /> : undefined}
          >
            {isFetching ? '获取中...' : '获取数据'}
          </Button>
        </Flex>
      }
    />
  );
}
