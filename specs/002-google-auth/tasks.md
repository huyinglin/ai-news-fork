# Tasks: Google Account Login

**Input**: Design documents from `/specs/002-google-auth/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md, risk-analysis.md

**Tests**: E2E tests are included as requested in constitution (Principle VII: Test & Validate).

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

---

## ⚠️ Risk Mitigation Summary

> 详见 `risk-analysis.md`

### 🔴 高风险
| ID | 风险 | 解决方案 | 对应任务 |
|----|------|----------|----------|
| R1 | 账号劫持 (恶意邮箱匹配) | 验证 `email_verified === true` | T007 |
| R2 | 重复账号创建 | `@@unique([provider, providerAccountId])` 约束 | T003 |
| R3 | OAuth Callback 重放攻击 | 验证 NextAuth state/PKCE 保护 | T033 |

### 🟡 中风险
| ID | 风险 | 解决方案 | 对应任务 |
|----|------|----------|----------|
| R4 | Redirect URI 配置错误 | Zod 验证 URI 格式 + 文档 | T002, T034 |
| R5 | Token 泄露 | 仅用于认证，监控异常访问 | T035 |
| R6 | Session Fixation | 验证登录后 session 轮换 | T036 |
| R7 | CSRF 攻击 | 验证 NextAuth CSRF 保护 | T037 |

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3, US4)
- Include exact file paths in descriptions

## Path Conventions

- **Web app (T3 Stack)**: `src/` at repository root
- Auth config: `src/server/auth/`
- Components: `src/components/`
- Pages: `src/app/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Environment configuration and database schema updates

- [x] T001 Update .env.example with AUTH_GOOGLE_ID and AUTH_GOOGLE_SECRET variables
- [x] T002 Add Google OAuth environment variables to src/env.js Zod schema with URI format validation [R4]
- [x] T003 Update prisma/schema.prisma: make password optional (String?) and add image field to User model; verify @@unique([provider, providerAccountId]) constraint exists [R2]
- [x] T004 Run database migration with `bun prisma migrate dev --name add-user-image-oauth`

**Checkpoint**: Environment and database ready for Google OAuth implementation

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core auth infrastructure that MUST be complete before ANY user story can be implemented

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [x] T005 Add Google provider import to src/server/auth/config.ts
- [x] T006 Configure Google provider in authConfig.providers array in src/server/auth/config.ts
- [x] T007 Add signIn callback for email verification (FR-009) in src/server/auth/config.ts - reject if `email_verified !== true` [R1]
- [x] T008 [P] Create GoogleLoginButton component in src/components/auth/GoogleLoginButton.tsx
- [x] T009 [P] Create AuthErrorDisplay component for OAuth errors in src/components/auth/AuthErrorDisplay.tsx

**Checkpoint**: Foundation ready - user story implementation can now begin

---

## Phase 3: User Story 1 & 2 - Login with Google + First-time Registration (Priority: P1) 🎯 MVP

**Goal**: Enable users to log in with Google and automatically create accounts for new users

**Independent Test**: Click "Login with Google" button → Complete Google auth → Verify redirect to dashboard with session established. For new users, verify account is created with correct email/name/image.

**Stories Combined**: US1 (Login) and US2 (Registration) are implemented together because they share the same OAuth flow.

### Implementation for User Stories 1 & 2

- [x] T010 [US1] Update login page to import and render GoogleLoginButton in src/app/login/page.tsx
- [x] T011 [US1] Add Google button styling with proper spacing and divider in src/app/login/page.tsx
- [x] T012 [US1] Handle OAuth error query parameter display in src/app/login/page.tsx
- [x] T013 [US2] Verify NextAuth auto-creates User and Account records on first Google login (no code needed, just test)
- [x] T014 [US1] Add structured logging for Google auth events in src/server/auth/config.ts
- [x] T015 [P] [US1] E2E test: Google login button visible on login page in e2e/google-auth.spec.ts
- [x] T016 [P] [US1] E2E test: Click Google button redirects correctly in e2e/google-auth.spec.ts

