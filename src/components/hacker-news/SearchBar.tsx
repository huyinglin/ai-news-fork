/**
 * Search Bar Component for Hacker News
 * Uses Ant Design Input, Button, DatePicker
 */

'use client';

import { Button, Card, DatePicker, Input, Space, Typography } from 'antd';
import type dayjs from 'dayjs';
import { Calendar, Search, X } from 'lucide-react';
import { useState } from 'react';

const { Text } = Typography;
const { RangePicker } = DatePicker;

interface SearchFilters {
  keyword: string;
  startDate: string;
  endDate: string;
}

interface SearchBarProps {
  onSearch: (filters: SearchFilters) => void;
  onClear: () => void;
  isSearching?: boolean;
}

export function SearchBar({ onSearch, onClear, isSearching }: SearchBarProps) {
  const [keyword, setKeyword] = useState('');
  const [dateRange, setDateRange] = useState<[dayjs.Dayjs | null, dayjs.Dayjs | null] | null>(null);
  const [showDateFilter, setShowDateFilter] = useState(false);

  const startDate = dateRange?.[0]?.format('YYYY-MM-DD') ?? '';
  const endDate = dateRange?.[1]?.format('YYYY-MM-DD') ?? '';
  const hasFilters = keyword || startDate || endDate;

  const handleSearch = () => {
    if (hasFilters) {
      onSearch({ keyword, startDate, endDate });
    }
  };

  const handleClear = () => {
    setKeyword('');
    setDateRange(null);
    onClear();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && hasFilters) {
      handleSearch();
    }
  };

  return (
    <Card size="small" styles={{ body: { padding: 16 } }}>
      <Space orientation="vertical" className="w-full" size="middle">
        <Space.Compact className="w-full">
          <Input
            placeholder="搜索新闻标题或摘要..."
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            onKeyDown={handleKeyDown}
            prefix={<Search className="size-4 text-stone-500" />}
            allowClear
            className="flex-1"
          />
          <Button
            icon={<Calendar className="size-4" />}
            type={showDateFilter ? 'primary' : 'default'}
            onClick={() => setShowDateFilter(!showDateFilter)}
          />
          <Button
            type="primary"
            onClick={handleSearch}
            disabled={!hasFilters}
            loading={isSearching}
            icon={!isSearching && <Search className="size-4" />}
          >
            搜索
          </Button>
          {hasFilters && <Button icon={<X className="size-4" />} onClick={handleClear} danger />}
        </Space.Compact>

        {showDateFilter && (
          <Space align="center">
            <Text type="secondary" className="text-sm">
              发布时间
            </Text>
            <RangePicker
              value={dateRange}
              onChange={(dates) => setDateRange(dates)}
              format="YYYY-MM-DD"
              allowClear
            />
          </Space>
        )}
      </Space>
    </Card>
  );
}
