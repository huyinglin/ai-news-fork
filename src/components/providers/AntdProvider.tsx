/**
 * Ant Design Provider Component
 * Provides theme configuration and hooks API support
 */

'use client';

import { App, ConfigProvider } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import { darkTheme, lightTheme } from '~/lib/antd-theme';

interface AntdProviderProps {
  children: React.ReactNode;
  theme?: 'light' | 'dark';
}

/**
 * AntdProvider wraps the application with Ant Design configuration
 * - Provides theme tokens (light/dark mode)
 * - Sets locale to Chinese
 * - Wraps with App component for hooks API support (message, notification, modal)
 */
export function AntdProvider({ children, theme = 'dark' }: AntdProviderProps) {
  const themeConfig = theme === 'dark' ? darkTheme : lightTheme;

  return (
    <ConfigProvider theme={themeConfig} locale={zhCN}>
      <App>{children}</App>
    </ConfigProvider>
  );
}
