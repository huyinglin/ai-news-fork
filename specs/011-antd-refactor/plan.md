# Implementation Plan: Ant Design V6.x UI 重构

**Branch**: `011-antd-refactor` | **Date**: 2026-01-18 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `/specs/011-antd-refactor/spec.md`

## Summary

将 GitHub Sentinel 项目的所有前端 UI 组件从 Radix UI + shadcn/ui 迁移到 Ant Design V6.x。保持现有 Warm News Theme 视觉风格（Amber 主色、深色模式支持），使用 @ant-design/nextjs-registry 实现 SSR 支持，通过 ConfigProvider 配置主题系统。

## Technical Context

**Language/Version**: TypeScript 5.8+, React 19, Next.js 16+ (App Router)
**Primary Dependencies**: antd ^6.x, @ant-design/nextjs-registry, lucide-react (icons)
**Storage**: N/A (纯 UI 重构，不涉及存储层)
**Testing**: Vitest (unit), Playwright (E2E), 视觉回归测试
**Target Platform**: Web (现代浏览器, 响应式支持移动端)
**Project Type**: Web Application (Next.js App Router)
**Performance Goals**: 首屏无样式闪烁, bundle 增长 ≤30%
**Constraints**: 保持现有主题色彩系统, 与 Tailwind CSS 共存
**Scale/Scope**: ~100+ 组件文件, 60+ 页面, 12 个 @radix-ui 依赖需移除

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Status | Notes |
|-----------|--------|-------|
| I. Durable Execution First | ✅ N/A | 纯 UI 重构，不涉及 Temporal Workflows |
| II. Polyglot Worker Architecture | ✅ N/A | 不涉及 Worker 层 |
| III. Type-Safe Boundaries | ✅ PASS | 组件 props 使用 TypeScript 类型定义 |
| IV. T3 Stack Conventions | ✅ PASS | 继续使用 Tailwind CSS 补充样式, tRPC 不变 |
| V. Separation of Concerns | ✅ PASS | UI 组件只做展示，不影响业务逻辑 |
| VI. Observability by Design | ✅ N/A | 纯 UI 重构 |
| VII. Test & Validate | ✅ PASS | 使用 E2E 测试验证视觉和功能一致性 |

**Gate Result**: ✅ PASS - 无违规，可继续

## Project Structure

### Documentation (this feature)

```text
specs/011-antd-refactor/
├── plan.md              # This file
├── research.md          # Phase 0 output - Ant Design integration research
├── data-model.md        # Phase 1 output - Theme configuration model
├── quickstart.md        # Phase 1 output - Migration quick reference
├── contracts/           # Phase 1 output - Component mapping contracts
└── tasks.md             # Phase 2 output (via /speckit.tasks)
```

### Source Code (repository root)

```text
src/
├── app/
│   ├── layout.tsx              # 添加 AntdRegistry + ConfigProvider
│   └── providers.tsx           # 主题 Provider 配置
├── components/
│   ├── ui/                     # [DELETE] shadcn/ui 组件 (迁移后删除)
│   ├── providers/
│   │   └── AntdProvider.tsx    # [NEW] Ant Design 主题配置
│   └── [feature]/              # 各功能模块组件 (使用 antd 组件替换)
├── styles/
│   └── globals.css             # 保留 Tailwind + CSS 变量 (兼容层)
└── lib/
    └── antd-theme.ts           # [NEW] Ant Design 主题配置
```

**Structure Decision**: 保持现有目录结构，新增 `AntdProvider.tsx` 和 `antd-theme.ts` 用于主题配置，最终删除 `src/components/ui/` 目录。

## Complexity Tracking

> 无违规需要说明

## Component Migration Matrix

| 现有组件 | Ant Design 替代 | 优先级 |
|---------|----------------|--------|
| Button (shadcn) | antd/Button | P1 |
| Card (shadcn) | antd/Card | P2 |
| Dialog (Radix) | antd/Modal | P2 |
| Dropdown (Radix) | antd/Dropdown | P2 |
| Tabs (Radix) | antd/Tabs | P2 |
| Tooltip (Radix) | antd/Tooltip | P2 |
| Progress (Radix) | antd/Progress | P2 |
| Select (Radix) | antd/Select | P2 |
| Checkbox (Radix) | antd/Checkbox | P3 |
| Avatar (Radix) | antd/Avatar | P3 |
| Separator (Radix) | antd/Divider | P3 |
| Badge (shadcn) | antd/Tag + Badge | P3 |
| Input (shadcn) | antd/Input | P3 |
| Label (Radix) | antd/Form.Item | P3 |
| Skeleton (shadcn) | antd/Skeleton | P2 |
| Toast (shadcn) | antd/message + notification | P2 |
| Alert (shadcn) | antd/Alert | P2 |

## Theme Mapping

| CSS 变量 | Ant Design Token | 值 (Light) | 值 (Dark) |
|---------|-----------------|-----------|----------|
| --primary | colorPrimary | #B45309 | #F59E0B |
| --background | colorBgBase | #FFFBF7 | #1C1917 |
| --card | colorBgContainer | #FFFFFF | #292524 |
| --foreground | colorText | #292524 | #F5F5F4 |
| --border | colorBorder | #E7E5E4 | #44403C |
| --radius | borderRadius | 8px | 8px |
| --destructive | colorError | #DC2626 | #F87171 |
| --muted | colorTextSecondary | #78716C | #A8A29E |

## Dependencies Changes

### To Add
```json
{
  "antd": "^6.0.0",
  "@ant-design/nextjs-registry": "^1.0.0"
}
```

### To Remove
```json
{
  "@radix-ui/react-avatar": "remove",
  "@radix-ui/react-checkbox": "remove",
  "@radix-ui/react-dialog": "remove",
  "@radix-ui/react-dropdown-menu": "remove",
  "@radix-ui/react-label": "remove",
  "@radix-ui/react-navigation-menu": "remove",
  "@radix-ui/react-progress": "remove",
  "@radix-ui/react-select": "remove",
  "@radix-ui/react-separator": "remove",
  "@radix-ui/react-slot": "remove",
  "@radix-ui/react-tabs": "remove",
  "@radix-ui/react-tooltip": "remove",
  "class-variance-authority": "remove"
}
```

### To Keep
```json
{
  "tailwindcss": "keep (样式补充)",
  "tailwind-merge": "keep",
  "clsx": "keep",
  "lucide-react": "keep (图标库)",
  "framer-motion": "keep (动画库)"
}
```
