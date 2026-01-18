/**
 * Channel Filter Component
 * Feature: 009-youtube-analysis
 */

'use client';

import { Select, Typography } from 'antd';

const { Text } = Typography;

interface Channel {
  id: string;
  channelId: string;
  channelName: string;
  thumbnailUrl: string | null;
}

interface ChannelFilterProps {
  channels: Channel[];
  value: string | undefined;
  onChange: (value: string | undefined) => void;
}

export function ChannelFilter({ channels, value, onChange }: ChannelFilterProps) {
  const options = [
    { value: '', label: '全部频道' },
    ...channels.map((channel) => ({
      value: channel.id,
      label: channel.channelName,
    })),
  ];

  return (
    <div className="flex items-center gap-2">
      <Text type="secondary" className="text-sm">
        频道:
      </Text>
      <Select
        value={value ?? ''}
        onChange={(val) => onChange(val || undefined)}
        options={options}
        style={{ minWidth: 160 }}
        size="small"
      />
    </div>
  );
}
