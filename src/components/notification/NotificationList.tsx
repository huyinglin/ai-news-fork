/**
 * Notification List Component
 * Uses Ant Design List, Card, Button, Tag, Empty, Skeleton, Alert
 */

'use client';

import { Alert, Button, Card, Empty, List, Skeleton, Tag, Typography } from 'antd';
import { Bell, CheckCheck, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { api } from '~/trpc/react';
import { NotificationStatus } from '../../../generated/prisma';

const { Text, Title } = Typography;

export function NotificationList() {
  const router = useRouter();
  const { data, fetchNextPage, hasNextPage, isFetchingNextPage, isLoading, isError, error } =
    api.notification.list.useInfiniteQuery(
      { limit: 20 },
      {
        getNextPageParam: (lastPage) => lastPage.nextCursor,
      }
    );

  const utils = api.useUtils();

  const markAsRead = api.notification.markAsRead.useMutation({
    onSuccess: () => {
      void utils.notification.list.invalidate();
      void utils.notification.unreadCount.invalidate();
    },
  });

  const markAllAsRead = api.notification.markAllAsRead.useMutation({
    onSuccess: () => {
      void utils.notification.list.invalidate();
      void utils.notification.unreadCount.invalidate();
    },
  });

  const deleteNotification = api.notification.delete.useMutation({
    onSuccess: () => {
      void utils.notification.list.invalidate();
      void utils.notification.unreadCount.invalidate();
    },
  });

  const isUnread = (status: NotificationStatus) => status === NotificationStatus.SENT;

  if (isLoading) {
    return (
      <div className="space-y-3">
        {[1, 2, 3].map((i) => (
          <Card key={i} styles={{ body: { padding: 20 } }}>
            <Skeleton active avatar={{ shape: 'square', size: 40 }} paragraph={{ rows: 2 }} />
          </Card>
        ))}
      </div>
    );
  }

  if (isError) {
    return <Alert type="error" showIcon title="加载失败" description={error.message} />;
  }

  const notifications = data?.pages.flatMap((page) => page.items) ?? [];
  const hasUnread = notifications.some((n) => isUnread(n.status));
  const unreadCount = notifications.filter((n) => isUnread(n.status)).length;

  const handleItemClick = (notification: (typeof notifications)[0]) => {
    if (isUnread(notification.status)) {
      markAsRead.mutate({ id: notification.id });
    }
    router.push(`/reports/${notification.reportId}`);
  };

  return (
    <div className="space-y-6">
      {/* Action Bar */}
      <Card styles={{ body: { padding: '12px 20px' } }}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Text type="secondary">
              共 <Text strong>{notifications.length}</Text> 条通知
            </Text>
            {unreadCount > 0 && (
              <>
                <div className="h-4 w-px bg-stone-700" />
                <Text>
                  <Text strong style={{ color: '#F59E0B' }}>
                    {unreadCount}
                  </Text>
                  <Text type="secondary"> 条未读</Text>
                </Text>
              </>
            )}
          </div>
          {hasUnread && (
            <Button
              type="link"
              icon={<CheckCheck className="size-4" />}
              onClick={() => markAllAsRead.mutate()}
              loading={markAllAsRead.isPending}
              style={{ color: '#F59E0B' }}
            >
              全部已读
            </Button>
          )}
        </div>
      </Card>

      {/* Notifications list */}
      {notifications.length === 0 ? (
        <Card styles={{ body: { padding: '64px 20px' } }}>
          <Empty
            image={<Bell className="mx-auto size-16 text-stone-500" />}
            description={
              <div className="mt-4">
                <Title level={5} style={{ marginBottom: 8 }}>
                  暂无通知
                </Title>
                <Text type="secondary">当报告生成时，您将在此收到通知</Text>
              </div>
            }
          />
        </Card>
      ) : (
        <List
          dataSource={notifications}
          renderItem={(notification, index) => {
            const unread = isUnread(notification.status);
            return (
              <List.Item key={`${notification.id}-${index}`} className="!border-0 !p-0 mb-3">
                <Card
                  hoverable
                  className="w-full cursor-pointer transition-all"
                  onClick={() => handleItemClick(notification)}
                  styles={{
                    body: { padding: 20 },
                  }}
                  style={{
                    background: unread
                      ? 'linear-gradient(135deg, rgba(245, 158, 11, 0.1) 0%, rgba(180, 83, 9, 0.06) 100%)'
                      : undefined,
                    borderLeft: unread ? '3px solid #F59E0B' : '3px solid transparent',
                  }}
                >
                  <div className="flex items-start gap-4">
                    {/* Icon */}
                    <div
                      className="flex size-10 shrink-0 items-center justify-center rounded-lg"
                      style={{
                        background: unread ? 'rgba(245, 158, 11, 0.18)' : 'rgba(68, 64, 60, 0.6)',
                      }}
                    >
                      <Bell className={`size-5 ${unread ? 'text-amber-400' : 'text-stone-400'}`} />
                    </div>

                    {/* Content */}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <Text strong className="line-clamp-1">
                          {notification.report?.title ?? '新报告'}
                        </Text>
                        {unread && (
                          <Tag color="warning" className="shrink-0">
                            新
                          </Tag>
                        )}
                      </div>
                      <Text type="secondary" className="mt-1.5 line-clamp-2 block text-sm">
                        {notification.report?.summary ?? '有一份新报告已生成'}
                      </Text>
                      <Text
                        type="secondary"
                        className="mt-2 block text-xs"
                        style={{ color: '#52525b' }}
                      >
                        {new Date(notification.createdAt).toLocaleString('zh-CN', {
                          month: '2-digit',
                          day: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </Text>
                    </div>

                    {/* Delete button */}
                    <Button
                      type="text"
                      danger
                      size="small"
                      icon={<Trash2 className="size-4" />}
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteNotification.mutate({ id: notification.id });
                      }}
                      loading={deleteNotification.isPending}
                      className="opacity-0 group-hover:opacity-100 transition-opacity"
                    />
                  </div>
                </Card>
              </List.Item>
            );
          }}
        />
      )}

      {/* Load more */}
      {hasNextPage && (
        <div className="flex justify-center pt-4">
          <Button onClick={() => fetchNextPage()} loading={isFetchingNextPage}>
            {isFetchingNextPage ? '加载中...' : '加载更多'}
          </Button>
        </div>
      )}
    </div>
  );
}
