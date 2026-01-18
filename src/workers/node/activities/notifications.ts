/**
 * System Notification Activities
 */

import { getRedisPublisher } from '~/lib/progress-pubsub';
import { db } from '~/server/db';

export interface CreateNotificationInput {
  type: 'success' | 'warning' | 'error' | 'info';
  title: string;
  message: string;
  source: 'youtube_sync' | 'youtube_process' | 'system';
  sourceId?: string;
  actionUrl?: string;
  expiresInMinutes?: number;
}

export async function createNotification(input: CreateNotificationInput): Promise<string> {
  const notification = await db.systemNotification.create({
    data: {
      type: input.type,
      title: input.title,
      message: input.message,
      source: input.source,
      sourceId: input.sourceId,
      actionUrl: input.actionUrl,
      expiresAt: input.expiresInMinutes
        ? new Date(Date.now() + input.expiresInMinutes * 60 * 1000)
        : null,
    },
  });

  // Publish to Redis for real-time delivery
  try {
    const publisher = getRedisPublisher();
    await publisher.publish(
      'system:notifications',
      JSON.stringify({
        id: notification.id,
        type: notification.type,
        title: notification.title,
        message: notification.message,
        actionUrl: notification.actionUrl,
        createdAt: notification.createdAt.toISOString(),
      })
    );
  } catch (error) {
    console.warn('[Notifications] Failed to publish to Redis:', error);
  }

  console.info('[Notifications] Created notification', {
    id: notification.id,
    type: input.type,
    title: input.title,
  });

  return notification.id;
}

export async function getUnreadNotifications(limit = 20): Promise<
  Array<{
    id: string;
    type: string;
    title: string;
    message: string;
    actionUrl: string | null;
    createdAt: Date;
  }>
> {
  return db.systemNotification.findMany({
    where: {
      isRead: false,
      isDismissed: false,
      OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
    },
    orderBy: { createdAt: 'desc' },
    take: limit,
    select: {
      id: true,
      type: true,
      title: true,
      message: true,
      actionUrl: true,
      createdAt: true,
    },
  });
}

export async function markNotificationRead(id: string): Promise<void> {
  await db.systemNotification.update({
    where: { id },
    data: { isRead: true },
  });
}

export async function dismissNotification(id: string): Promise<void> {
  await db.systemNotification.update({
    where: { id },
    data: { isDismissed: true },
  });
}

// ============================================
// Notification Helpers for YouTube
// ============================================

export async function notifySyncComplete(params: {
  syncLogId: string;
  successChannels: number;
  failedChannels: number;
  totalChannels: number;
  newVideosFound: number;
}): Promise<void> {
  const { successChannels, failedChannels, totalChannels, newVideosFound } = params;

  let type: 'success' | 'warning' | 'error' = 'success';
  let title: string;
  let message: string;

  if (failedChannels === totalChannels) {
    type = 'error';
    title = 'YouTube 同步失败';
    message = `所有 ${totalChannels} 个频道同步失败`;
  } else if (failedChannels > 0) {
    type = 'warning';
    title = 'YouTube 同步完成（部分失败）';
    message = `${successChannels}/${totalChannels} 频道成功，发现 ${newVideosFound} 个新视频`;
  } else {
    title = 'YouTube 同步完成';
    message = `${successChannels} 个频道同步成功，发现 ${newVideosFound} 个新视频`;
  }

  await createNotification({
    type,
    title,
    message,
    source: 'youtube_sync',
    sourceId: params.syncLogId,
    actionUrl: '/youtube/logs',
  });
}

export async function notifyProcessingComplete(params: {
  batchId: string;
  processedCount: number;
  failedCount: number;
  totalCost: number;
}): Promise<void> {
  const { processedCount, failedCount, totalCost } = params;

  let type: 'success' | 'warning' | 'error' = 'success';
  let title: string;
  let message: string;

  if (processedCount === 0 && failedCount > 0) {
    type = 'error';
    title = '视频处理失败';
    message = `${failedCount} 个视频处理失败`;
  } else if (failedCount > 0) {
    type = 'warning';
    title = '视频处理完成（部分失败）';
    message = `处理 ${processedCount} 个视频，${failedCount} 个失败，消耗 ¥${totalCost.toFixed(2)}`;
  } else {
    title = '视频处理完成';
    message = `成功处理 ${processedCount} 个视频，消耗 ¥${totalCost.toFixed(2)}`;
  }

  await createNotification({
    type,
    title,
    message,
    source: 'youtube_process',
    sourceId: params.batchId,
    actionUrl: '/youtube/logs',
  });
}

export async function notifyBudgetExceeded(dailyBudget: number): Promise<void> {
  await createNotification({
    type: 'error',
    title: '已达到每日预算上限',
    message: `每日预算 ¥${dailyBudget.toFixed(2)} 已用完，处理已暂停`,
    source: 'youtube_process',
    actionUrl: '/youtube/settings',
  });
}

export async function notifyRateLimitHit(): Promise<void> {
  await createNotification({
    type: 'warning',
    title: 'API 限流',
    message: '检测到 DashScope API 限流，已自动降低并发',
    source: 'youtube_process',
    expiresInMinutes: 30, // Auto-expire after 30 minutes
  });
}
