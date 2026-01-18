/**
 * Search Bar Component for arXiv
 * Uses Ant Design Input, Button, Select, DatePicker
 */

'use client';

import { Button, Card, DatePicker, Input, Select, Space, Typography } from 'antd';
import type dayjs from 'dayjs';
import { Filter, Search, X } from 'lucide-react';
import { useState } from 'react';

const { Text } = Typography;
const { RangePicker } = DatePicker;

interface SearchFilters {
  keyword: string;
  category: string;
  startDate: string;
  endDate: string;
}

interface SearchBarProps {
  onSearch: (filters: SearchFilters) => void;
  onClear: () => void;
  isSearching?: boolean;
}

const CATEGORIES = [
  { value: '', label: '全部分类' },
  { value: 'cs.AI', label: 'cs.AI - 人工智能' },
  { value: 'cs.LG', label: 'cs.LG - 机器学习' },
  { value: 'cs.CL', label: 'cs.CL - 计算语言学' },
  { value: 'cs.CV', label: 'cs.CV - 计算机视觉' },
];

export function SearchBar({ onSearch, onClear, isSearching }: SearchBarProps) {
  const [keyword, setKeyword] = useState('');
  const [category, setCategory] = useState('');
  const [dateRange, setDateRange] = useState<[dayjs.Dayjs | null, dayjs.Dayjs | null] | null>(null);
  const [showFilters, setShowFilters] = useState(false);

  const startDate = dateRange?.[0]?.format('YYYY-MM-DD') ?? '';
  const endDate = dateRange?.[1]?.format('YYYY-MM-DD') ?? '';
  const hasFilters = keyword || category || startDate || endDate;

  const handleSearch = () => {
    if (!hasFilters) return;
    onSearch({ keyword, category, startDate, endDate });
  };

  const handleClear = () => {
    setKeyword('');
    setCategory('');
    setDateRange(null);
    onClear();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleSearch();
    }
  };

  return (
    <Space orientation="vertical" className="w-full" size="middle">
      {/* Main search row */}
      <Space.Compact className="w-full">
        <Input
          placeholder="搜索论文标题、摘要..."
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          onKeyDown={handleKeyDown}
          prefix={<Search className="size-4 text-stone-500" />}
          allowClear
          className="flex-1"
        />
        <Button
          icon={<Filter className="size-4" />}
          type={showFilters ? 'primary' : 'default'}
          onClick={() => setShowFilters(!showFilters)}
        />
        <Button type="primary" onClick={handleSearch} disabled={!hasFilters} loading={isSearching}>
          搜索
        </Button>
        {hasFilters && <Button icon={<X className="size-4" />} onClick={handleClear} danger />}
      </Space.Compact>

      {/* Filter row */}
      {showFilters && (
        <Card size="small" styles={{ body: { padding: 16 } }}>
          <Space wrap size="middle">
            <div>
              <Text type="secondary" className="mb-2 block text-xs">
                分类
              </Text>
              <Select
                value={category}
                onChange={setCategory}
                options={CATEGORIES}
                style={{ width: 180 }}
                placeholder="选择分类"
              />
            </div>
            <div>
              <Text type="secondary" className="mb-2 block text-xs">
                日期范围
              </Text>
              <RangePicker
                value={dateRange}
                onChange={(dates) => setDateRange(dates)}
                format="YYYY-MM-DD"
                allowClear
              />
            </div>
          </Space>
        </Card>
      )}
    </Space>
  );
}