**Checkpoint**: Users can log in with Google, new accounts auto-created, redirected to dashboard

---

## Phase 4: User Story 3 - Existing User Account Linking (Priority: P2)

**Goal**: Allow existing email/password users to log in with Google and have accounts linked

**Independent Test**: Create user with email/password → Log in with Google using same email → Verify logged into same account with access to existing data.

### Implementation for User Story 3

- [x] T017 [US3] Verify account linking behavior with matching email in src/server/auth/config.ts (test existing signIn callback)
- [x] T018 [US3] Update signIn callback to log account linking events in src/server/auth/config.ts
- [x] T019 [P] [US3] E2E test: Existing user can link Google account in e2e/google-auth-linking.spec.ts

**Checkpoint**: Existing users can link Google account, access all their data

---

## Phase 5: User Story 4 - Logout from Google Session (Priority: P2)

**Goal**: Users can log out and have their session properly terminated

**Independent Test**: Log in with Google → Click logout → Verify redirect to login page → Try to access dashboard → Verify redirect to login.

### Implementation for User Story 4

- [x] T020 [US4] Verify existing logout functionality works for Google sessions (no code changes expected)
- [x] T021 [P] [US4] E2E test: Logout terminates Google session correctly in e2e/google-auth-logout.spec.ts

**Checkpoint**: Logout works correctly for Google-authenticated users

---

## Phase 6: User Profile Picture Display

**Goal**: Display Google profile picture in the application UI

**Independent Test**: Log in with Google → Navigate to dashboard/profile → Verify profile picture displays.

### Implementation

- [x] T022 Update session callback to include user image in src/server/auth/config.ts
- [x] T023 [P] Update UserNav component to display profile picture in src/components/layout/MainLayout.tsx
- [x] T024 [P] Add fallback avatar for users without profile picture in src/components/layout/MainLayout.tsx

**Checkpoint**: User profile pictures display from Google

---

## Phase 7: Error Handling & Edge Cases

**Goal**: Handle all OAuth error scenarios gracefully

**Independent Test**: Trigger various error scenarios → Verify user-friendly error messages display.

### Implementation

- [x] T025 Handle cancelled auth flow (return to login with no error) in src/components/auth/AuthErrorDisplay.tsx
- [x] T026 Handle unverified email error message in src/components/auth/AuthErrorDisplay.tsx
- [x] T027 Handle network/callback errors with retry option in src/components/auth/AuthErrorDisplay.tsx
- [x] T028 [P] E2E test: Error scenarios display correct messages in e2e/google-auth-errors.spec.ts

**Checkpoint**: All error scenarios handled gracefully

---

## Phase 8: Security Verification (Risk Mitigation)

**Purpose**: Verify all security controls are properly implemented

**⚠️ CRITICAL**: These tasks address identified risks from risk-analysis.md

### High Risk Verification

- [x] T033 [R3] Verify NextAuth state parameter and PKCE protection against callback replay attacks in e2e/security/oauth-replay.spec.ts

### Medium Risk Verification

- [x] T034 [P] [R4] Add redirect URI format validation in quickstart.md troubleshooting section
- [x] T035 [P] [R5] Add auth event logging for token access monitoring in src/server/auth/config.ts
- [x] T036 [R6] E2E test: Verify session ID changes after Google login (session fixation protection) in e2e/security/session-fixation.spec.ts
- [x] T037 [R7] E2E test: Verify CSRF token required for auth actions in e2e/security/csrf-protection.spec.ts

**Checkpoint**: All security controls verified and documented

---

## Phase 9: Polish & Cross-Cutting Concerns

**Purpose**: Final validation and documentation

- [x] T038 Run full E2E test suite to verify all Google auth scenarios
- [x] T039 Validate against quickstart.md verification checklist
- [x] T040 Update CLAUDE.md to mark 002-google-auth as complete
- [x] T041 [P] Run typecheck and lint to ensure code quality

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies - can start immediately
- **Foundational (Phase 2)**: Depends on Setup completion - BLOCKS all user stories
- **User Stories (Phase 3-5)**: All depend on Foundational phase completion
  - US1 & US2 can start immediately after Phase 2
  - US3 can start after Phase 2 (independent of US1/US2)
  - US4 can start after Phase 2 (independent of other stories)
