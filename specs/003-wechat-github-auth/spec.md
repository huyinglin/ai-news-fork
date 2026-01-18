# Feature Specification: GitHub OAuth Login

**Feature Branch**: `003-wechat-github-auth`
**Created**: 2025-01-04
**Status**: Draft
**Input**: User description: "在登录项中，增加微信和 GitHub 的快捷登录"

## Clarifications

### Session 2025-01-04

- Q: 微信企业认证状态？ → A: 个人开发者无企业资质，移除微信登录，仅保留 GitHub 登录
- Q: OAuth 提供者管理功能是否需要实现？ → A: MVP 只实现 GitHub 登录，账号管理推迟到后续版本

## User Scenarios & Testing *(mandatory)*

### User Story 1 - GitHub Login (Priority: P1)

用户希望使用 GitHub 账号快速登录 GitHub Sentinel 应用。作为一个面向开发者的工具，GitHub 登录是最自然的认证方式，因为用户本身就是 GitHub 用户。

**Why this priority**: GitHub Sentinel 是一个 GitHub 仓库监控工具，目标用户是 GitHub 开发者。使用 GitHub OAuth 登录是最直接、最自然的认证方式，可以利用用户已有的 GitHub 身份，无需额外注册。

**Independent Test**: 在登录页面点击 "使用 GitHub 登录" 按钮 → 跳转到 GitHub 授权页面 → 授权后自动创建账号并登录 → 跳转到仪表板，显示用户 GitHub 头像和用户名。

**Acceptance Scenarios**:

1. **Given** 用户在登录页面且未登录, **When** 点击 "使用 GitHub 登录" 按钮, **Then** 跳转到 GitHub OAuth 授权页面
2. **Given** 用户在 GitHub 授权页面, **When** 授权应用访问, **Then** 自动创建/关联账号并跳转到仪表板
3. **Given** 用户已有邮箱密码账号, **When** 使用相同邮箱的 GitHub 账号登录, **Then** 自动关联到现有账号
4. **Given** 用户已登录, **When** 访问仪表板, **Then** 显示 GitHub 头像和用户名

---

### Edge Cases

- 用户取消 GitHub 授权时，返回登录页面并显示友好提示
- GitHub 邮箱未验证时，拒绝登录并提示用户先验证 GitHub 邮箱
- 网络超时或 OAuth 服务不可用时，显示错误提示并提供重试选项
- GitHub 返回的邮箱与现有账号冲突时，自动关联到现有账号

## Requirements *(mandatory)*

### Functional Requirements

**GitHub OAuth**:
- **FR-001**: 系统必须在登录页面显示 "使用 GitHub 登录" 按钮，带有 GitHub 官方图标
- **FR-002**: 系统必须支持 GitHub OAuth 2.0 授权码流程
- **FR-003**: 系统必须验证 GitHub 邮箱已验证，未验证则拒绝登录
- **FR-004**: 系统必须从 GitHub 获取用户头像、用户名、邮箱信息
- **FR-005**: 系统必须支持将 GitHub 账号关联到已有的邮箱密码账号
- **FR-006**: 系统必须支持每次登录显示 GitHub 账号选择页面

**通用要求**:
- **FR-007**: 系统必须记录所有 OAuth 登录事件（成功/失败/关联）
- **FR-008**: 系统必须在 OAuth 错误时显示用户友好的中文错误提示
- **FR-009**: 系统必须在数据库中存储 OAuth 提供者信息，确保 `provider + providerAccountId` 唯一
- **FR-010**: 系统必须在用户菜单中显示 GitHub 头像

### Key Entities

- **User**: 用户基本信息，支持 OAuth 提供者（已有 image 字段）
- **Account**: NextAuth 账号关联表，存储 provider、providerAccountId、access_token 等信息（已存在）

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 用户可以在 30 秒内完成 GitHub OAuth 登录流程
- **SC-002**: 90% 以上的 OAuth 登录尝试成功完成
- **SC-003**: 所有 OAuth 错误都有对应的中文错误提示
- **SC-004**: 现有邮箱密码用户可以无缝关联 GitHub 账号，无需重新注册
- **SC-005**: 登录后用户头像正确显示 GitHub 头像

## Assumptions

1. GitHub OAuth App 已在 GitHub Developer Settings 中创建
2. OAuth 回调地址已在 GitHub 配置正确
3. 生产环境使用 HTTPS（OAuth 安全要求）

## Out of Scope

- 微信登录（需要企业认证，个人开发者暂不支持）
- OAuth 提供者管理功能（查看/关联/解除第三方账号）- 推迟到后续版本
- GitHub Enterprise 私有部署支持
- 其他第三方登录（如 Twitter、Facebook、Apple）
- OAuth 令牌自动刷新（NextAuth 默认处理）
