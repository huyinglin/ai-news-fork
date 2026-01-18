/**
 * DateRangeFilter Component
 * T18: Select date range for activity filtering
 */

'use client';

import { Button, DatePicker, Space, Typography } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { useState } from 'react';

const { Text } = Typography;
const { RangePicker } = DatePicker;

export type DateRangePreset = '7d' | '14d' | '30d' | 'custom';

export interface DateRange {
  startDate: Date;
  endDate: Date;
}

export interface DateRangeFilterProps {
  value: DateRange;
  onChange: (range: DateRange) => void;
  disabled?: boolean;
}

const presets: { key: DateRangePreset; label: string; days: number }[] = [
  { key: '7d', label: '7 天', days: 7 },
  { key: '14d', label: '14 天', days: 14 },
  { key: '30d', label: '30 天', days: 30 },
];

function getPresetFromRange(range: DateRange): DateRangePreset {
  const diffMs = range.endDate.getTime() - range.startDate.getTime();
  const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));

  const today = new Date();
  today.setHours(23, 59, 59, 999);
  const isEndToday = range.endDate.toDateString() === today.toDateString();

  if (isEndToday) {
    if (diffDays === 7) return '7d';
    if (diffDays === 14) return '14d';
    if (diffDays === 30) return '30d';
  }
  return 'custom';
}

export function DateRangeFilter({ value, onChange, disabled = false }: DateRangeFilterProps) {
  const [showCustom, setShowCustom] = useState(false);

  const activePreset = getPresetFromRange(value);

  const handlePresetClick = (days: number) => {
    const endDate = new Date();
    endDate.setHours(23, 59, 59, 999);
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);
    startDate.setHours(0, 0, 0, 0);

    onChange({ startDate, endDate });
    setShowCustom(false);
  };

  const handleCustomToggle = () => {
    setShowCustom(!showCustom);
  };

  const handleRangeChange = (dates: [Dayjs | null, Dayjs | null] | null) => {
    if (dates && dates[0] && dates[1]) {
      const startDate = dates[0].startOf('day').toDate();
      const endDate = dates[1].endOf('day').toDate();
      onChange({ startDate, endDate });
      setShowCustom(false);
    }
  };

  return (
    <div className="space-y-3">
      {/* Preset buttons */}
      <Space wrap>
        {presets.map(({ key, label, days }) => (
          <Button
            key={key}
            type={activePreset === key && !showCustom ? 'primary' : 'default'}
            onClick={() => handlePresetClick(days)}
            disabled={disabled}
            size="small"
          >
            {label}
          </Button>
        ))}

        <Button
          type={activePreset === 'custom' || showCustom ? 'primary' : 'default'}
          onClick={handleCustomToggle}
          disabled={disabled}
          size="small"
        >
          自定义
        </Button>
      </Space>

      {/* Custom date picker */}
      {showCustom && (
        <div className="rounded-lg border border-stone-700 bg-stone-800/50 p-3">
          <RangePicker
            value={[dayjs(value.startDate), dayjs(value.endDate)]}
            onChange={handleRangeChange}
            disabled={disabled}
            disabledDate={(current) => current && current > dayjs().endOf('day')}
            format="YYYY-MM-DD"
            allowClear={false}
          />
        </div>
      )}

      {/* Current range display */}
      <Text type="secondary" className="block text-sm">
        显示从 <Text strong>{value.startDate.toLocaleDateString('zh-CN')}</Text> 到{' '}
        <Text strong>{value.endDate.toLocaleDateString('zh-CN')}</Text> 的活动
      </Text>
    </div>
  );
}
