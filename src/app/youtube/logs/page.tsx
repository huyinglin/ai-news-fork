/**
 * YouTube Logs Page
 * Feature: 009-youtube-analysis
 *
 * Displays sync and processing logs for YouTube video analysis
 */

import { Skeleton } from 'antd';
import { Suspense } from 'react';
import { SyncLogList } from '~/components/youtube/logs/SyncLogList';

export const metadata = {
  title: 'YouTube 处理日志 - GitHub Sentinel',
};

export default function YouTubeLogsPage() {
  return (
    <div className="container mx-auto py-6 px-4">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">YouTube 处理日志</h1>
          <p className="text-muted-foreground mt-1">查看同步和视频处理的详细日志</p>
        </div>
      </div>

      <Suspense fallback={<LogListSkeleton />}>
        <SyncLogList />
      </Suspense>
    </div>
  );
}

function LogListSkeleton() {
  return (
    <div className="space-y-4">
      {[1, 2, 3].map((i) => (
        <div key={i} className="border rounded-lg p-4">
          <Skeleton.Input active size="small" style={{ width: 192, height: 24, marginBottom: 8 }} />
          <Skeleton.Input active size="small" style={{ width: 384, height: 16 }} />
        </div>
      ))}
    </div>
  );
}
