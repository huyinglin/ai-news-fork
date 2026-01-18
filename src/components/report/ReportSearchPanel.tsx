/**
 * Report Search Panel Component
 * SignalRank Dark Theme - Emerald Accent
 */

'use client';

import { Calendar, Search, X } from 'lucide-react';

export interface ReportFilters {
  search: string;
  dateFrom: Date | undefined;
  dateTo: Date | undefined;
  hasChanges: boolean | undefined;
}

interface ReportSearchPanelProps {
  filters: ReportFilters;
  onFiltersChange: (filters: ReportFilters) => void;
}

const statusFilters = [
  { value: 'all', label: '全部' },
  { value: 'changed', label: '有变更' },
  { value: 'unchanged', label: '无变更' },
] as const;

export function ReportSearchPanel({ filters, onFiltersChange }: ReportSearchPanelProps) {
  const handleSearchChange = (value: string) => {
    onFiltersChange({ ...filters, search: value });
  };

  const handleDateFromChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    onFiltersChange({
      ...filters,
      dateFrom: value ? new Date(value) : undefined,
    });
  };

  const handleDateToChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    onFiltersChange({
      ...filters,
      dateTo: value ? new Date(value) : undefined,
    });
  };

  const handleStatusChange = (value: string) => {
    let hasChanges: boolean | undefined;
    if (value === 'changed') {
      hasChanges = true;
    } else if (value === 'unchanged') {
      hasChanges = false;
    } else {
      hasChanges = undefined;
    }
    onFiltersChange({ ...filters, hasChanges });
  };

  const handleClearFilters = () => {
    onFiltersChange({
      search: '',
      dateFrom: undefined,
      dateTo: undefined,
      hasChanges: undefined,
    });
  };

  const hasActiveFilters =
    filters.search || filters.dateFrom || filters.dateTo || filters.hasChanges !== undefined;

  const getStatusValue = () => {
    if (filters.hasChanges === true) return 'changed';
    if (filters.hasChanges === false) return 'unchanged';
    return 'all';
  };

  const formatDateForInput = (date: Date | undefined) => {
    if (!date) return '';
    return date.toISOString().split('T')[0];
  };

  return (
    <div
      className="space-y-4 rounded-xl p-4"
      style={{
        background: '#111111',
        border: '1px solid #1a1a1a',
      }}
    >
      {/* Search and Date */}
      <div className="flex flex-col gap-4 sm:flex-row">
        {/* Search input */}
        <div className="relative flex-1">
          <Search
            className="absolute left-3 top-1/2 size-4 -translate-y-1/2"
            style={{ color: '#52525b' }}
          />
          <input
            type="text"
            placeholder="搜索报告标题或内容..."
            value={filters.search}
            onChange={(e) => handleSearchChange(e.target.value)}
            className="w-full rounded-lg py-2.5 pl-9 pr-4 text-sm transition-all focus:outline-none"
            style={{
              background: '#0a0a0a',
              border: '1px solid #27272a',
              color: '#fafafa',
            }}
            onFocus={(e) => {
              e.currentTarget.style.borderColor = '#10b981';
              e.currentTarget.style.boxShadow = '0 0 0 2px rgba(16, 185, 129, 0.2)';
            }}
            onBlur={(e) => {
              e.currentTarget.style.borderColor = '#27272a';
              e.currentTarget.style.boxShadow = 'none';
            }}
          />
        </div>

        {/* Date range */}
        <div className="flex items-center gap-2">
          <div className="relative">
            <Calendar
              className="absolute left-3 top-1/2 size-4 -translate-y-1/2"
              style={{ color: '#52525b' }}
            />
            <input
              type="date"
              value={formatDateForInput(filters.dateFrom)}
              onChange={handleDateFromChange}
              className="w-[140px] rounded-lg py-2.5 pl-9 pr-3 text-sm transition-all focus:outline-none"
              style={{
                background: '#0a0a0a',
                border: '1px solid #27272a',
                color: '#fafafa',
                colorScheme: 'dark',
              }}
              title="开始日期"
              onFocus={(e) => {
                e.currentTarget.style.borderColor = '#10b981';
                e.currentTarget.style.boxShadow = '0 0 0 2px rgba(16, 185, 129, 0.2)';
              }}
              onBlur={(e) => {
                e.currentTarget.style.borderColor = '#27272a';
                e.currentTarget.style.boxShadow = 'none';
              }}
            />
          </div>
          <span style={{ color: '#52525b' }}>至</span>
          <input
            type="date"
            value={formatDateForInput(filters.dateTo)}
            onChange={handleDateToChange}
            className="w-[140px] rounded-lg py-2.5 px-3 text-sm transition-all focus:outline-none"
            style={{
              background: '#0a0a0a',
              border: '1px solid #27272a',
              color: '#fafafa',
              colorScheme: 'dark',
            }}
            title="结束日期"
            onFocus={(e) => {
              e.currentTarget.style.borderColor = '#10b981';
              e.currentTarget.style.boxShadow = '0 0 0 2px rgba(16, 185, 129, 0.2)';
            }}
            onBlur={(e) => {
              e.currentTarget.style.borderColor = '#27272a';
              e.currentTarget.style.boxShadow = 'none';
            }}
          />
        </div>
      </div>

      {/* Status filter and clear button */}
      <div className="flex items-center justify-between">
        <div className="flex gap-1 rounded-xl p-1" style={{ background: '#0a0a0a' }}>
          {statusFilters.map((filter) => (
            <button
              key={filter.value}
              onClick={() => handleStatusChange(filter.value)}
              className="rounded-lg px-4 py-2 text-sm font-medium transition-all"
              style={{
                background:
                  getStatusValue() === filter.value ? 'rgba(16, 185, 129, 0.15)' : 'transparent',
                border:
                  getStatusValue() === filter.value
                    ? '1px solid rgba(16, 185, 129, 0.3)'
                    : '1px solid transparent',
                color: getStatusValue() === filter.value ? '#10b981' : '#71717a',
              }}
            >
              {filter.label}
            </button>
          ))}
        </div>

        {hasActiveFilters && (
          <button
            onClick={handleClearFilters}
            className="flex items-center gap-1 rounded-lg px-3 py-1.5 text-sm transition-colors"
            style={{ color: '#71717a' }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = '#1a1a1a';
              e.currentTarget.style.color = '#fafafa';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'transparent';
              e.currentTarget.style.color = '#71717a';
            }}
          >
            <X className="size-4" />
            清除筛选
          </button>
        )}
      </div>
    </div>
  );
}
