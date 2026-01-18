# Tasks: Ant Design V6.x UI 重构

**Input**: Design documents from `/specs/011-antd-refactor/`
**Prerequisites**: plan.md (required), spec.md (required), research.md, data-model.md, contracts/

**Tests**: 不生成单元测试任务，使用 E2E 测试和视觉验证。

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3)
- Include exact file paths in descriptions

## Path Conventions

- **Project**: `src/` at repository root (Next.js App Router)
- UI 组件: `src/components/ui/` (待删除) → 直接使用 `antd`
- 页面: `src/app/`
- 主题配置: `src/lib/antd-theme.ts` (新建)
- Provider: `src/components/providers/AntdProvider.tsx` (新建)

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: 安装 Ant Design 依赖并创建基础配置

- [x] T001 Install antd and @ant-design/nextjs-registry via `bun add antd @ant-design/nextjs-registry`
- [x] T002 [P] Create theme configuration file in `src/lib/antd-theme.ts`
- [x] T003 [P] Create AntdProvider component in `src/components/providers/AntdProvider.tsx`
- [x] T004 Integrate AntdRegistry in root layout `src/app/layout.tsx`
- [x] T005 Update providers wrapper `src/app/providers.tsx` to include AntdProvider
- [x] T006 Verify basic Ant Design Button renders correctly (manual smoke test)

**Checkpoint**: Ant Design 环境配置完成，可以开始组件迁移

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: 无阻塞性前置任务，Phase 1 完成后可直接进入用户故事

**⚠️ CRITICAL**: Phase 1 必须完成后才能开始任何用户故事

**Checkpoint**: Foundation ready - 用户故事实现可以开始

---

## Phase 3: User Story 1 - 开发者配置 Ant Design 环境 (Priority: P1) 🎯 MVP

**Goal**: 在 Next.js App Router 项目中正确配置 Ant Design V6.x

**Independent Test**: 在一个简单页面中渲染 Ant Design Button 组件并验证样式正确加载

### Implementation for User Story 1

