# Feature Specification: Ant Design V6.x UI 重构

**Feature Branch**: `011-antd-refactor`
**Created**: 2026-01-18
**Status**: Draft
**Input**: 将本项目的所有前端 UI 组件使用 AntDesign V6.x 重构。要求保持现有视觉风格、使用 Ant Design 官方组件替换自定义组件、移除其他 UI 框架依赖。

## User Scenarios & Testing *(mandatory)*

### User Story 1 - 开发者配置 Ant Design 环境 (Priority: P1)

作为开发者，我需要在 Next.js App Router 项目中正确配置 Ant Design V6.x，以便后续组件迁移工作能够顺利进行。

**Why this priority**: 这是所有后续工作的基础，没有正确的配置，其他重构工作无法开展。

**Independent Test**: 可以通过在一个简单页面中渲染 Ant Design Button 组件并验证样式正确加载来独立测试。

**Acceptance Scenarios**:

1. **Given** 项目已安装 antd 和 @ant-design/nextjs-registry，**When** 启动开发服务器，**Then** 无 SSR 样式闪烁问题，组件样式正确渲染
2. **Given** ConfigProvider 已配置自定义主题，**When** 页面加载，**Then** 所有 Ant Design 组件使用配置的主题色彩
3. **Given** 项目使用 App Router，**When** 使用 Ant Design 组件，**Then** 无需额外配置即可正常工作

---

### User Story 2 - 主题配置迁移 (Priority: P1)

作为开发者，我需要将现有的 CSS 变量主题系统迁移到 Ant Design 的 ConfigProvider 主题配置中，保持现有的 Warm News Theme 视觉风格（暖色调、Amber 主色、深色模式支持）。

**Why this priority**: 主题配置决定了整体视觉风格，必须在组件迁移前完成以确保一致性。

**Independent Test**: 可以通过对比重构前后的页面截图，验证主题色彩（主色、背景色、文字色等）保持一致。

**Acceptance Scenarios**:

