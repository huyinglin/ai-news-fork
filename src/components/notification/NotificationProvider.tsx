/**
 * Notification Provider
 * Context provider for system notifications using Ant Design notification API
 */

'use client';

import { App } from 'antd';
import { AlertTriangle, Bell, CheckCircle, Info, XCircle } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '~/trpc/react';

interface Notification {
  id: string;
  type: 'success' | 'warning' | 'error' | 'info';
  title: string;
  message: string;
  actionUrl?: string | null;
}

interface NotificationContextValue {
  notifications: Notification[];
  unreadCount: number;
  dismiss: (id: string) => void;
  markRead: (id: string) => void;
  markAllRead: () => void;
}

const NotificationContext = createContext<NotificationContextValue | null>(null);

export function useNotifications() {
  const ctx = useContext(NotificationContext);
  if (!ctx) throw new Error('useNotifications must be used within NotificationProvider');
  return ctx;
}

const ICON_MAP = {
  success: <CheckCircle className="size-5 text-green-400" />,
  warning: <AlertTriangle className="size-5 text-amber-400" />,
  error: <XCircle className="size-5 text-red-400" />,
  info: <Info className="size-5 text-blue-400" />,
};

export function NotificationProvider({ children }: { children: React.ReactNode }) {
  const [seenIds, setSeenIds] = useState<Set<string>>(new Set());
  const { notification } = App.useApp();
  const router = useRouter();

  const { data: notifications = [], refetch } = api.notification.getUnread.useQuery(
    { limit: 10 },
    { refetchInterval: 30000 }
  );

  const { data: unreadCount = 0 } = api.notification.getUnreadCount.useQuery(undefined, {
    refetchInterval: 30000,
  });

  const dismissMutation = api.notification.dismiss.useMutation({
    onSuccess: () => refetch(),
  });

  const markReadMutation = api.notification.markRead.useMutation({
    onSuccess: () => refetch(),
  });

  const markAllReadMutation = api.notification.markAllRead.useMutation({
    onSuccess: () => refetch(),
  });

  // Show new notifications using Ant Design notification API
  useEffect(() => {
    const newNotifications = notifications.filter((n) => !seenIds.has(n.id));

    if (newNotifications.length > 0) {
      newNotifications.forEach((n) => {
        const notificationType = n.type as Notification['type'];
        notification.open({
          key: n.id,
          message: <span style={{ color: '#FAFAF9', fontWeight: 500 }}>{n.title}</span>,
          description: <span style={{ color: '#A8A29E' }}>{n.message}</span>,
          icon: ICON_MAP[notificationType] ?? <Bell className="size-5 text-amber-400" />,
          duration: notificationType === 'error' ? 0 : 5,
          placement: 'topRight',
          onClick: () => {
            if (n.actionUrl) {
              router.push(n.actionUrl);
            }
            notification.destroy(n.id);
          },
          style: {
            background: '#0C0A09',
            border: '1px solid #292524',
            boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.3), 0 20px 40px -4px rgba(0, 0, 0, 0.5)',
          },
        });
      });

      setSeenIds((prev) => {
        const next = new Set(prev);
        newNotifications.forEach((n) => next.add(n.id));
        return next;
      });
    }
  }, [notifications, seenIds, notification, router]);

  const dismiss = useCallback(
    (id: string) => {
      notification.destroy(id);
      dismissMutation.mutate({ id });
    },
    [dismissMutation, notification]
  );

  const markRead = useCallback(
    (id: string) => {
      markReadMutation.mutate({ id });
    },
    [markReadMutation]
  );

  const markAllRead = useCallback(() => {
    markAllReadMutation.mutate();
  }, [markAllReadMutation]);

  return (
    <NotificationContext.Provider
      value={{
        notifications: notifications.map((n) => ({
          id: n.id,
          type: n.type as Notification['type'],
          title: n.title,
          message: n.message,
          actionUrl: n.actionUrl,
        })),
        unreadCount,
        dismiss,
        markRead,
        markAllRead,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
}
