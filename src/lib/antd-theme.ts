/**
 * Ant Design V6.x Theme Configuration
 * Warm News Theme - Amber primary with dark mode support
 */

import type { ThemeConfig } from 'antd';
import { theme as antdTheme } from 'antd';

/**
 * Light Theme Configuration
 * Based on Warm News Theme CSS variables
 */
export const lightTheme: ThemeConfig = {
  token: {
    // Primary - Warm Amber
    colorPrimary: '#B45309',
    colorPrimaryHover: '#92400E',
    colorPrimaryActive: '#78350F',

    // Background - Warm Cream
    colorBgBase: '#FFFBF7',
    colorBgContainer: '#FFFFFF',
    colorBgElevated: '#FFFFFF',
    colorBgLayout: '#FFFBF7',

    // Text
    colorText: '#292524',
    colorTextSecondary: '#57534E',
    colorTextTertiary: '#78716C',
    colorTextQuaternary: '#A8A29E',

    // Border - Warm Stone
    colorBorder: '#E7E5E4',
    colorBorderSecondary: '#F5F5F4',

    // Functional Colors
    colorSuccess: '#059669',
    colorWarning: '#D97706',
    colorError: '#DC2626',
    colorInfo: '#0284C7',

    // Border Radius
    borderRadius: 8,
    borderRadiusSM: 4,
    borderRadiusLG: 12,
    borderRadiusXS: 2,

    // Typography
    fontFamily: "'Inter', ui-sans-serif, system-ui, sans-serif",
    fontSize: 14,
    fontSizeSM: 12,
    fontSizeLG: 16,
    fontSizeXL: 20,
    lineHeight: 1.7,

    // Control
    controlHeight: 36,
    controlHeightSM: 28,
    controlHeightLG: 44,

    // Shadow - Warm Tint
    boxShadow: '0 1px 3px 0 rgba(41, 37, 36, 0.08), 0 1px 2px -1px rgba(41, 37, 36, 0.08)',
    boxShadowSecondary:
      '0 4px 6px -1px rgba(41, 37, 36, 0.08), 0 2px 4px -2px rgba(41, 37, 36, 0.06)',
  },
  components: {
    Button: {
      borderRadius: 8,
      controlHeight: 36,
    },
    Card: {
      borderRadiusLG: 12,
      paddingLG: 24,
    },
    Modal: {
      borderRadiusLG: 16,
    },
    Input: {
      borderRadius: 8,
    },
    Select: {
      borderRadius: 8,
      controlHeight: 36,
    },
    Tag: {
      borderRadiusSM: 4,
    },
    Progress: {
      defaultColor: '#B45309',
    },
  },
};

/**
 * Dark Theme Configuration
 * Uses Ant Design dark algorithm with custom tokens
 */
export const darkTheme: ThemeConfig = {
  algorithm: antdTheme.darkAlgorithm,
  token: {
    // Primary - Bright Amber for Dark Mode
    colorPrimary: '#F59E0B',
    colorPrimaryHover: '#FBBF24',
    colorPrimaryActive: '#D97706',

    // Background - Warm Dark
    colorBgBase: '#1C1917',
    colorBgContainer: '#292524',
    colorBgElevated: '#44403C',
    colorBgLayout: '#1C1917',

    // Text
    colorText: '#F5F5F4',
    colorTextSecondary: '#E7E5E4',
    colorTextTertiary: '#A8A29E',
    colorTextQuaternary: '#78716C',

    // Border
    colorBorder: '#44403C',
    colorBorderSecondary: '#57534E',

    // Functional Colors
    colorSuccess: '#34D399',
    colorWarning: '#FBBF24',
    colorError: '#F87171',
    colorInfo: '#38BDF8',

    // Border Radius
    borderRadius: 8,
    borderRadiusSM: 4,
    borderRadiusLG: 12,
    borderRadiusXS: 2,

    // Typography
    fontFamily: "'Inter', ui-sans-serif, system-ui, sans-serif",
    fontSize: 14,
    fontSizeSM: 12,
    fontSizeLG: 16,
    fontSizeXL: 20,
    lineHeight: 1.7,

    // Control
    controlHeight: 36,
    controlHeightSM: 28,
    controlHeightLG: 44,

    // Shadow - Dark
    boxShadow: '0 1px 3px 0 rgba(0, 0, 0, 0.3), 0 1px 2px -1px rgba(0, 0, 0, 0.3)',
    boxShadowSecondary: '0 4px 6px -1px rgba(0, 0, 0, 0.3), 0 2px 4px -2px rgba(0, 0, 0, 0.3)',
  },
  components: {
    Button: {
      borderRadius: 8,
      controlHeight: 36,
    },
    Card: {
      borderRadiusLG: 12,
      paddingLG: 24,
    },
    Modal: {
      borderRadiusLG: 16,
    },
    Input: {
      borderRadius: 8,
    },
    Select: {
      borderRadius: 8,
      controlHeight: 36,
    },
    Tag: {
      borderRadiusSM: 4,
    },
    Progress: {
      defaultColor: '#F59E0B',
    },
    Popover: {
      colorBgElevated: '#0C0A09',
      borderRadiusLG: 12,
    },
  },
};

/**
 * OLED Dark Theme for Notifications Page
 * Deeper blacks for OLED displays
 */
export const oledTheme: ThemeConfig = {
  algorithm: antdTheme.darkAlgorithm,
  token: {
    // Primary - Emerald accent for notifications
    colorPrimary: '#00ff88',
    colorPrimaryHover: '#00cc6a',

    // Background - True black for OLED
    colorBgBase: '#0a0a0a',
    colorBgContainer: '#111111',
    colorBgElevated: '#1a1a1a',
    colorBgLayout: '#0a0a0a',

    // Text
    colorText: '#fafafa',
    colorTextSecondary: '#a1a1aa',
    colorTextTertiary: '#71717a',

    // Border
    colorBorder: '#27272a',
    colorBorderSecondary: '#3f3f46',

    // Border Radius
    borderRadius: 12,
    borderRadiusLG: 16,
  },
};
