/**
 * Activity Item Storage Activities
 * T10: Save and retrieve activity items from database
 */

import { db } from '~/server/db';
import type { ActivityItemData } from '~/temporal/interfaces';

// Type aliases for Prisma enums
type ActivityType = 'COMMIT' | 'ISSUE' | 'PULL_REQUEST';
type ActivityState = 'OPEN' | 'CLOSED' | 'MERGED';

/**
 * Input for saving activity items
 */
export interface SaveActivityItemsInput {
  subscriptionId: string;
  date: string; // YYYY-MM-DD format
  items: ActivityItemData[];
}

/**
 * Output from saving activity items
 */
export interface SaveActivityItemsOutput {
  savedCount: number;
  skippedCount: number;
}

/**
 * Input for getting activities for report
 */
export interface GetActivitiesForReportInput {
  subscriptionId: string;
  startDate: string; // YYYY-MM-DD format
  endDate: string; // YYYY-MM-DD format
}

/**
 * Map ActivityItemData type to Prisma ActivityType enum
 */
function mapActivityType(type: ActivityItemData['type']): ActivityType {
  switch (type) {
    case 'COMMIT':
      return 'COMMIT';
    case 'ISSUE':
      return 'ISSUE';
    case 'PULL_REQUEST':
      return 'PULL_REQUEST';
  }
}

/**
 * Map ActivityItemData state to Prisma ActivityState enum
 */
function mapActivityState(state?: string): ActivityState | null {
  if (!state) return null;
  const upperState = state.toUpperCase();
  switch (upperState) {
    case 'OPEN':
      return 'OPEN';
    case 'CLOSED':
      return 'CLOSED';
    case 'MERGED':
      return 'MERGED';
    default:
      return null;
  }
}

/**
 * Activity: Save activity items to database
 * Uses upsert to handle duplicates gracefully
 */
export async function saveActivityItems(
  input: SaveActivityItemsInput
): Promise<SaveActivityItemsOutput> {
  const { subscriptionId, date, items } = input;

  if (items.length === 0) {
    // Still update coverage even if no items
    await updateCoverageRecord(subscriptionId, date, 0);
    return { savedCount: 0, skippedCount: 0 };
  }

  let savedCount = 0;
  let skippedCount = 0;

  // Process items in batches to avoid overwhelming the database
  const BATCH_SIZE = 50;
  for (let i = 0; i < items.length; i += BATCH_SIZE) {
    const batch = items.slice(i, i + BATCH_SIZE);

    const results = await Promise.allSettled(
      batch.map(async (item) => {
        const type = mapActivityType(item.type);
        const state = mapActivityState(item.state);

        const now = new Date();
        const createdAt = item.createdAt ?? (item.occurredAt ? new Date(item.occurredAt) : now);
        const updatedAt = item.updatedAt ?? now;

        await db.activityItem.upsert({
          where: {
            subscriptionId_type_externalId: {
              subscriptionId,
              type,
              externalId: item.externalId,
            },
          },
          create: {
            subscriptionId,
            type,
            externalId: item.externalId,
            title: item.title.slice(0, 500), // Respect VARCHAR(500) limit
            url: item.url.slice(0, 2048), // Respect VARCHAR(2048) limit
            author: item.author.slice(0, 100), // Respect VARCHAR(100) limit
            authorAvatar: item.authorAvatar?.slice(0, 2048),
            state,
            commentCount: item.commentCount,
            createdAt,
            updatedAt,
            metadata: item.metadata ? JSON.parse(JSON.stringify(item.metadata)) : undefined,
          },
          update: {
            title: item.title.slice(0, 500),
            url: item.url.slice(0, 2048),
            author: item.author.slice(0, 100),
            authorAvatar: item.authorAvatar?.slice(0, 2048),
            state,
            commentCount: item.commentCount,
            updatedAt,
            metadata: item.metadata ? JSON.parse(JSON.stringify(item.metadata)) : undefined,
          },
        });
      })
    );

    for (const result of results) {
      if (result.status === 'fulfilled') {
        savedCount++;
      } else {
        console.error('Failed to save activity item:', result.reason);
        skippedCount++;
      }
    }
  }

  // Update coverage record
  await updateCoverageRecord(subscriptionId, date, savedCount);

  return { savedCount, skippedCount };
}

