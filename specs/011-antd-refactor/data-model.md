# Data Model: Ant Design V6.x UI 重构

**Feature**: 011-antd-refactor
**Date**: 2026-01-18

## Overview

本特性为纯 UI 重构，不涉及数据库模型变更。此文档定义 Ant Design 主题配置和组件映射的类型系统。

## Theme Configuration Model

### ThemeConfig Interface

```typescript
// src/lib/antd-theme.ts

import type { ThemeConfig } from 'antd';

/**
 * 项目主题配置
 * 基于 Ant Design V6.x Token System
 */
export interface ProjectThemeConfig {
  /** 浅色主题配置 */
  light: ThemeConfig;
  /** 深色主题配置 */
  dark: ThemeConfig;
  /** OLED 深色主题配置 (通知页面) */
  oled?: ThemeConfig;
}

/**
 * Warm News Theme Token 映射
 */
export interface WarmNewsThemeTokens {
  // 主色系
  colorPrimary: string;          // Amber: #B45309 (light), #F59E0B (dark)
  colorPrimaryHover: string;
  colorPrimaryActive: string;

  // 背景色
  colorBgBase: string;           // #FFFBF7 (light), #1C1917 (dark)
  colorBgContainer: string;      // #FFFFFF (light), #292524 (dark)
  colorBgElevated: string;

  // 文字色
  colorText: string;             // #292524 (light), #F5F5F4 (dark)
  colorTextSecondary: string;
  colorTextTertiary: string;

  // 边框色
  colorBorder: string;           // #E7E5E4 (light), #44403C (dark)
  colorBorderSecondary: string;

  // 功能色
  colorSuccess: string;
  colorWarning: string;
  colorError: string;            // #DC2626 (light), #F87171 (dark)
  colorInfo: string;

  // 圆角
  borderRadius: number;          // 8
  borderRadiusSM: number;        // 4
  borderRadiusLG: number;        // 12

  // 字体
  fontFamily: string;
  fontSize: number;
  fontSizeSM: number;
  fontSizeLG: number;
}
```

### Component Token Overrides

```typescript
/**
 * 组件级别 Token 覆盖
 */
export interface ComponentTokenOverrides {
  Button?: {
    primaryColor?: string;
    borderRadius?: number;
  };
  Card?: {
    headerBg?: string;
    paddingLG?: number;
  };
  Modal?: {
    headerBg?: string;
    contentBg?: string;
    footerBg?: string;
  };
  Input?: {
    activeBorderColor?: string;
    hoverBorderColor?: string;
  };
  // ... 其他组件
}
```

## Component Mapping Model

### UI Component Registry

