/**
 * Cycle Selector Component
 * T085: Reusable component for selecting update cycle
 * Refactored to use Ant Design Tabs
 */

'use client';

import { Tabs } from 'antd';

type UpdateCycle = 'DAILY' | 'WEEKLY';

interface CycleSelectorProps {
  value: UpdateCycle;
  onChange: (cycle: UpdateCycle) => void;
  disabled?: boolean;
  size?: 'sm' | 'md';
}

export function CycleSelector({
  value,
  onChange,
  disabled = false,
  size = 'md',
}: CycleSelectorProps) {
  return (
    <Tabs
      activeKey={value}
      onChange={(key) => onChange(key as UpdateCycle)}
      size={size === 'sm' ? 'small' : 'middle'}
      style={disabled ? { pointerEvents: 'none', opacity: 0.5 } : undefined}
      items={[
        { key: 'DAILY', label: '每日' },
        { key: 'WEEKLY', label: '每周' },
      ]}
    />
  );
}
