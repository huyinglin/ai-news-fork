# Tasks: GitHub OAuth Login

**Input**: Design documents from `/specs/003-wechat-github-auth/`
**Prerequisites**: plan.md ✅, spec.md ✅, research.md ✅, data-model.md ✅, contracts/ ✅

**Tests**: E2E 测试（Playwright）- Constitution VII 要求

**Organization**: 单一 User Story (GitHub Login - P1)，任务按依赖顺序组织

---

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1 = GitHub Login)
- Include exact file paths in descriptions

---

## Phase 1: Setup (环境配置)

**Purpose**: 配置 GitHub OAuth 所需的环境变量和依赖

- [x] T001 添加 GitHub OAuth 环境变量 Schema 到 src/env.js
- [x] T002 [P] 更新 .env.example 添加 AUTH_GITHUB_ID 和 AUTH_GITHUB_SECRET 示例

---

## Phase 2: Foundational (核心配置)

**Purpose**: NextAuth GitHub Provider 配置 - 所有功能的基础

**⚠️ CRITICAL**: UI 组件依赖此配置完成

- [x] T003 添加 GitHubProfile 接口定义到 src/server/auth/config.ts
- [x] T004 添加 GitHub Provider 到 src/server/auth/config.ts 的 providers 数组
- [x] T005 扩展 signIn callback 处理 GitHub 登录逻辑在 src/server/auth/config.ts

**Checkpoint**: GitHub OAuth 后端配置完成，可以处理 /api/auth/callback/github

---

## Phase 3: User Story 1 - GitHub Login (Priority: P1) 🎯 MVP

**Goal**: 用户可以使用 GitHub 账号快速登录 GitHub Sentinel 应用

**Independent Test**:
1. 访问 /login 页面
2. 点击 "使用 GitHub 登录" 按钮
3. 在 GitHub 授权页面授权
4. 自动跳转到 /dashboard
5. 显示 GitHub 头像和用户名

### 3.1 UI Components 实现

- [x] T006 [P] [US1] 创建 GitHubLoginButton 组件在 src/components/auth/GitHubLoginButton.tsx
- [x] T007 [P] [US1] 扩展错误消息添加 EmailRequired 到 src/components/auth/AuthErrorDisplay.tsx

### 3.2 Login Page 集成

- [x] T008 [US1] 在登录页面添加 GitHubLoginButton 到 src/app/(auth)/login/page.tsx

### 3.3 Account Linking 日志

- [x] T009 [US1] 添加 GitHub 账号关联日志到 signIn callback 在 src/server/auth/config.ts

**Checkpoint**: User Story 1 完成 - 用户可以使用 GitHub 登录

---

## Phase 4: Polish & Cross-Cutting Concerns

**Purpose**: 测试、文档和优化

### 4.1 E2E 测试

- [x] T010 [P] 创建 GitHub OAuth 登录 E2E 测试在 e2e/github-login.spec.ts
- [x] T011 [P] 创建 GitHub 错误处理 E2E 测试在 e2e/github-errors.spec.ts

### 4.2 验证与清理

- [x] T012 运行 npm run lint 验证代码规范
- [x] T013 运行 npm run build 验证构建成功
- [x] T014 执行 quickstart.md 验证流程验证完整功能

---

## Dependencies & Execution Order

### Phase Dependencies

```
Phase 1 (Setup)
    │
    ▼
Phase 2 (Foundational) ──────── BLOCKS ──────► Phase 3 (US1)
    │                                              │
    └──────────────────────────────────────────────┘
                                                   │
                                                   ▼
                                          Phase 4 (Polish)
```

### Task Dependencies

```
T001, T002 (parallel)
    │
    ▼
T003 → T004 → T005 (sequential - auth config)
    │
    ▼
T006, T007 (parallel - different files)
    │
    ▼
T008 (depends on T006)
    │
    ▼
T009 (depends on T005)
    │
    ▼
T010, T011 (parallel - E2E tests)
    │
    ▼
T012 → T013 → T014 (sequential - validation)
```

---

## Parallel Opportunities

### Setup Phase (Phase 1)
```bash
# 可并行执行:
Task: T001 - 添加环境变量 Schema 到 src/env.js
Task: T002 - 更新 .env.example
```

### UI Components (Phase 3.1)
```bash
# 可并行执行 (不同文件):
Task: T006 - 创建 GitHubLoginButton 组件
Task: T007 - 扩展错误消息
```

### E2E Tests (Phase 4.1)
```bash
# 可并行执行 (不同测试文件):
Task: T010 - 创建登录 E2E 测试
Task: T011 - 创建错误处理 E2E 测试
```

---

## Implementation Strategy

### MVP First (推荐)

1. Complete Phase 1: Setup (T001-T002)
2. Complete Phase 2: Foundational (T003-T005)
3. Complete Phase 3: User Story 1 (T006-T009)
4. **STOP and VALIDATE**: 手动测试 GitHub 登录流程
5. Deploy/demo if ready

### Full Implementation

1. Complete MVP steps above
2. Add Phase 4: Polish (T010-T014)
3. Run full E2E test suite
4. Create PR for review

---

## Notes

- 所有任务基于现有 Google OAuth 实现模式
- 无需修改数据库 Schema (Account 表已支持多提供者)
- T006 参考 GoogleLoginButton.tsx 组件结构
- T005 和 T009 修改同一文件，需顺序执行
- E2E 测试需要配置 GitHub OAuth Mock（参考 research.md）

---

## Summary

| 统计项 | 数量 |
|--------|------|
| 总任务数 | 14 |
| Setup 任务 | 2 |
| Foundational 任务 | 3 |
| User Story 1 任务 | 4 |
| Polish 任务 | 5 |
| 可并行任务 | 6 |
| MVP 任务数 | 9 (T001-T009) |
