/**
 * Notification Bell Component
 * Modern dark theme with custom scrollbar
 */

'use client';

import { Badge, Button, Popover, Skeleton } from 'antd';
import { Bell, ChevronRight, Inbox } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api } from '~/trpc/react';
import { NotificationStatus } from '../../../generated/prisma';

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const router = useRouter();

  const { data: unreadData } = api.notification.unreadCount.useQuery(undefined, {
    refetchInterval: 30000,
  });

  const { data: notificationsData, isLoading } = api.notification.list.useQuery(
    { limit: 5, unreadOnly: false },
    { enabled: open }
  );

  const utils = api.useUtils();

  const markAsRead = api.notification.markAsRead.useMutation({
    onSuccess: () => {
      void utils.notification.unreadCount.invalidate();
      void utils.notification.list.invalidate();
    },
  });

  const markAllAsRead = api.notification.markAllAsRead.useMutation({
    onSuccess: () => {
      void utils.notification.unreadCount.invalidate();
      void utils.notification.list.invalidate();
    },
  });

  const unreadCount = unreadData?.count ?? 0;
  const notifications = notificationsData?.items ?? [];

  const isUnread = (status: NotificationStatus) => status === NotificationStatus.SENT;

  const handleItemClick = (notification: (typeof notifications)[0]) => {
    if (isUnread(notification.status)) {
      markAsRead.mutate({ id: notification.id });
    }
    setOpen(false);
    router.push(`/reports/${notification.reportId}`);
  };

  const content = (
    <div className="w-[360px]">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3.5">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-stone-50">通知</span>
          {unreadCount > 0 && (
            <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-500/25 px-1.5 text-xs font-semibold text-amber-400">
              {unreadCount}
            </span>
          )}
        </div>
        {unreadCount > 0 && (
          <button
            onClick={() => markAllAsRead.mutate()}
            disabled={markAllAsRead.isPending}
            className="text-xs font-medium text-amber-400 transition-colors hover:text-amber-300 disabled:opacity-50"
          >
            {markAllAsRead.isPending ? '处理中...' : '全部已读'}
          </button>
        )}
      </div>

      {/* Divider */}
      <div className="h-px bg-gradient-to-r from-transparent via-stone-700/60 to-transparent" />

      {/* List with custom scrollbar */}
      <div className="notification-scroll max-h-[380px] overflow-y-auto">
        {isLoading ? (
          <div className="space-y-1 p-2">
            {[1, 2, 3].map((i) => (
              <div key={i} className="rounded-lg p-3">
                <Skeleton active paragraph={{ rows: 2 }} title={{ width: '60%' }} />
              </div>
            ))}
          </div>
        ) : notifications.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-stone-800">
              <Inbox className="h-6 w-6 text-stone-500" />
            </div>
            <p className="text-sm text-stone-400">暂无通知</p>
          </div>
        ) : (
          <div className="p-2">
            {notifications.map((item) => {
              const unread = isUnread(item.status);
              return (
                <div
                  key={item.id}
                  onClick={() => handleItemClick(item)}
                  className="group relative cursor-pointer rounded-lg p-3 transition-all duration-200 hover:bg-stone-800/70"
                  style={{
                    background: unread ? 'rgba(245, 158, 11, 0.08)' : 'transparent',
                  }}
                >
                  {/* Unread indicator */}
                  {unread && (
                    <div className="absolute left-0 top-1/2 h-8 w-1 -translate-y-1/2 rounded-r-full bg-amber-500" />
                  )}

                  <div className="flex items-start gap-3">
                    {/* Icon */}
                    <div
                      className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                      style={{
                        background: unread ? 'rgba(245, 158, 11, 0.18)' : 'rgba(68, 64, 60, 0.6)',
                      }}
                    >
                      <Bell className={`h-4 w-4 ${unread ? 'text-amber-400' : 'text-stone-400'}`} />
                    </div>

                    {/* Content */}
                    <div className="min-w-0 flex-1">
                      <p
                        className={`line-clamp-1 text-sm font-medium ${unread ? 'text-stone-50' : 'text-stone-200'}`}
                      >
                        {item.report?.title ?? '新报告'}
                      </p>
                      <p className="mt-1 line-clamp-2 text-xs text-stone-400">
                        {item.report?.summary ?? '有一份新报告等待查看'}
                      </p>
                      <p className="mt-1.5 text-[11px] text-stone-500">
                        {new Date(item.createdAt).toLocaleDateString('zh-CN', {
                          month: 'numeric',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                    </div>

                    {/* Arrow on hover */}
                    <ChevronRight className="mt-2 h-4 w-4 text-stone-500 opacity-0 transition-opacity group-hover:opacity-100" />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Divider */}
      <div className="h-px bg-gradient-to-r from-transparent via-stone-700/60 to-transparent" />

      {/* Footer */}
      <div className="p-2">
        <Link href="/notifications" onClick={() => setOpen(false)}>
          <button className="flex w-full items-center justify-center gap-1 rounded-lg py-2.5 text-sm font-medium text-amber-400 transition-colors hover:bg-amber-500/10">
            查看全部通知
            <ChevronRight className="h-4 w-4" />
          </button>
        </Link>
      </div>
    </div>
  );

  return (
    <Popover
      content={content}
      trigger="click"
      open={open}
      onOpenChange={setOpen}
      placement="bottomRight"
      arrow={false}
      overlayClassName="notification-popover"
      overlayStyle={{
        padding: 0,
      }}
      styles={{
        root: {
          padding: 0,
        },
      }}
    >
      <Badge count={unreadCount} size="small" offset={[-2, 2]}>
        <Button
          type="text"
          icon={<Bell className="size-5" />}
          className="flex items-center justify-center"
          style={{ color: '#71717a' }}
        />
      </Badge>
    </Popover>
  );
}
