/**
 * Status Filter Component
 * Feature: 009-youtube-analysis
 */

'use client';

import { Select, Typography } from 'antd';

const { Text } = Typography;

interface StatusFilterProps {
  value: string | undefined;
  onChange: (value: string | undefined) => void;
}

const statusOptions = [
  { value: '', label: '全部状态' },
  { value: 'PENDING', label: '待处理' },
  { value: 'RUNNING', label: '处理中' },
  { value: 'COMPLETED', label: '已完成' },
  { value: 'FAILED', label: '失败' },
  { value: 'CANCELED', label: '已取消' },
];

export function StatusFilter({ value, onChange }: StatusFilterProps) {
  return (
    <div className="flex items-center gap-2">
      <Text type="secondary" className="text-sm">
        状态:
      </Text>
      <Select
        value={value ?? ''}
        onChange={(val) => onChange(val || undefined)}
        options={statusOptions}
        style={{ minWidth: 120 }}
        size="small"
      />
    </div>
  );
}
