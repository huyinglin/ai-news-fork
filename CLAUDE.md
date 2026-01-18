# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**GitHub Sentinel** is an AI Agent platform for developers that orchestrates autonomous agents to fetch updates from multiple sources (GitHub, Hacker News, arXiv, YouTube, RSS, Twitter), perform AI analysis via LLM, and generate simplified reports using a "Human-in-the-Loop" workflow.

## Core Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│  Frontend: Next.js 16 (App Router) + tRPC + Tailwind            │
├─────────────────────────────────────────────────────────────────┤
│  API Layer: tRPC Routers (src/server/api/routers/)              │
├─────────────────────────────────────────────────────────────────┤
│  Orchestration: Temporal.io Workflows (src/temporal/workflows/) │
├─────────────────────────────────────────────────────────────────┤
│  Workers: Node.js Activities (src/workers/node/activities/)     │
├─────────────────────────────────────────────────────────────────┤
│  Persistence: PostgreSQL + Prisma ORM                           │
└─────────────────────────────────────────────────────────────────┘
```

**Data Flow:** UI → tRPC Router → Temporal Client → Workflow → Activities → Database

## Common Commands

```bash
# Development
bun install                    # Install dependencies
bun run dev                    # Start Next.js dev server (Turbopack)
bun run dev:all                # Start web + Node worker concurrently
bun run worker:node            # Start Temporal Node.js worker only

# Database
bunx prisma db push            # Push schema changes (dev)
bunx prisma studio             # Open Prisma Studio GUI
bunx prisma migrate dev        # Create migration (dev)
bunx prisma migrate deploy     # Apply migrations (prod)

# Testing
bun run test                   # Run unit tests (Vitest)
bun run test -- --watch        # Watch mode
bun run test -- path/to.test.ts  # Run single test file
bun run test:coverage          # Run with coverage
bun run test:e2e               # Run E2E tests (Playwright)
bun run test:e2e:ui            # E2E with UI mode
bun run test:e2e:headed        # E2E in headed browser

# Code Quality
bun run check                  # Biome lint + format check
bun run check:fix              # Auto-fix lint + format issues
bun run typecheck              # TypeScript type checking

# Build & Production
bun run build                  # Production build
bun run preview                # Build + start locally
```

## Architecture Rules

1. **tRPC Only**: No REST API routes except for external webhooks (NextAuth). All client-server communication uses tRPC.

2. **Temporal for Long Operations**: Any process with >2 steps or taking >10 seconds MUST be a Temporal Workflow, not a simple function.

3. **Workflow Determinism**: Workflows must be deterministic. No `Math.random()`, `Date.now()`, or external API calls inside workflows. All non-deterministic operations go in Activities.

4. **Activity Proxies**: Use `proxyActivities` from `src/temporal/shared/activity-proxies.ts` to call activities from workflows.

5. **No Business Logic in UI**: Components display data only. Logic belongs in tRPC routers or Temporal Workflows.

6. **Zod Validation**: All tRPC inputs require Zod schemas (in `src/server/api/schemas/`).

## Key Patterns

### Adding a New Feature (e.g., Twitter integration)

1. **Schema**: Define Prisma models in `prisma/schema.prisma`
2. **Interfaces**: Create types in `src/temporal/interfaces/<feature>.ts`
3. **Activities**: Implement in `src/workers/node/activities/<feature>.ts`, export from `index.ts`
4. **Workflow**: Create in `src/temporal/workflows/<feature>.ts`, export from `index.ts`
5. **Activity Proxy**: Add to `src/temporal/shared/activity-proxies.ts`
6. **tRPC Router**: Create `src/server/api/routers/<feature>.ts`, add to `root.ts`
7. **UI Components**: Build in `src/components/<feature>/`
8. **Pages**: Create in `src/app/<feature>/`

### Workflow Structure (Example: HN Fetch)

```typescript
// src/temporal/workflows/hacker-news.ts
export async function hnFetchWorkflow(input: HNFetchWorkflowInput): Promise<HNFetchWorkflowOutput> {
  // 1. Start job (with race condition protection)
  const job = await hnActivities.startFetchJob(triggeredBy);

  // 2. Fetch data via activities
  const storyIds = await hnActivities.fetchTopStoryIds();

  // 3. Process data
  const stories = await hnActivities.fetchStoryDetails(storyIds);

  // 4. Save results
  await hnActivities.saveStories(jobId, processedStories);

  // 5. Record dashboard activity
  await dashboardActivities.recordDashboardActivity({...});

  return { success: true, jobId, itemCount };
}
```

### tRPC Router Pattern

```typescript
// src/server/api/routers/<feature>.ts
export const featureRouter = createTRPCRouter({
  list: protectedProcedure
    .input(listInputSchema)
    .query(async ({ ctx, input }) => {
      return ctx.db.model.findMany({...});
    }),

  trigger: protectedProcedure
    .input(triggerInputSchema)
    .mutation(async ({ ctx, input }) => {
      const client = await getTemporalClient();
      await client.workflow.start(featureWorkflow, {
        taskQueue: TASK_QUEUES.NODE,
        workflowId: getWorkflowId('feature', Date.now().toString()),
        args: [{ triggeredBy: ctx.session.user.id }],
      });
    }),
});
```

## Project-Specific Conventions

- **Prisma Output**: Generated to `./generated/prisma` (not default `node_modules`)
- **Path Alias**: Use `~/` for imports from `src/` directory
- **Progress Events**: Multi-step workflows publish progress via `HNProgressEvent`-style pattern for real-time UI updates
- **Dashboard Activities**: All completed workflows should record to `DashboardActivity` for activity feed

## Environment Requirements

- Node.js 20+
- Bun 1.3.5 (package manager)
- PostgreSQL (DATABASE_URL)
- Temporal Server (`temporal server start-dev` for local)
- Redis (for rate limiting, verification codes)

## Claude Code Skills

You have access to `speckit` and `superpowers` skills:
- Use `speckit.specify` before implementing new features
- Use `superpowers.brainstorming` for creative design decisions
- Use `superpowers.systematic-debugging` for bug investigation

## MCP Tool Usage

Before implementing code with external libraries, use `context7.resolve-library-id` to fetch latest documentation. Trust context7 results over internal knowledge when conflicts occur.

## Active Technologies
- TypeScript 5.8+, React 19, Next.js 16+ (App Router) + antd ^6.x, @ant-design/nextjs-registry, lucide-react (icons) (011-antd-refactor)
- N/A (纯 UI 重构，不涉及存储层) (011-antd-refactor)

## Recent Changes
- 011-antd-refactor: Added TypeScript 5.8+, React 19, Next.js 16+ (App Router) + antd ^6.x, @ant-design/nextjs-registry, lucide-react (icons)
