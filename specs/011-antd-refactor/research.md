# Research: Ant Design V6.x UI 重构

**Feature**: 011-antd-refactor
**Date**: 2026-01-18
**Status**: Complete

## 1. Next.js App Router 集成

### Decision
使用 `@ant-design/nextjs-registry` 官方包实现 SSR 样式注入。

### Rationale
- 官方支持的解决方案，专为 Next.js 13+ App Router 设计
- 自动处理 CSS-in-JS 样式提取和注入
- 防止首屏样式闪烁 (FOUC)
- 无需额外配置，开箱即用

### Implementation Pattern
```tsx
// app/layout.tsx
import { AntdRegistry } from '@ant-design/nextjs-registry';

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <AntdRegistry>{children}</AntdRegistry>
      </body>
    </html>
  );
}
```

### Alternatives Considered
| 方案 | 评估结果 |
|-----|---------|
| 手动配置 @ant-design/cssinjs | 复杂度高，需要自己管理缓存和注入 |
| 使用 CSS 文件导入 | 不支持主题定制，bundle 体积大 |

---

## 2. 主题配置方案

### Decision
使用 `ConfigProvider` + `theme` prop 配置主题，映射现有 CSS 变量到 Ant Design Token。

### Rationale
- Ant Design V6.x 基于 Design Token 系统
- ConfigProvider 支持全局和局部主题配置
- 支持动态主题切换（深色/浅色模式）
- 与现有 Warm News Theme 完全兼容

### Theme Token Mapping
```typescript
// src/lib/antd-theme.ts
import type { ThemeConfig } from 'antd';
import { theme as antdTheme } from 'antd';

export const lightTheme: ThemeConfig = {
  token: {
    colorPrimary: '#B45309',      // Warm Amber
    colorBgBase: '#FFFBF7',        // Warm Cream
    colorBgContainer: '#FFFFFF',
    colorText: '#292524',
    colorBorder: '#E7E5E4',
    colorError: '#DC2626',
    borderRadius: 8,
  },
};

export const darkTheme: ThemeConfig = {
  algorithm: antdTheme.darkAlgorithm,
  token: {
    colorPrimary: '#F59E0B',      // Bright Amber for Dark
    colorBgBase: '#1C1917',
    colorBgContainer: '#292524',
    colorText: '#F5F5F4',
    colorBorder: '#44403C',
    colorError: '#F87171',
    borderRadius: 8,
  },
};
```

### Alternatives Considered
| 方案 | 评估结果 |
|-----|---------|
| CSS 变量覆盖 | 不够灵活，无法利用 Token 系统 |
| Less 变量 | Ant Design V5+ 已弃用 Less |
| antd-style | 增加额外依赖，项目规模不需要 |

---

## 3. Tailwind CSS 共存方案

### Decision
保留 Tailwind CSS 用于自定义样式补充，Ant Design 组件使用其原生样式系统。

### Rationale
- Tailwind 提供快速的实用类样式
- 现有页面布局大量使用 Tailwind
- 两者样式系统独立，不冲突
- 渐进式迁移，降低风险

### Best Practices
1. **Ant Design 组件**: 使用 `className` 添加 Tailwind 类补充间距/布局
2. **自定义元素**: 继续使用 Tailwind
3. **避免覆盖**: 不要用 Tailwind 覆盖 Ant Design 组件核心样式

```tsx
// 推荐用法
<Card className="mb-4">  {/* Tailwind 用于间距 */}
  <Button type="primary">Submit</Button>  {/* Ant Design 原生样式 */}
</Card>
```

---

## 4. 组件迁移策略

### Decision
按优先级分批迁移，每批完成后验证功能和视觉一致性。

### Migration Order

#### P1 - 基础设施 (Week 1)
1. 安装 antd + @ant-design/nextjs-registry
2. 配置 AntdRegistry 在 root layout
3. 创建主题配置文件
4. 验证基础组件渲染