1. **Given** 现有主题使用 Amber (#B45309) 作为主色，**When** 迁移到 Ant Design 主题，**Then** 主色保持为 Amber 色系
2. **Given** 现有深色模式使用 #1C1917 作为背景色，**When** 切换到深色模式，**Then** Ant Design 组件使用相同的深色背景
3. **Given** 现有主题定义了圆角、阴影等设计 token，**When** 迁移完成，**Then** 这些视觉属性在新组件中保持一致

---

### User Story 3 - 通用布局组件迁移 (Priority: P2)

作为用户，我希望页面布局保持稳定，导航、侧边栏、卡片等布局元素在重构后功能和外观不变。

**Why this priority**: 布局组件影响所有页面的基础结构，是组件迁移的核心部分。

**Independent Test**: 可以通过访问任意页面，验证 Header、Sidebar、Card 布局正确显示且交互正常。

**Acceptance Scenarios**:

1. **Given** 用户访问任意页面，**When** 页面加载完成，**Then** 顶部导航栏正确显示所有菜单项
2. **Given** 用户在移动设备访问，**When** 页面加载，**Then** 布局正确响应式调整
3. **Given** 页面包含卡片组件，**When** 卡片渲染，**Then** 使用 Ant Design Card 组件，保持原有的视觉风格

---

### User Story 4 - 数据展示组件迁移 (Priority: P2)

作为用户，我希望列表、表格、标签等数据展示组件在重构后保持相同的功能和可读性。

**Why this priority**: 数据展示是应用的核心功能，直接影响用户获取信息的体验。

**Independent Test**: 可以通过访问 Hacker News、RSS、GitHub 等列表页面，验证数据正确展示且交互正常。

**Acceptance Scenarios**:

1. **Given** 用户访问 Hacker News 页面，**When** 数据加载完成，**Then** 使用 Ant Design List/Card 展示新闻列表
2. **Given** 数据项包含标签，**When** 渲染标签，**Then** 使用 Ant Design Tag 组件
3. **Given** 数据需要折叠展示，**When** 用户点击展开，**Then** 使用 Ant Design Collapse 组件实现平滑展开动画

---

### User Story 5 - 反馈组件迁移 (Priority: P2)

作为用户，我希望通知、弹窗、加载状态等反馈组件在重构后保持相同的功能和用户体验。

**Why this priority**: 反馈组件直接影响用户操作的即时响应感知。

**Independent Test**: 可以通过触发通知、打开弹窗、等待加载等操作，验证反馈组件正常工作。

**Acceptance Scenarios**:

1. **Given** 用户点击通知铃铛，**When** 通知列表显示，**Then** 使用 Ant Design Notification/Dropdown 组件
2. **Given** 页面正在加载数据，**When** 等待响应，**Then** 使用 Ant Design Skeleton 或 Progress 显示加载状态
3. **Given** 需要用户确认操作，**When** 弹出确认框，**Then** 使用 Ant Design Modal 组件

---

### User Story 6 - 表单组件迁移 (Priority: P3)

作为用户，我希望设置页面、订阅管理等表单功能在重构后保持相同的功能和验证逻辑。

**Why this priority**: 表单是用户输入的主要入口，需要保持验证和提交逻辑。

**Independent Test**: 可以通过填写设置表单并提交，验证表单验证和提交功能正常。

**Acceptance Scenarios**:

1. **Given** 用户访问设置页面，**When** 页面加载，**Then** 使用 Ant Design Form/Input 组件
2. **Given** 用户提交无效数据，**When** 验证失败，**Then** 显示 Ant Design 表单错误提示
3. **Given** 用户提交有效数据，**When** 提交成功，**Then** 使用 Ant Design Message 显示成功反馈

---

### User Story 7 - 移除旧 UI 框架依赖 (Priority: P3)

作为开发者，我需要彻底移除 Radix UI、shadcn/ui 等旧框架的代码和配置，确保项目只依赖 Ant Design。

**Why this priority**: 清理旧依赖可以减少包体积、避免样式冲突、简化维护。

**Independent Test**: 可以通过检查 package.json 依赖和构建输出，验证旧框架已完全移除。

**Acceptance Scenarios**:

1. **Given** 重构完成，**When** 检查 package.json，**Then** 不包含 @radix-ui/* 相关依赖
2. **Given** 重构完成，**When** 检查源代码，**Then** 不存在 shadcn/ui 组件引用
3. **Given** 重构完成，**When** 检查 components.json，**Then** 文件已删除或更新

---

### Edge Cases

- 某些页面使用了深度定制的自定义组件，可能无法直接用 Ant Design 替换，需要保留部分自定义样式
- 部分页面（如通知页面）使用了 OLED 深色主题 (#0a0a0a)，需要确保与 Ant Design 深色模式兼容
- Tailwind CSS 与 Ant Design 样式可能存在冲突，需要合理处理优先级
- Next.js App Router 不支持直接使用 Ant Design 子组件（如 Select.Option），需要使用完整导入路径

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: 系统必须安装并配置 antd V6.x 和 @ant-design/nextjs-registry
- **FR-002**: 系统必须通过 ConfigProvider 配置主题，保持现有 Warm News Theme 色彩体系
- **FR-003**: 系统必须支持深色模式，且深色模式色彩与现有设计保持一致
- **FR-004**: 所有 src/components/ui/ 下的组件必须使用 Ant Design 组件替换
- **FR-005**: 所有页面中的卡片布局必须使用 Ant Design Card 组件
- **FR-006**: 所有列表展示必须使用 Ant Design List 或 Table 组件
- **FR-007**: 所有标签展示必须使用 Ant Design Tag 组件
- **FR-008**: 所有折叠内容必须使用 Ant Design Collapse 组件
- **FR-009**: 所有弹窗必须使用 Ant Design Modal 组件
- **FR-010**: 所有通知/消息反馈必须使用 Ant Design Message 或 Notification 组件
- **FR-011**: 所有加载状态必须使用 Ant Design Skeleton 或 Progress 组件
- **FR-012**: 所有表单必须使用 Ant Design Form 组件体系
- **FR-013**: 所有下拉菜单必须使用 Ant Design Dropdown 组件
- **FR-014**: 所有选项卡必须使用 Ant Design Tabs 组件
- **FR-015**: 所有工具提示必须使用 Ant Design Tooltip 组件
- **FR-016**: 系统必须移除所有 @radix-ui/* 依赖
- **FR-017**: 系统必须删除 components.json (shadcn 配置文件)
- **FR-018**: 系统必须移除 src/components/ui/ 下的旧组件文件
- **FR-019**: 系统必须保持 Tailwind CSS 用于自定义样式补充

### Key Entities

- **Theme Config**: Ant Design 主题配置，包含主色、背景色、圆角、阴影等设计 token
- **UI Components**: 可复用的 UI 组件，基于 Ant Design 封装
- **Page Layouts**: 页面布局模板，使用 Ant Design Layout 组件体系

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% 的页面在重构后视觉风格与原设计一致（通过视觉对比验证）
- **SC-002**: 项目 bundle 体积增长不超过 30%（通过构建输出验证）
- **SC-003**: 所有页面首次加载无样式闪烁（通过手动测试验证）
- **SC-004**: package.json 中不存在 @radix-ui/* 依赖（通过依赖检查验证）
- **SC-005**: 所有现有功能测试通过（通过 E2E 测试验证）
- **SC-006**: 深色模式切换正常工作，色彩与原设计一致（通过手动测试验证）
- **SC-007**: 移动端响应式布局正常工作（通过不同设备尺寸测试验证）

## Assumptions

- 项目将继续使用 Tailwind CSS 作为样式补充工具
- Ant Design V6.x 的所有组件都支持 Next.js App Router
- 现有的 tRPC API 接口不需要修改
- 现有的业务逻辑和数据流不需要修改
- Lucide Icons 可以继续使用，或迁移到 Ant Design Icons
