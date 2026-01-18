/**
 * Search Bar Component for Twitter
 * Uses Ant Design Input, Button, DatePicker
 */

'use client';

import { Button, Card, DatePicker, Input, Space, Typography } from 'antd';
import type dayjs from 'dayjs';
import { Calendar, Search, User, X } from 'lucide-react';
import { useState } from 'react';

const { Text } = Typography;

interface SearchFilters {
  keyword: string;
  username: string;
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
  const [username, setUsername] = useState('');
  const [startDate, setStartDate] = useState<dayjs.Dayjs | null>(null);
  const [endDate, setEndDate] = useState<dayjs.Dayjs | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const hasFilters = keyword || username || startDate || endDate;

  const handleSearch = () => {
    if (hasFilters) {
      onSearch({
        keyword,
        username,
        startDate: startDate?.format('YYYY-MM-DD') ?? '',
        endDate: endDate?.format('YYYY-MM-DD') ?? '',
      });
    }
  };

  const handleClear = () => {
    setKeyword('');
    setUsername('');
    setStartDate(null);
    setEndDate(null);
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
          placeholder="搜索推文..."
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          onKeyDown={handleKeyDown}
          prefix={<Search className="size-4 text-stone-500" />}
          allowClear
          className="flex-1"
        />
        <Button
          type={showAdvanced ? 'primary' : 'default'}
          onClick={() => setShowAdvanced(!showAdvanced)}
        >
          高级筛选
        </Button>
        {hasFilters && <Button icon={<X className="size-4" />} onClick={handleClear} danger />}
        <Button type="primary" onClick={handleSearch} disabled={!hasFilters} loading={isSearching}>
          搜索
        </Button>
      </Space.Compact>

      {/* Advanced filters */}
      {showAdvanced && (
        <Card size="small" styles={{ body: { padding: 16 } }}>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {/* Username filter */}
            <div>
              <Text type="secondary" className="mb-2 flex items-center gap-1.5 text-xs">
                <User className="size-3" />
                用户名
              </Text>
              <Input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="@username"
                allowClear
              />
            </div>

            {/* Start date */}
            <div>
              <Text type="secondary" className="mb-2 flex items-center gap-1.5 text-xs">
                <Calendar className="size-3" />
                开始日期
              </Text>
              <DatePicker
                value={startDate}
                onChange={setStartDate}
                format="YYYY-MM-DD"
                className="w-full"
                allowClear
              />
            </div>

            {/* End date */}
            <div>
              <Text type="secondary" className="mb-2 flex items-center gap-1.5 text-xs">
                <Calendar className="size-3" />
                结束日期
              </Text>
              <DatePicker
                value={endDate}
                onChange={setEndDate}
                format="YYYY-MM-DD"
                className="w-full"
                allowClear
              />
            </div>
          </div>
        </Card>
      )}
    </Space>
  );
}