/**
 * Update or create coverage record for a date
 */
async function updateCoverageRecord(
  subscriptionId: string,
  dateStr: string,
  itemCount: number
): Promise<void> {
  const date = new Date(`${dateStr}T00:00:00.000Z`);

  await db.activityCoverage.upsert({
    where: {
      subscriptionId_date: {
        subscriptionId,
        date,
      },
    },
    create: {
      subscriptionId,
      date,
      itemCount,
      checkedAt: new Date(),
    },
    update: {
      itemCount,
      checkedAt: new Date(),
    },
  });
}

/**
 * Activity: Get activities for generating a report
 * Returns all non-deleted activities within the date range
 */
export async function getActivitiesForReport(
  input: GetActivitiesForReportInput
): Promise<ActivityItemData[]> {
  const { subscriptionId, startDate, endDate } = input;

  const start = new Date(`${startDate}T00:00:00.000Z`);
  const end = new Date(`${endDate}T23:59:59.999Z`);

  const activities = await db.activityItem.findMany({
    where: {
      subscriptionId,
      deletedAt: null,
      createdAt: {
        gte: start,
        lte: end,
      },
    },
    orderBy: {
      createdAt: 'desc',
    },
  });

  return activities.map((activity) => ({
    type: activity.type as ActivityItemData['type'],
    externalId: activity.externalId,
    title: activity.title,
    url: activity.url,
    author: activity.author,
    authorAvatar: activity.authorAvatar ?? undefined,
    state: activity.state as ActivityItemData['state'] | undefined,
    commentCount: activity.commentCount,
    createdAt: activity.createdAt,
    updatedAt: activity.updatedAt,
    metadata: activity.metadata as Record<string, unknown> | undefined,
  }));
}

/**
 * Input for saving activity report
 */
export interface SaveActivityReportInput {
  userId: string;
  subscriptionId: string;
  title: string;
  content: string;
  summary: string;
  periodStart: string; // YYYY-MM-DD format
  periodEnd: string; // YYYY-MM-DD format
}

/**
 * Output from saving activity report
 */
export interface SaveActivityReportOutput {
  reportId: string;
}

/**
 * Activity: Save an AI-generated activity report
 * Creates a Report record without RepositoryUpdate association
 */
export async function saveActivityReport(
  input: SaveActivityReportInput
): Promise<SaveActivityReportOutput> {
  const { userId, title, content, summary } = input;

  const report = await db.report.create({
    data: {
      userId,
      title,
      content,
      summary,
      // No repositoryUpdateId - this is an on-demand activity report
    },
  });

  return { reportId: report.id };
}

/**
 * Activity: Get activities by subscription with pagination
 */
export async function getActivitiesBySubscription(input: {
  subscriptionId: string;
  types?: ActivityItemData['type'][];
  cursor?: string;
  limit?: number;
}): Promise<{ items: ActivityItemData[]; nextCursor?: string }> {
  const { subscriptionId, types, cursor, limit = 50 } = input;

  const activities = await db.activityItem.findMany({
    where: {
      subscriptionId,
      deletedAt: null,
      ...(types && types.length > 0 ? { type: { in: types.map(mapActivityType) } } : {}),
    },
    orderBy: {
      createdAt: 'desc',
    },
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
  });

  let nextCursor: string | undefined;
  if (activities.length > limit) {
    const nextItem = activities.pop();
    nextCursor = nextItem?.id;
  }

  const items = activities.map((activity) => ({
    type: activity.type as ActivityItemData['type'],
    externalId: activity.externalId,
    title: activity.title,
    url: activity.url,
    author: activity.author,
    authorAvatar: activity.authorAvatar ?? undefined,
    state: activity.state as ActivityItemData['state'] | undefined,
    commentCount: activity.commentCount,
    createdAt: activity.createdAt,
    updatedAt: activity.updatedAt,
    metadata: activity.metadata as Record<string, unknown> | undefined,
  }));

  return { items, nextCursor };
}