- [x] T007 [US1] Configure light theme tokens in `src/lib/antd-theme.ts` (colorPrimary: #B45309)
- [x] T008 [US1] Configure dark theme tokens in `src/lib/antd-theme.ts` (colorPrimary: #F59E0B)
- [x] T009 [US1] Add darkAlgorithm for dark mode in `src/lib/antd-theme.ts`
- [x] T010 [US1] Configure ConfigProvider with locale (zh_CN) in `src/components/providers/AntdProvider.tsx`
- [x] T011 [US1] Add App wrapper for hooks API support in `src/components/providers/AntdProvider.tsx`
- [x] T012 [US1] Test SSR rendering - verify no style flashing on page load

**Checkpoint**: US1 完成 - Ant Design 环境配置完成，主题正确应用

---

## Phase 4: User Story 2 - 主题配置迁移 (Priority: P1)

**Goal**: 将现有 CSS 变量主题系统迁移到 Ant Design ConfigProvider，保持 Warm News Theme 视觉风格

**Independent Test**: 对比重构前后的页面截图，验证主题色彩保持一致

### Implementation for User Story 2

- [x] T013 [US2] Map CSS variable --primary to colorPrimary token in `src/lib/antd-theme.ts`
- [x] T014 [US2] Map CSS variable --background to colorBgBase token in `src/lib/antd-theme.ts`
- [x] T015 [US2] Map CSS variable --card to colorBgContainer token in `src/lib/antd-theme.ts`
- [x] T016 [US2] Map CSS variable --foreground to colorText token in `src/lib/antd-theme.ts`
- [x] T017 [US2] Map CSS variable --border to colorBorder token in `src/lib/antd-theme.ts`
- [x] T018 [US2] Configure borderRadius token (8px) in `src/lib/antd-theme.ts`
- [x] T019 [US2] Configure component-specific tokens (Button, Card, Modal, Input) in `src/lib/antd-theme.ts`
- [x] T020 [US2] Create OLED theme variant for notifications page (#0a0a0a) in `src/lib/antd-theme.ts`
- [x] T021 [US2] Visual comparison test - capture screenshots before/after for main pages

**Checkpoint**: US2 完成 - 主题配置迁移完成，视觉风格保持一致

---

## Phase 5: User Story 3 - 通用布局组件迁移 (Priority: P2)

**Goal**: 迁移 Card、Dropdown、Separator 等布局相关组件

**Independent Test**: 访问任意页面，验证 Header、Sidebar、Card 布局正确显示

### Implementation for User Story 3

#### Card 组件迁移 (影响多个页面)
- [ ] T022 [P] [US3] Migrate Card usage in `src/components/hacker-news/NewsCard.tsx`
- [ ] T023 [P] [US3] Migrate Card usage in `src/components/arxiv/PaperCard.tsx`
- [ ] T024 [P] [US3] Migrate Card usage in `src/components/trending/RepoCard.tsx`
- [ ] T025 [P] [US3] Migrate Card usage in `src/components/trending/DeveloperCard.tsx`
- [ ] T026 [P] [US3] Migrate Card usage in `src/components/youtube/VideoCard.tsx`
- [ ] T027 [P] [US3] Migrate Card usage in `src/components/youtube/VideoNewsCard.tsx`
- [ ] T028 [P] [US3] Migrate Card usage in `src/components/rss/RssItemCard.tsx`
- [ ] T029 [P] [US3] Migrate Card usage in `src/components/subscription/SubscriptionCard.tsx`
- [ ] T030 [P] [US3] Migrate Card usage in `src/components/activity/RepoActivityCard.tsx`
- [ ] T031 [P] [US3] Migrate Card usage in `src/components/search/SearchResultCard.tsx`
- [ ] T032 [P] [US3] Migrate Card usage in `src/app/subscriptions/components/SourceCard.tsx`

#### Dropdown 组件迁移
- [ ] T033 [P] [US3] Migrate DropdownMenu in `src/components/layout/NotificationBell.tsx`
- [ ] T034 [P] [US3] Migrate navigation-menu usages (if any) to Ant Design Menu/Dropdown

#### Separator/Divider 组件迁移
- [ ] T035 [P] [US3] Replace Separator with Ant Design Divider in all files using `~/components/ui/separator`

**Checkpoint**: US3 完成 - 布局组件迁移完成，页面结构正常

---

## Phase 6: User Story 4 - 数据展示组件迁移 (Priority: P2)

**Goal**: 迁移 Tag、Tabs、Tooltip、Collapse 等数据展示组件

**Independent Test**: 访问 Hacker News、RSS、GitHub 等列表页面，验证数据正确展示

### Implementation for User Story 4

#### Badge/Tag 组件迁移
- [ ] T036 [P] [US4] Migrate Badge to Ant Design Tag in `src/components/hacker-news/NewsCard.tsx`
- [ ] T037 [P] [US4] Migrate Badge to Ant Design Tag in `src/components/arxiv/PaperCard.tsx`
- [ ] T038 [P] [US4] Migrate Badge to Ant Design Tag in `src/components/trending/RepoCard.tsx`
- [ ] T039 [P] [US4] Migrate Badge to Ant Design Tag in `src/components/activity/ActivityItem.tsx`

#### Tabs 组件迁移
- [ ] T040 [P] [US4] Migrate Tabs to Ant Design Tabs (items prop) in `src/components/trending/DateRangeSelector.tsx`
- [ ] T041 [P] [US4] Migrate any other Tabs usages to Ant Design Tabs with items prop

#### Tooltip 组件迁移
- [ ] T042 [P] [US4] Migrate Tooltip usages to Ant Design Tooltip in feature components
- [ ] T043 [P] [US4] Update all `~/components/ui/tooltip` imports to use antd Tooltip

#### Select 组件迁移
- [ ] T044 [P] [US4] Migrate Select in `src/components/subscription/CycleSelector.tsx`
- [ ] T045 [P] [US4] Migrate Select in `src/components/youtube/ChannelFilter.tsx`
- [ ] T046 [P] [US4] Migrate Select in `src/components/youtube/StatusFilter.tsx`
- [ ] T047 [P] [US4] Migrate Select in `src/components/rss/RssFeedFilter.tsx`
- [ ] T048 [P] [US4] Migrate Select in `src/components/activity/ActivityTypeFilter.tsx`
- [ ] T049 [P] [US4] Migrate Select in `src/components/activity/DateRangeFilter.tsx`

**Checkpoint**: US4 完成 - 数据展示组件迁移完成，列表和标签正常显示

---

## Phase 7: User Story 5 - 反馈组件迁移 (Priority: P2)

**Goal**: 迁移 Modal、Skeleton、Progress、Alert、Message/Notification 等反馈组件

**Independent Test**: 触发通知、打开弹窗、等待加载等操作，验证反馈组件正常工作

### Implementation for User Story 5

#### Dialog/Modal 组件迁移
- [ ] T050 [P] [US5] Migrate Dialog to Ant Design Modal in `src/components/subscription/AddSubscriptionDialog.tsx`
- [ ] T051 [P] [US5] Migrate Dialog to Ant Design Modal in `src/app/subscriptions/components/AddSourceDialog.tsx`
- [ ] T052 [P] [US5] Update all Modal usages to use open/onCancel props (V6 pattern)

#### Skeleton 组件迁移
- [ ] T053 [P] [US5] Migrate Skeleton in `src/components/hacker-news/NewsList.tsx`
- [ ] T054 [P] [US5] Migrate Skeleton in `src/components/arxiv/PaperList.tsx`
- [ ] T055 [P] [US5] Migrate Skeleton in `src/components/trending/RepoList.tsx`
- [ ] T056 [P] [US5] Migrate Skeleton in `src/components/rss/RssItemList.tsx`
- [ ] T057 [P] [US5] Migrate Skeleton in `src/components/notification/NotificationList.tsx`

#### Progress 组件迁移
- [ ] T058 [P] [US5] Migrate Progress in `src/components/activity/FetchProgress.tsx`
- [ ] T059 [P] [US5] Migrate Progress in `src/components/hacker-news/ProgressPanel.tsx`
- [ ] T060 [P] [US5] Migrate Progress in `src/components/arxiv/ProgressPanel.tsx`
- [ ] T061 [P] [US5] Migrate Progress in `src/components/trending/ProgressPanel.tsx`
- [ ] T062 [P] [US5] Migrate Progress in `src/components/youtube/ProcessingProgress.tsx`
- [ ] T063 [P] [US5] Migrate Progress in `src/components/shared/progress/GenericProgressPanel.tsx`
- [ ] T064 [P] [US5] Migrate Progress in `src/components/shared/progress/ProgressStep.tsx`
- [ ] T065 [P] [US5] Migrate Progress in `src/components/subscription/UpdateProgress.tsx`

#### Alert 组件迁移
- [ ] T066 [P] [US5] Migrate Alert in `src/components/activity/MissingDataAlert.tsx`
- [ ] T067 [P] [US5] Migrate Alert in `src/components/auth/AuthErrorDisplay.tsx`

#### Toast/Message/Notification 迁移
- [ ] T068 [US5] Create useMessage hook wrapper in `src/hooks/useAntdMessage.ts`
- [ ] T069 [US5] Replace toast usage with Ant Design message/notification hooks

**Checkpoint**: US5 完成 - 反馈组件迁移完成，通知和加载状态正常

---

## Phase 8: User Story 6 - 表单组件迁移 (Priority: P3)

**Goal**: 迁移 Form、Input、Checkbox、Label 等表单组件

**Independent Test**: 填写设置表单并提交，验证表单验证和提交功能正常

### Implementation for User Story 6

#### Input 组件迁移
- [ ] T070 [P] [US6] Migrate Input in `src/components/hacker-news/SearchBar.tsx`
- [ ] T071 [P] [US6] Migrate Input in `src/components/arxiv/SearchBar.tsx`
- [ ] T072 [P] [US6] Migrate Input in `src/components/twitter/SearchBar.tsx`
- [ ] T073 [P] [US6] Migrate Input in `src/components/search/SearchBar.tsx`
- [ ] T074 [P] [US6] Migrate Input in `src/components/auth/PhoneLoginForm.tsx`
- [ ] T075 [P] [US6] Migrate Input in `src/components/auth/SmsCodeInput.tsx`

#### Form 组件迁移
- [ ] T076 [P] [US6] Migrate Form in `src/components/hacker-news/HNSettingsForm.tsx`
- [ ] T077 [P] [US6] Migrate Form in `src/components/subscription/AddSubscriptionForm.tsx`
- [ ] T078 [P] [US6] Migrate Form in `src/components/twitter/SettingsForm.tsx`
- [ ] T079 [P] [US6] Migrate Form in `src/app/settings/SettingsForm.tsx`
- [ ] T080 [P] [US6] Migrate Form in `src/app/(auth)/login/page.tsx`
- [ ] T081 [P] [US6] Migrate Form in `src/app/(auth)/register/page.tsx`

#### Checkbox 组件迁移
- [ ] T082 [P] [US6] Migrate Checkbox usages to Ant Design Checkbox

#### Label/Form.Item 迁移
- [ ] T083 [US6] Replace Label with Ant Design Form.Item in all form components

#### Button 组件迁移
- [ ] T084 [P] [US6] Migrate Button in `src/components/auth/GitHubLoginButton.tsx`
- [ ] T085 [P] [US6] Migrate Button in `src/components/auth/GoogleLoginButton.tsx`
- [ ] T086 [P] [US6] Migrate Button in `src/components/auth/CaptchaButton.tsx`
- [ ] T087 [P] [US6] Migrate Button in `src/components/hacker-news/FetchButton.tsx`
- [ ] T088 [P] [US6] Migrate Button in `src/components/arxiv/FetchButton.tsx`
- [ ] T089 [P] [US6] Migrate Button in `src/components/trending/FetchButton.tsx`
- [ ] T090 [P] [US6] Migrate Button in `src/components/twitter/FetchButton.tsx`
- [ ] T091 [US6] Migrate all remaining Button usages to Ant Design Button

#### Avatar 组件迁移
- [ ] T092 [P] [US6] Migrate Avatar usages to Ant Design Avatar

**Checkpoint**: US6 完成 - 表单组件迁移完成，表单验证和提交正常

---

## Phase 9: User Story 7 - 移除旧 UI 框架依赖 (Priority: P3)

**Goal**: 彻底移除 Radix UI、shadcn/ui 等旧框架的代码和配置

**Independent Test**: 检查 package.json 依赖和构建输出，验证旧框架已完全移除

### Implementation for User Story 7

#### 删除旧 UI 组件文件
- [ ] T093 [P] [US7] Delete `src/components/ui/button.tsx`
- [ ] T094 [P] [US7] Delete `src/components/ui/card.tsx`
- [ ] T095 [P] [US7] Delete `src/components/ui/dialog.tsx`
- [ ] T096 [P] [US7] Delete `src/components/ui/dropdown-menu.tsx`
- [ ] T097 [P] [US7] Delete `src/components/ui/tabs.tsx`
- [ ] T098 [P] [US7] Delete `src/components/ui/tooltip.tsx`
- [ ] T099 [P] [US7] Delete `src/components/ui/progress.tsx`
- [ ] T100 [P] [US7] Delete `src/components/ui/select.tsx`
- [ ] T101 [P] [US7] Delete `src/components/ui/skeleton.tsx`
- [ ] T102 [P] [US7] Delete `src/components/ui/toast.tsx`
- [ ] T103 [P] [US7] Delete `src/components/ui/alert.tsx`
- [ ] T104 [P] [US7] Delete `src/components/ui/input.tsx`
- [ ] T105 [P] [US7] Delete `src/components/ui/checkbox.tsx`
- [ ] T106 [P] [US7] Delete `src/components/ui/label.tsx`
- [ ] T107 [P] [US7] Delete `src/components/ui/avatar.tsx`
- [ ] T108 [P] [US7] Delete `src/components/ui/separator.tsx`
- [ ] T109 [P] [US7] Delete `src/components/ui/badge.tsx`
- [ ] T110 [P] [US7] Delete `src/components/ui/navigation-menu.tsx`
- [ ] T111 [P] [US7] Delete `src/components/ui/spinner.tsx`

#### 删除配置文件
- [ ] T112 [US7] Delete `components.json` (shadcn configuration)

#### 移除依赖
- [ ] T113 [US7] Remove @radix-ui/* dependencies from package.json (12 packages)
- [ ] T114 [US7] Remove class-variance-authority from package.json
- [ ] T115 [US7] Run `bun install` to update lockfile
- [ ] T116 [US7] Verify no @radix-ui imports remain in codebase via grep

#### 清理工具函数
- [ ] T117 [US7] Review and clean up `src/lib/utils.ts` if it contains shadcn-specific utilities

**Checkpoint**: US7 完成 - 旧框架依赖完全移除

---

## Phase 10: Polish & Cross-Cutting Concerns

**Purpose**: 最终验证和优化

- [ ] T118 Run `bun run typecheck` - 确保无类型错误
- [ ] T119 Run `bun run check` - 确保代码风格一致
- [ ] T120 Run `bun run build` - 验证生产构建成功
- [ ] T121 Compare bundle size before/after - 验证增长 ≤30%
- [ ] T122 Run E2E tests `bun run test:e2e` - 验证所有功能正常
- [ ] T123 Manual visual regression test - 对比主要页面截图
- [ ] T124 Test dark mode switching - 验证深色模式正常
- [ ] T125 Test responsive layout on mobile - 验证移动端布局
- [ ] T126 Update CLAUDE.md if needed with new Ant Design conventions

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies - can start immediately
- **Foundational (Phase 2)**: N/A for this feature
- **User Stories (Phase 3-9)**: All depend on Phase 1 completion
  - US1 and US2 (P1) should complete before US3-5 (P2)
  - US3, US4, US5 (P2) can proceed in parallel
  - US6 (P3) can proceed after basic components migrated
  - US7 (P3) MUST be last - only after all migrations complete
- **Polish (Phase 10)**: Depends on all user stories being complete

### User Story Dependencies

```
US1 (P1) ──► US2 (P1) ──┬──► US3 (P2) ──┐
                        ├──► US4 (P2) ──┼──► US6 (P3) ──► US7 (P3) ──► Polish
                        └──► US5 (P2) ──┘
```

- **US1**: 配置环境 - 必须首先完成
- **US2**: 主题迁移 - 依赖 US1
- **US3, US4, US5**: 组件迁移 - 依赖 US2，可并行
- **US6**: 表单组件 - 依赖 US3-5 完成大部分基础组件
- **US7**: 清理依赖 - 必须最后，所有迁移完成后

### Parallel Opportunities

- Phase 1: T002, T003 可并行
- Phase 5 (US3): T022-T035 所有 Card/Dropdown/Separator 迁移可并行
- Phase 6 (US4): T036-T049 所有 Tag/Tabs/Tooltip/Select 迁移可并行
- Phase 7 (US5): T050-T069 所有反馈组件迁移可并行
- Phase 8 (US6): T070-T092 所有表单组件迁移可并行
- Phase 9 (US7): T093-T111 所有文件删除可并行

---

## Parallel Example: User Story 3 (Card Migration)

```bash
# Launch all Card migrations in parallel:
Task: "Migrate Card usage in src/components/hacker-news/NewsCard.tsx"
Task: "Migrate Card usage in src/components/arxiv/PaperCard.tsx"
Task: "Migrate Card usage in src/components/trending/RepoCard.tsx"
Task: "Migrate Card usage in src/components/youtube/VideoCard.tsx"
# ... etc
```

---

## Implementation Strategy

### MVP First (User Story 1-2 Only)

1. Complete Phase 1: Setup
2. Complete Phase 3: US1 (环境配置)
3. Complete Phase 4: US2 (主题迁移)
4. **STOP and VALIDATE**: 验证 Ant Design 正确集成，主题正确应用
5. Demo: 展示基础按钮和主题色彩

### Incremental Delivery

1. Complete US1+US2 → 基础配置完成 (MVP!)
2. Add US3 (布局) → 页面结构正常
3. Add US4 (数据展示) → 列表和标签正常
4. Add US5 (反馈) → 通知和加载正常
5. Add US6 (表单) → 表单功能完整
6. Add US7 (清理) → 依赖移除，项目干净
7. Polish → 最终验证

### Parallel Team Strategy

With multiple developers:

1. Team completes Phase 1 together
2. One person: US1 → US2 (主题配置)
3. Once US2 done:
   - Developer A: US3 (布局组件)
   - Developer B: US4 (数据展示)
   - Developer C: US5 (反馈组件)
4. After US3-5: US6 (表单组件)
5. Final: US7 (清理) by any developer

---

## Notes

- [P] tasks = different files, no dependencies
- [US?] label maps task to specific user story for traceability
- 每个用户故事应该可以独立完成和测试
- Commit after each task or logical group
- 在任何 Checkpoint 处停下来验证
- 避免: 模糊任务、同文件冲突、破坏独立性的跨故事依赖
- V6 特别注意: 使用 items prop 替代子组件、使用 hooks API、variant 替代 bordered
