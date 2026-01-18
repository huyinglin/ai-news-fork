# Implementation Plan: Google Account Login

**Branch**: `002-google-auth` | **Date**: 2026-01-04 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `/specs/002-google-auth/spec.md`

**Note**: This template is filled in by the `/speckit.plan` command. See `.specify/templates/commands/plan.md` for the execution workflow.

## Summary

Enable Google OAuth 2.0 authentication for GitHub Sentinel, allowing users to log in with their Google accounts. The implementation will extend the existing NextAuth.js configuration with the Google provider, leverage the existing Account model for OAuth token storage, and support automatic account creation for new users while linking to existing accounts by matching email.

## Technical Context

**Language/Version**: TypeScript 5.x (Node.js 20+)
**Primary Dependencies**: Next.js 16.1.1, NextAuth.js v5 (beta.25), Prisma 6.6.0, Zod 3.24.2
**Storage**: PostgreSQL + Prisma ORM
**Testing**: Playwright (E2E), Vitest (unit)
**Target Platform**: Web (Next.js App Router)
**Project Type**: Web application (T3 Stack)
**Performance Goals**: Login flow < 30 seconds (SC-001), account creation < 2 seconds (SC-003)
**Constraints**: Session persistence 7 days (SC-005), zero duplicate accounts (SC-004)
**Scale/Scope**: Single OAuth provider (Google), existing user base extension

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Gate | Status |
|-----------|------|--------|
| I. Durable Execution First | OAuth is a quick 2-step process (<10s) | ✅ NOT REQUIRED - handled by NextAuth.js |
| II. Polyglot Worker Architecture | No AI/data processing required | ✅ N/A - pure web authentication |
| III. Type-Safe Boundaries | Zod validation + Prisma schema | ✅ REQUIRED - will add schemas |
| IV. T3 Stack Conventions | Next.js App Router + tRPC | ✅ COMPLIANT - following patterns |
| V. Separation of Concerns | UI (button) → Auth config → DB | ✅ COMPLIANT |
| VI. Observability by Design | Logging for auth events | ✅ REQUIRED - add structured logging |
| VII. Test & Validate | E2E tests for OAuth flow | ✅ REQUIRED - add Playwright tests |

**All gates pass.** This feature is a simple extension to the existing authentication system and does not violate any constitution principles.

## Project Structure

### Documentation (this feature)

```text
specs/002-google-auth/
├── plan.md              # This file (/speckit.plan command output)
├── research.md          # Phase 0 output (/speckit.plan command)
├── data-model.md        # Phase 1 output (/speckit.plan command)
├── quickstart.md        # Phase 1 output (/speckit.plan command)
├── contracts/           # Phase 1 output (/speckit.plan command)
└── tasks.md             # Phase 2 output (/speckit.tasks command - NOT created by /speckit.plan)
```

### Source Code (repository root)

```text
src/
├── app/                      # Next.js Pages (UI)
│   ├── login/
│   │   └── page.tsx          # MODIFY: Add Google login button
│   └── api/auth/[...nextauth]/
│       └── route.ts          # EXISTING: Auth API route
├── server/
│   ├── auth/
│   │   ├── config.ts         # MODIFY: Add Google provider
│   │   └── index.ts          # EXISTING: Auth exports
│   └── api/routers/          # tRPC routers (no changes needed)
└── components/
    └── auth/
        └── GoogleLoginButton.tsx  # NEW: Google login button component

prisma/
└── schema.prisma             # MODIFY: Extend User model with image field
```

**Structure Decision**: Using existing T3 Stack web application structure. Only modifying authentication layer files.

## Complexity Tracking

> No constitution violations. This feature extends existing patterns.

| Aspect | Complexity | Justification |
|--------|------------|---------------|
| OAuth Provider | Low | NextAuth.js has built-in Google provider |
| Account Linking | Medium | Existing Account model already supports OAuth |
| User Model Extension | Low | Add optional `image` field for profile picture |
| UI Changes | Low | Single button addition to login page |
