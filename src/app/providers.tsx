'use client';

import { SessionProvider } from 'next-auth/react';
import { NotificationProvider } from '~/components/notification';
import { AntdProvider } from '~/components/providers/AntdProvider';

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <AntdProvider theme="dark">
        <NotificationProvider>{children}</NotificationProvider>
      </AntdProvider>
    </SessionProvider>
  );
}