```typescript
/**
 * 组件映射注册表
 * 用于追踪迁移进度
 */
export interface ComponentMapping {
  /** 原组件标识 */
  source: {
    name: string;
    library: 'radix-ui' | 'shadcn' | 'custom';
    path: string;
  };
  /** 目标组件标识 */
  target: {
    name: string;
    library: 'antd';
    importPath: string;
  };
  /** 迁移状态 */
  status: 'pending' | 'in-progress' | 'completed' | 'skipped';
  /** 优先级 */
  priority: 'P1' | 'P2' | 'P3';
  /** 备注 */
  notes?: string;
}

/**
 * 项目组件映射表
 */
export const componentMappings: ComponentMapping[] = [
  // P1 - 基础组件
  {
    source: { name: 'Button', library: 'shadcn', path: 'src/components/ui/button.tsx' },
    target: { name: 'Button', library: 'antd', importPath: 'antd' },
    status: 'pending',
    priority: 'P1',
  },

  // P2 - 核心组件
  {
    source: { name: 'Card', library: 'shadcn', path: 'src/components/ui/card.tsx' },
    target: { name: 'Card', library: 'antd', importPath: 'antd' },
    status: 'pending',
    priority: 'P2',
  },
  {
    source: { name: 'Dialog', library: 'radix-ui', path: 'src/components/ui/dialog.tsx' },
    target: { name: 'Modal', library: 'antd', importPath: 'antd' },
    status: 'pending',
    priority: 'P2',
  },
  {
    source: { name: 'DropdownMenu', library: 'radix-ui', path: 'src/components/ui/dropdown-menu.tsx' },
    target: { name: 'Dropdown', library: 'antd', importPath: 'antd' },
    status: 'pending',
    priority: 'P2',
  },
  {
    source: { name: 'Tabs', library: 'radix-ui', path: 'src/components/ui/tabs.tsx' },
    target: { name: 'Tabs', library: 'antd', importPath: 'antd' },
    status: 'pending',
    priority: 'P2',
  },
  {
    source: { name: 'Tooltip', library: 'radix-ui', path: 'src/components/ui/tooltip.tsx' },
    target: { name: 'Tooltip', library: 'antd', importPath: 'antd' },
    status: 'pending',
    priority: 'P2',
  },
  {
    source: { name: 'Progress', library: 'radix-ui', path: 'src/components/ui/progress.tsx' },
    target: { name: 'Progress', library: 'antd', importPath: 'antd' },
    status: 'pending',
    priority: 'P2',
  },
  {
    source: { name: 'Select', library: 'radix-ui', path: 'src/components/ui/select.tsx' },
    target: { name: 'Select', library: 'antd', importPath: 'antd' },
    status: 'pending',
    priority: 'P2',
  },
  {
    source: { name: 'Skeleton', library: 'shadcn', path: 'src/components/ui/skeleton.tsx' },
    target: { name: 'Skeleton', library: 'antd', importPath: 'antd' },
    status: 'pending',
    priority: 'P2',
  },
  {
    source: { name: 'Toast', library: 'shadcn', path: 'src/components/ui/toast.tsx' },
    target: { name: 'message/notification', library: 'antd', importPath: 'antd' },
    status: 'pending',
    priority: 'P2',
  },
  {
    source: { name: 'Alert', library: 'shadcn', path: 'src/components/ui/alert.tsx' },
    target: { name: 'Alert', library: 'antd', importPath: 'antd' },
    status: 'pending',
    priority: 'P2',
  },

  // P3 - 表单组件
  {
    source: { name: 'Input', library: 'shadcn', path: 'src/components/ui/input.tsx' },
    target: { name: 'Input', library: 'antd', importPath: 'antd' },
    status: 'pending',
    priority: 'P3',
  },
  {
    source: { name: 'Checkbox', library: 'radix-ui', path: 'src/components/ui/checkbox.tsx' },
    target: { name: 'Checkbox', library: 'antd', importPath: 'antd' },
    status: 'pending',
    priority: 'P3',
  },
  {
    source: { name: 'Label', library: 'radix-ui', path: 'src/components/ui/label.tsx' },
    target: { name: 'Form.Item', library: 'antd', importPath: 'antd' },
    status: 'pending',
    priority: 'P3',
  },
  {
    source: { name: 'Avatar', library: 'radix-ui', path: 'src/components/ui/avatar.tsx' },
    target: { name: 'Avatar', library: 'antd', importPath: 'antd' },
    status: 'pending',
    priority: 'P3',
  },
  {
    source: { name: 'Separator', library: 'radix-ui', path: 'src/components/ui/separator.tsx' },
    target: { name: 'Divider', library: 'antd', importPath: 'antd' },
    status: 'pending',
    priority: 'P3',
  },
  {
    source: { name: 'Badge', library: 'shadcn', path: 'src/components/ui/badge.tsx' },
    target: { name: 'Tag/Badge', library: 'antd', importPath: 'antd' },
    status: 'pending',
    priority: 'P3',
  },
];
```

## Provider Configuration Model

### AntdProvider Props

```typescript
/**
 * Ant Design Provider 配置
 */
export interface AntdProviderProps {
  /** 子组件 */
  children: React.ReactNode;
  /** 初始主题模式 */
  defaultTheme?: 'light' | 'dark' | 'system';
  /** 语言配置 */
  locale?: 'zh-CN' | 'en-US';
}

/**
 * 主题上下文
 */
export interface ThemeContextValue {
  /** 当前主题模式 */
  theme: 'light' | 'dark';
  /** 切换主题 */
  setTheme: (theme: 'light' | 'dark' | 'system') => void;
  /** 系统主题偏好 */
  systemTheme: 'light' | 'dark';
}
```

## Validation Rules

### Theme Configuration Validation

| 字段 | 规则 | 描述 |
|-----|------|------|
| colorPrimary | Hex color, 6 chars | 必须是有效的十六进制颜色 |
| borderRadius | 0-20 | 圆角值范围 |
| fontSize | 12-18 | 基础字号范围 |

### Component Migration Validation

| 验证项 | 规则 | 描述 |
|-------|------|------|
| 导入路径 | 无相对引用旧组件 | 迁移后不应再引用 src/components/ui/ |
| Props 映射 | 无类型错误 | TypeScript 编译通过 |
| 视觉一致性 | 截图对比 | 主要布局和色彩保持一致 |

## Migration State Tracking

```typescript
/**
 * 迁移状态追踪
 */
export interface MigrationState {
  /** 总组件数 */
  totalComponents: number;
  /** 已完成数 */
  completedComponents: number;
  /** 当前阶段 */
  currentPhase: 'P1' | 'P2' | 'P3' | 'cleanup';
  /** 已移除的依赖 */
  removedDependencies: string[];
  /** 剩余的依赖 */
  remainingDependencies: string[];
}
```
