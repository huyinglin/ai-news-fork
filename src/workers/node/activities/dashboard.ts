/**
 * Dashboard Activity Recording
 * Feature: Dashboard Activity Record System
 *
 * Records workflow completion activities for display on the dashboard
 */

import { db } from '~/server/db';
import type { DashboardActivityStatus, DashboardActivityType } from '../../../../generated/prisma';

// ============================================
// Types
// ============================================

export interface RecordDashboardActivityInput {
  type: DashboardActivityType;
  status: DashboardActivityStatus;
  title: string;
  summary?: string;
  itemCount: number;
  contentType?: string;
  contentId?: string;
  contentIds?: string[];
  sourceJobId?: string;
  sourceJobType?: string;
  triggeredBy?: string;
  startedAt?: Date;
  errorMessage?: string;
}

export interface RecordDashboardActivityResult {
  activityId: string;
}

// ============================================
// Activity: recordDashboardActivity
// ============================================

/**
 * Record a dashboard activity when a workflow completes
 * This is called at the end of each workflow (success or failure)
 *
 * @param input - Activity recording details
 * @returns The created activity ID
 */
export async function recordDashboardActivity(
  input: RecordDashboardActivityInput
): Promise<RecordDashboardActivityResult> {
  const activity = await db.dashboardActivity.create({
    data: {
      type: input.type,
      status: input.status,
      title: input.title,
      summary: input.summary,
      itemCount: input.itemCount,
      contentType: input.contentType,
      contentId: input.contentId,
      contentIds: input.contentIds ?? [],
      sourceJobId: input.sourceJobId,
      sourceJobType: input.sourceJobType,
      triggeredBy: input.triggeredBy,
      startedAt: input.startedAt,
      errorMessage: input.errorMessage,
    },
  });

  return { activityId: activity.id };
}

// ============================================
// Activity: getRecentActivities
// ============================================

export interface GetRecentActivitiesInput {
  limit?: number;
  types?: DashboardActivityType[];
}

/**
 * Get recent dashboard activities
 * Used by scheduled jobs or workflows that need activity data
 *
 * @param input - Query parameters
 * @returns List of recent activities
 */
export async function getRecentActivitiesForWorkflow(input: GetRecentActivitiesInput = {}) {
  const { limit = 10, types } = input;

  const activities = await db.dashboardActivity.findMany({
    take: limit,
    orderBy: { completedAt: 'desc' },
    where: types?.length ? { type: { in: types } } : undefined,
    select: {
      id: true,
      type: true,
      status: true,
      title: true,
      summary: true,
      itemCount: true,
      contentType: true,
      contentId: true,
      completedAt: true,
    },
  });

  return activities;
}