- **Profile Picture (Phase 6)**: Depends on Phase 3 (needs Google auth working)
- **Error Handling (Phase 7)**: Depends on Phase 2 (needs auth infrastructure)
- **Security (Phase 8)**: Depends on Phase 3 (needs working auth to test)
  - T033 (replay attack) requires OAuth flow working
  - T036 (session fixation) requires login working
  - T037 (CSRF) requires auth actions working
- **Polish (Phase 9)**: Depends on all previous phases including Security

### User Story Dependencies

- **User Story 1 & 2 (P1)**: Can start after Foundational (Phase 2) - No dependencies on other stories
- **User Story 3 (P2)**: Can start after Foundational (Phase 2) - Independent of US1/US2
- **User Story 4 (P2)**: Can start after Foundational (Phase 2) - Independent of other stories

### Within Each User Story

- Config changes before UI changes
- Backend before frontend
- Implementation before E2E tests
- Story complete before moving to next priority

### Parallel Opportunities

- T008 and T009 can run in parallel (different components)
- T015 and T016 can run in parallel (different test scenarios)
- T023 and T024 can run in parallel (different concerns)
- All E2E tests for a user story can be written in parallel

---

## Parallel Example: Phase 2 (Foundational)

```bash
# After T005-T007 complete (auth config), launch component tasks in parallel:
Task: T008 "Create GoogleLoginButton component in src/components/auth/GoogleLoginButton.tsx"
Task: T009 "Create AuthErrorDisplay component in src/components/auth/AuthErrorDisplay.tsx"
```

## Parallel Example: Phase 6 (Profile Picture)

```bash
# After T022 complete (session callback), launch UI tasks in parallel:
Task: T023 "Update UserNav component to display profile picture"
Task: T024 "Add fallback avatar for users without profile picture"
```

---

## Implementation Strategy

### MVP First (User Story 1 & 2 Only)

1. Complete Phase 1: Setup
2. Complete Phase 2: Foundational (CRITICAL - blocks all stories)
3. Complete Phase 3: User Stories 1 & 2
4. **STOP and VALIDATE**: Test Google login and auto-registration
5. Deploy/demo if ready

### Incremental Delivery

1. Complete Setup + Foundational → Foundation ready
2. Add User Stories 1 & 2 → Test independently → Deploy/Demo (MVP!)
3. Add User Story 3 (Account Linking) → Test independently → Deploy/Demo
4. Add User Story 4 (Logout) → Test independently → Deploy/Demo
5. Add Profile Picture Display → Deploy/Demo
6. Add Error Handling → Polish
7. **Security Verification → All risks mitigated and tested**
8. Final polish → Production ready

### Estimated Task Count by Phase

| Phase | Tasks | Parallel Opportunities | Risk Coverage |
|-------|-------|------------------------|---------------|
| Phase 1: Setup | 4 | 0 | R2, R4 |
| Phase 2: Foundational | 5 | 2 | R1 |
| Phase 3: US1 & US2 | 7 | 2 | - |
| Phase 4: US3 | 3 | 1 | - |
| Phase 5: US4 | 2 | 1 | - |
| Phase 6: Profile Picture | 3 | 2 | - |
| Phase 7: Error Handling | 4 | 1 | - |
| Phase 8: Security | 5 | 2 | R3, R4, R5, R6, R7 |
| Phase 9: Polish | 4 | 1 | - |
| **Total** | **37** | **12** | **7 risks** |

---

## Notes

- [P] tasks = different files, no dependencies
- [Story] label maps task to specific user story for traceability
- Each user story should be independently completable and testable
- E2E tests use Playwright as per project setup
- Commit after each task or logical group
- Stop at any checkpoint to validate story independently
- Google OAuth requires real credentials - use test accounts in development