#### P2 - 核心组件 (Week 2-3)
| 现有组件 | Ant Design 替代 | 迁移注意事项 |
|---------|----------------|-------------|
| Card | Card | 使用 `variant` 替代 `bordered` |
| Modal/Dialog | Modal | 支持声明式和命令式两种用法 |
| Dropdown | Dropdown | 菜单项使用 `items` prop |
| Tabs | Tabs | 使用 `items` prop 配置标签页 |
| Tooltip | Tooltip | API 基本兼容 |
| Progress | Progress | 支持 line/circle/dashboard 类型 |
| Select | Select | 使用 `options` prop |
| Skeleton | Skeleton | 支持多种预设形状 |
| Message/Toast | message/notification | 使用 hooks API: `useMessage` |
| Alert | Alert | 支持多种类型和可关闭 |

#### P3 - 表单组件 (Week 4)
| 现有组件 | Ant Design 替代 | 迁移注意事项 |
|---------|----------------|-------------|
| Input | Input | 使用 Form.Item 包裹获得验证 |
| Checkbox | Checkbox | 支持 Checkbox.Group |
| Label | Form.Item | 内置 label 功能 |
| Avatar | Avatar | 支持图片/图标/文字 |

---

## 5. V6.x 特定最佳实践

### Decision
遵循 Ant Design V6.x 新 API 和废弃警告。

### Key V6 Changes

#### Card 组件
```tsx
// ❌ 废弃
<Card bordered headStyle={{ color: 'red' }} bodyStyle={{ padding: 0 }}>

// ✅ V6 推荐
<Card variant="outlined" styles={{ header: { color: 'red' }, body: { padding: 0 } }}>
```

#### Modal Hooks
```tsx
// ✅ V6 推荐使用 hooks（支持 context）
const [modal, contextHolder] = Modal.useModal();
const [message, messageContextHolder] = message.useMessage();

return (
  <>
    {contextHolder}
    {messageContextHolder}
    <App />
  </>
);
```

#### Tabs/Menu Items
```tsx
// ❌ 废弃子组件方式
<Tabs>
  <Tabs.TabPane tab="Tab 1" key="1">Content</Tabs.TabPane>
</Tabs>

// ✅ V6 推荐 items prop
<Tabs items={[
  { key: '1', label: 'Tab 1', children: 'Content' }
]} />
```

---

## 6. 深色模式实现

### Decision
使用 `ConfigProvider` 的 `algorithm` 配合自定义 token 实现深色模式。

### Implementation
```tsx
import { theme as antdTheme } from 'antd';

const darkTheme = {
  algorithm: antdTheme.darkAlgorithm,
  token: {
    colorPrimary: '#F59E0B',
    colorBgBase: '#1C1917',
    // ... 其他 token
  },
};

// 在 Provider 中根据系统偏好或用户选择切换
<ConfigProvider theme={isDark ? darkTheme : lightTheme}>
```

---

## 7. 性能考虑

### Decision
使用按需加载，监控 bundle 体积变化。

### Strategies
1. **Tree Shaking**: antd V5+ 默认支持，无需 babel-plugin-import
2. **CSS-in-JS**: 运行时样式，按需生成
3. **监控**: 构建前后对比 bundle 体积，确保增长 ≤30%

### Bundle Size Baseline
- 当前总 bundle: 需要测量
- 预期增长: antd ~200KB gzip (含所有组件)
- 目标: 增长不超过 30%

---

## 8. 特殊页面处理

### Decision
通知页面等使用 OLED 深色主题的页面需要额外处理。

### OLED Theme Compatibility
通知页面使用 `#0a0a0a` 背景色（比标准深色更深），需要：
1. 为该页面创建特殊主题变体
2. 或使用局部 ConfigProvider 覆盖

```tsx
// 通知页面局部主题
<ConfigProvider theme={{
  token: { colorBgBase: '#0a0a0a' }
}}>
  <NotificationList />
</ConfigProvider>
```

---

## Summary

| 研究项 | 决策 |
|-------|------|
| SSR 集成 | @ant-design/nextjs-registry |
| 主题系统 | ConfigProvider + Design Token |
| Tailwind | 保留共存，用于布局补充 |
| 迁移策略 | P1→P2→P3 分批迁移 |
| V6 API | 遵循新 API，避免废弃警告 |
| 深色模式 | darkAlgorithm + 自定义 token |
| 性能 | Tree Shaking，监控 bundle |
| OLED 主题 | 局部 ConfigProvider 覆盖 |

所有 NEEDS CLARIFICATION 项已解决，可进入 Phase 1。
