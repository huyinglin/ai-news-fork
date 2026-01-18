/**
 * Database Activities for Temporal Workers
 * T055: getDailySubscriptions
 * T056: getWeeklySubscriptions
 * T057: saveRepositoryUpdate
 * T058: updateSubscriptionStatus
 * T068: saveReport
 * T080-T081: Report cleanup activities
 */

import { db } from '~/server/db';
import { SubscriptionStatus, UpdateCycle } from '../../../../generated/prisma';
import type { FetchResult } from './github';

export interface SubscriptionInfo {
  id: string;
  userId: string;
  repoOwner: string;
  repoName: string;
  repoUrl: string;
  userEmail: string | null;
  notifyPref: 'SITE_ONLY' | 'EMAIL_ONLY' | 'BOTH' | 'NONE';
  lastFetchedAt: string | null;
}

/**
 * T055: Get all active daily subscriptions
 */
export async function getDailySubscriptions(): Promise<SubscriptionInfo[]> {
  const subscriptions = await db.subscription.findMany({
    where: {
      updateCycle: UpdateCycle.DAILY,
      status: SubscriptionStatus.ACTIVE,
    },
    include: {
      user: {
        select: {
          email: true,
          notifyPref: true,
        },
      },
    },
  });

  return subscriptions.map((sub) => ({
    id: sub.id,
    userId: sub.userId,
    repoOwner: sub.repoOwner,
    repoName: sub.repoName,
    repoUrl: sub.repoUrl,
    userEmail: sub.user.email,
    notifyPref: sub.user.notifyPref,
    lastFetchedAt: sub.lastFetchedAt?.toISOString() ?? null,
  }));
}

/**
 * T056: Get all active weekly subscriptions
 */
export async function getWeeklySubscriptions(): Promise<SubscriptionInfo[]> {
  const subscriptions = await db.subscription.findMany({
    where: {
      updateCycle: UpdateCycle.WEEKLY,
      status: SubscriptionStatus.ACTIVE,
    },
    include: {
      user: {
        select: {
          email: true,
          notifyPref: true,
        },
      },
    },
  });

  return subscriptions.map((sub) => ({
    id: sub.id,
    userId: sub.userId,
    repoOwner: sub.repoOwner,
    repoName: sub.repoName,
    repoUrl: sub.repoUrl,
    userEmail: sub.user.email,
    notifyPref: sub.user.notifyPref,
    lastFetchedAt: sub.lastFetchedAt?.toISOString() ?? null,
  }));
}

/**
 * T057: Save repository update data
 * Uses transaction to ensure atomicity
 */
export async function saveRepositoryUpdate(data: FetchResult): Promise<string> {
  const now = new Date();
  const periodStart = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000); // 7 days ago

  const hasChanges =
    data.commits.length > 0 || data.issues.length > 0 || data.pullRequests.length > 0;

  // Use transaction to ensure both operations succeed or fail together
  return await db.$transaction(async (tx) => {
    const update = await tx.repositoryUpdate.create({
      data: {
        subscriptionId: data.subscriptionId,
        periodStart,
        periodEnd: now,
        commitsJson: data.commits as unknown as object,
        issuesJson: data.issues as unknown as object,
        pullRequestsJson: data.pullRequests as unknown as object,
        hasChanges,
      },
    });

    // Update lastFetchedAt on subscription
    await tx.subscription.update({
      where: { id: data.subscriptionId },
      data: { lastFetchedAt: now },
    });

    return update.id;
  });
}

/**
 * T058: Update subscription status
 */
export async function updateSubscriptionStatus(id: string, status: string): Promise<void> {
  const statusEnum = status as SubscriptionStatus;

  await db.subscription.update({
    where: { id },
    data: { status: statusEnum },
  });
}

/**
 * T068: Save generated report
 */
export async function saveReport(input: {
  userId: string;
  repositoryUpdateId: string;
  title: string;
  content: string;
  summary: string;
}): Promise<{ reportId: string }> {
  const report = await db.report.create({
    data: {
      userId: input.userId,
      repositoryUpdateId: input.repositoryUpdateId,
      title: input.title,
      content: input.content,
      summary: input.summary,
    },
  });

  return { reportId: report.id };
}

/**
 * Get subscription by ID with user info
 */
export async function getSubscriptionById(id: string): Promise<SubscriptionInfo | null> {
  const subscription = await db.subscription.findUnique({
    where: { id },
    include: {
      user: {
        select: {
          email: true,
          notifyPref: true,
        },
      },
    },
  });

  if (!subscription) {
    return null;
  }

  return {
    id: subscription.id,
    userId: subscription.userId,
    repoOwner: subscription.repoOwner,
    repoName: subscription.repoName,
    repoUrl: subscription.repoUrl,
    userEmail: subscription.user.email,
    notifyPref: subscription.user.notifyPref,
    lastFetchedAt: subscription.lastFetchedAt?.toISOString() ?? null,
  };
}

/**
 * T080: Soft delete expired reports (older than 30 days)
 */
export async function softDeleteExpiredReports(): Promise<number> {
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  const result = await db.report.updateMany({
    where: {
      createdAt: { lt: thirtyDaysAgo },
      deletedAt: null,
    },
    data: {
      deletedAt: new Date(),
    },
  });

  return result.count;
}

/**
 * T081: Hard delete old reports (soft deleted more than 7 days ago)
 */
export async function hardDeleteOldReports(): Promise<number> {
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const result = await db.report.deleteMany({
    where: {
      deletedAt: { lt: sevenDaysAgo },
    },
  });

  return result.count;
}
