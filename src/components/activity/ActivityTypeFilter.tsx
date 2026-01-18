/**
 * ActivityTypeFilter Component
 * T18: Filter activities by type (commits, issues, PRs)
 */

'use client';

import { Badge, Button, Space } from 'antd';
import type { ActivityType } from './ActivityItem';

export interface ActivityTypeFilterProps {
  selected: ActivityType[];
  onChange: (types: ActivityType[]) => void;
  counts?: {
    COMMIT: number;
    ISSUE: number;
    PULL_REQUEST: number;
  };
  disabled?: boolean;
}

const filterOptions: { type: ActivityType; label: string; icon: React.ReactNode }[] = [
  {
    type: 'COMMIT',
    label: 'Commits',
    icon: (
      <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 16 16" aria-hidden="true">
        <path d="M11.93 8.5a4.002 4.002 0 0 1-7.86 0H.75a.75.75 0 0 1 0-1.5h3.32a4.002 4.002 0 0 1 7.86 0h3.32a.75.75 0 0 1 0 1.5Zm-1.43-.75a2.5 2.5 0 1 0-5 0 2.5 2.5 0 0 0 5 0Z" />
      </svg>
    ),
  },
  {
    type: 'ISSUE',
    label: 'Issues',
    icon: (
      <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 16 16" aria-hidden="true">
        <path d="M8 9.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z" />
        <path d="M8 0a8 8 0 1 1 0 16A8 8 0 0 1 8 0ZM1.5 8a6.5 6.5 0 1 0 13 0 6.5 6.5 0 0 0-13 0Z" />
      </svg>
    ),
  },
  {
    type: 'PULL_REQUEST',
    label: 'Pull Requests',
    icon: (
      <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 16 16" aria-hidden="true">
        <path d="M1.5 3.25a2.25 2.25 0 1 1 3 2.122v5.256a2.251 2.251 0 1 1-1.5 0V5.372A2.25 2.25 0 0 1 1.5 3.25Zm5.677-.177L9.573.677A.25.25 0 0 1 10 .854V2.5h1A2.5 2.5 0 0 1 13.5 5v5.628a2.251 2.251 0 1 1-1.5 0V5a1 1 0 0 0-1-1h-1v1.646a.25.25 0 0 1-.427.177L7.177 3.427a.25.25 0 0 1 0-.354ZM3.75 2.5a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Zm0 9.5a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Zm8.25.75a.75.75 0 1 0 1.5 0 .75.75 0 0 0-1.5 0Z" />
      </svg>
    ),
  },
];

export function ActivityTypeFilter({
  selected,
  onChange,
  counts,
  disabled = false,
}: ActivityTypeFilterProps) {
  const handleToggle = (type: ActivityType) => {
    if (disabled) return;

    if (selected.includes(type)) {
      // Remove type (but keep at least one selected)
      if (selected.length > 1) {
        onChange(selected.filter((t) => t !== type));
      }
    } else {
      // Add type
      onChange([...selected, type]);
    }
  };

  const handleSelectAll = () => {
    if (disabled) return;
    onChange(['COMMIT', 'ISSUE', 'PULL_REQUEST']);
  };

  const allSelected = selected.length === 3;

  return (
    <Space wrap>
      {/* All button */}
      <Button
        type={allSelected ? 'primary' : 'default'}
        onClick={handleSelectAll}
        disabled={disabled || allSelected}
        size="small"
        shape="round"
      >
        全部
      </Button>

      {/* Type filters */}
      {filterOptions.map(({ type, label, icon }) => {
        const isSelected = selected.includes(type);
        const count = counts?.[type];

        return (
          <Badge key={type} count={count} size="small" offset={[-5, 0]}>
            <Button
              type={isSelected ? 'primary' : 'default'}
              onClick={() => handleToggle(type)}
              disabled={disabled}
              size="small"
              shape="round"
              icon={icon}
            >
              {label}
            </Button>
          </Badge>
        );
      })}
    </Space>
  );
}
