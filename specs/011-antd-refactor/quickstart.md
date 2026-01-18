# Quickstart: Ant Design V6.x UI 重构

**Feature**: 011-antd-refactor
**Date**: 2026-01-18

## 快速开始

### 1. 安装依赖

```bash
bun add antd @ant-design/nextjs-registry
```

### 2. 配置 Root Layout

```tsx
// src/app/layout.tsx
import { AntdRegistry } from '@ant-design/nextjs-registry';

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <AntdRegistry>
          <TRPCReactProvider>
            <Providers>{children}</Providers>
          </TRPCReactProvider>
        </AntdRegistry>
      </body>
    </html>
  );
}
```

### 3. 创建主题配置

```tsx
// src/lib/antd-theme.ts
import type { ThemeConfig } from 'antd';
import { theme as antdTheme } from 'antd';

export const lightTheme: ThemeConfig = {
  token: {
    colorPrimary: '#B45309',
    colorBgBase: '#FFFBF7',
    colorBgContainer: '#FFFFFF',
    colorText: '#292524',
    colorBorder: '#E7E5E4',
    borderRadius: 8,
  },
};

export const darkTheme: ThemeConfig = {
  algorithm: antdTheme.darkAlgorithm,
  token: {
    colorPrimary: '#F59E0B',
    colorBgBase: '#1C1917',
    colorBgContainer: '#292524',
    colorText: '#F5F5F4',
    colorBorder: '#44403C',
    borderRadius: 8,
  },
};
```

### 4. 创建 Provider 组件

```tsx
// src/components/providers/AntdProvider.tsx
'use client';

import { ConfigProvider, App } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import { lightTheme, darkTheme } from '~/lib/antd-theme';

export function AntdProvider({
  children,
  theme = 'light',
}: {
  children: React.ReactNode;
  theme?: 'light' | 'dark';
}) {
  return (
    <ConfigProvider
      theme={theme === 'dark' ? darkTheme : lightTheme}
      locale={zhCN}
    >
      <App>{children}</App>
    </ConfigProvider>
  );
}
```

## 常用组件迁移示例

### Button

```tsx
// Before (shadcn)
import { Button } from '~/components/ui/button';
<Button variant="default" size="sm">Click</Button>

// After (antd)
import { Button } from 'antd';
<Button type="default" size="small">Click</Button>
```

### Card

```tsx
// Before (shadcn)
import { Card, CardHeader, CardTitle, CardContent } from '~/components/ui/card';
<Card>
  <CardHeader>
    <CardTitle>Title</CardTitle>
  </CardHeader>
  <CardContent>Content</CardContent>
</Card>

// After (antd)
import { Card } from 'antd';
<Card title="Title">
  Content
</Card>
```

### Modal

```tsx
// Before (Radix)
import { Dialog, DialogTrigger, DialogContent } from '~/components/ui/dialog';
<Dialog>
  <DialogTrigger asChild>
    <Button>Open</Button>
  </DialogTrigger>
  <DialogContent>Content</DialogContent>
</Dialog>

// After (antd)
import { Modal, Button } from 'antd';
const [open, setOpen] = useState(false);
<>
  <Button onClick={() => setOpen(true)}>Open</Button>
  <Modal open={open} onCancel={() => setOpen(false)}>
    Content
  </Modal>
</>
```

### Tabs

```tsx
// Before (Radix)
import { Tabs, TabsList, TabsTrigger, TabsContent } from '~/components/ui/tabs';
<Tabs defaultValue="tab1">
  <TabsList>
    <TabsTrigger value="tab1">Tab 1</TabsTrigger>
    <TabsTrigger value="tab2">Tab 2</TabsTrigger>
  </TabsList>
  <TabsContent value="tab1">Content 1</TabsContent>
  <TabsContent value="tab2">Content 2</TabsContent>
</Tabs>

// After (antd)
import { Tabs } from 'antd';
<Tabs
  items={[
    { key: 'tab1', label: 'Tab 1', children: 'Content 1' },
    { key: 'tab2', label: 'Tab 2', children: 'Content 2' },
  ]}
/>
```

### Select

```tsx
// Before (Radix)
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '~/components/ui/select';
<Select value={value} onValueChange={setValue}>
  <SelectTrigger>
    <SelectValue placeholder="Select..." />
  </SelectTrigger>
  <SelectContent>
    <SelectItem value="opt1">Option 1</SelectItem>
    <SelectItem value="opt2">Option 2</SelectItem>
  </SelectContent>
</Select>

// After (antd)
import { Select } from 'antd';
<Select
  value={value}
  onChange={setValue}
  placeholder="Select..."
  options={[
    { value: 'opt1', label: 'Option 1' },
    { value: 'opt2', label: 'Option 2' },
  ]}
/>
```

### Toast/Message

```tsx
// Before (shadcn)
import { toast } from '~/components/ui/toast';
toast({ title: 'Success', description: 'Done!' });

// After (antd) - 推荐 hooks API
import { App } from 'antd';
const { message, notification } = App.useApp();

// 简短消息
message.success('Done!');

// 复杂通知
notification.success({
  message: 'Success',
  description: 'Operation completed successfully.',
});
```

### Skeleton

```tsx
// Before (shadcn)
import { Skeleton } from '~/components/ui/skeleton';
<Skeleton className="h-4 w-[200px]" />

// After (antd)
import { Skeleton } from 'antd';
<Skeleton.Input active style={{ width: 200 }} />
<Skeleton.Button active />
<Skeleton.Avatar active />
<Skeleton paragraph={{ rows: 3 }} />
```

### Progress

```tsx
// Before (Radix)
import { Progress } from '~/components/ui/progress';
<Progress value={75} />

// After (antd)
import { Progress } from 'antd';
<Progress percent={75} />
<Progress type="circle" percent={75} />
<Progress type="dashboard" percent={75} />
```

## V6 特别注意事项

### 1. Card 使用 variant 替代 bordered

```tsx
// ❌ 废弃
<Card bordered={true} headStyle={{ color: 'red' }}>

// ✅ V6 推荐
<Card variant="outlined" styles={{ header: { color: 'red' } }}>
```

### 2. 使用 items prop 替代子组件

```tsx
// ❌ 废弃
<Tabs>
  <Tabs.TabPane tab="Tab 1" key="1">Content</Tabs.TabPane>
</Tabs>

// ✅ V6 推荐
<Tabs items={[{ key: '1', label: 'Tab 1', children: 'Content' }]} />
```

### 3. 使用 hooks API

```tsx
// ✅ V6 推荐 - 支持 context
const [modal, contextHolder] = Modal.useModal();
const { message, notification } = App.useApp();

return (
  <>
    {contextHolder}
    <YourApp />
  </>
);
```

## 迁移检查清单

- [ ] 安装 antd 和 @ant-design/nextjs-registry
- [ ] 配置 AntdRegistry 在 root layout
- [ ] 创建主题配置文件
- [ ] 创建 AntdProvider 组件
- [ ] 逐个迁移 UI 组件
- [ ] 更新所有导入路径
- [ ] 删除 src/components/ui/ 目录
- [ ] 移除 @radix-ui/* 依赖
- [ ] 删除 components.json
- [ ] 运行 E2E 测试验证
- [ ] 对比构建前后 bundle 体积
