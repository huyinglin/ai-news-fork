/**
 * Date Range Selector Component
 * Uses Ant Design Segmented component
 */

'use client';

import { Segmented } from 'antd';

export type DateRange = 'DAILY' | 'WEEKLY' | 'MONTHLY';

interface DateRangeSelectorProps {
  value: DateRange;
  onChange: (value: DateRange) => void;
  disabled?: boolean;
}

const OPTIONS = [
  { value: 'DAILY', label: '今日' },
  { value: 'WEEKLY', label: '本周' },
  { value: 'MONTHLY', label: '本月' },
];

export function DateRangeSelector({ value, onChange, disabled }: DateRangeSelectorProps) {
  return (
    <Segmented
      value={value}
      onChange={(val) => onChange(val as DateRange)}
      options={OPTIONS}
      disabled={disabled}
    />
  );
}
