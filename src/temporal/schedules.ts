/**
 * Temporal Schedule Configuration
 * T038: Configure Temporal Schedules with jitter
 * T061: Daily schedule setup
 * T062: Weekly schedule setup
 * T082: Report cleanup schedule
 */

import { Client, Connection } from '@temporalio/client';
import { env } from '~/env';

// Schedule IDs
export const SCHEDULE_IDS = {
  DAILY_UPDATES: 'github-sentinel-daily-updates',
  WEEKLY_UPDATES: 'github-sentinel-weekly-updates',
  REPORT_CLEANUP: 'github-sentinel-report-cleanup',
  ACTIVITY_DATA_CLEANUP: 'cleanup-activity-data',
  // Hacker News schedules (005-hackernews-aggregator)
  HN_FETCH: 'hn-fetch-schedule',
  HN_CLEANUP_STALE_JOBS: 'hn-cleanup-stale-jobs',
  // YouTube daily sync schedule
  YOUTUBE_DAILY_SYNC: 'youtube-daily-sync',
  // RSS daily sync schedule
  RSS_DAILY_SYNC: 'rss-daily-sync',
  // Twitter daily sync schedule
  TWITTER_DAILY_SYNC: 'twitter-daily-sync',
} as const;

// Task queue for batch processing
export const BATCH_TASK_QUEUE = 'github-sentinel-batch';

// Task queue for node worker (HN workflows)
export const NODE_TASK_QUEUE = 'node-queue';

interface ScheduleConfig {
  id: string;
  workflowType: string;
  workflowArgs: unknown[];
  cronExpression: string;
  jitterSeconds: number;
  description: string;
  taskQueue?: string; // Optional, defaults to BATCH_TASK_QUEUE
}

/**
 * Schedule configurations for GitHub Sentinel
 */
export const scheduleConfigs: ScheduleConfig[] = [
  {
    id: SCHEDULE_IDS.DAILY_UPDATES,
    workflowType: 'processDailyUpdates',
    workflowArgs: [{ updateCycle: 'DAILY', triggerTime: '' }],
    // Run at 02:00 UTC daily
    cronExpression: '0 2 * * *',
    // Up to 1 hour jitter (3600 seconds)
    jitterSeconds: 3600,
    description: 'Process daily repository update subscriptions',
    taskQueue: NODE_TASK_QUEUE,
  },
  {
    id: SCHEDULE_IDS.WEEKLY_UPDATES,
    workflowType: 'processWeeklyUpdates',
    workflowArgs: [{ updateCycle: 'WEEKLY', triggerTime: '' }],
    // Run at 02:00 UTC on Mondays
    cronExpression: '0 2 * * 1',
    // Up to 1 hour jitter
    jitterSeconds: 3600,
    description: 'Process weekly repository update subscriptions',
    taskQueue: NODE_TASK_QUEUE,
  },
  {
    id: SCHEDULE_IDS.REPORT_CLEANUP,
    workflowType: 'cleanupReports',
    workflowArgs: [],
    // Run at 03:00 UTC daily
    cronExpression: '0 3 * * *',
    // 30 minutes jitter
    jitterSeconds: 1800,
    description: 'Cleanup expired and old reports',
    taskQueue: NODE_TASK_QUEUE,
  },
  {
    id: SCHEDULE_IDS.ACTIVITY_DATA_CLEANUP,
    workflowType: 'cleanupActivityDataWorkflow',
    workflowArgs: [
      {
        batchSize: 1000,
        activityRetentionDays: 90,
        coverageRetentionDays: 90,
        hardDeleteAfterDays: 180,
      },
    ],
    // Run at 04:00 UTC daily (避开 cleanupReports 的 03:00)
    cronExpression: '0 4 * * *',
    // 30 minutes jitter
    jitterSeconds: 1800,
    description: 'Cleanup old activity items and coverage records',
    taskQueue: NODE_TASK_QUEUE,
  },
  // Hacker News schedules (005-hackernews-aggregator)
  {
    id: SCHEDULE_IDS.HN_FETCH,
    workflowType: 'hnFetchWorkflow',
    workflowArgs: [{ triggeredBy: 'schedule' }],
    // Run at 02:00 UTC daily (与 DAILY_UPDATES 同时，但不同 taskQueue)
    cronExpression: '0 2 * * *',
    // 30 minutes jitter
    jitterSeconds: 1800,
    description: 'Fetch and process Hacker News top stories daily',
    taskQueue: NODE_TASK_QUEUE,
  },
  {
    id: SCHEDULE_IDS.HN_CLEANUP_STALE_JOBS,
    workflowType: 'cleanupStaleHNJobsWorkflow',
    workflowArgs: [],
    // Run every 5 minutes
    cronExpression: '*/5 * * * *',
    // 30 seconds jitter
    jitterSeconds: 30,
    description: 'Cleanup stale HN fetch jobs that have been running for over 15 minutes',
    taskQueue: NODE_TASK_QUEUE,
  },
  // YouTube daily sync schedule
  {
    id: SCHEDULE_IDS.YOUTUBE_DAILY_SYNC,
    workflowType: 'youtubeDailySyncWorkflow',
    workflowArgs: [{}],
    // Run at 20:00 UTC daily (04:00 Asia/Shanghai next day)
    cronExpression: '0 20 * * *',
    // 30 minutes jitter
    jitterSeconds: 1800,
    description: 'Sync YouTube videos from subscribed channels daily at 04:00 Asia/Shanghai',
    taskQueue: NODE_TASK_QUEUE,
  },
  // RSS daily sync schedule
  {
    id: SCHEDULE_IDS.RSS_DAILY_SYNC,
    workflowType: 'rssDailySyncWorkflow',
    workflowArgs: [{ triggeredBy: 'schedule' }],
    // Run at 21:00 UTC daily (05:00 Asia/Shanghai next day)
    cronExpression: '0 21 * * *',
    // 30 minutes jitter
    jitterSeconds: 1800,
    description: 'Sync all active RSS feeds daily at 05:00 Asia/Shanghai',
    taskQueue: NODE_TASK_QUEUE,
  },
  // Twitter daily sync schedule
  {
    id: SCHEDULE_IDS.TWITTER_DAILY_SYNC,
    workflowType: 'twitterDailySyncWorkflow',
    workflowArgs: [{ triggeredBy: 'schedule' }],
    // Run at 22:00 UTC daily (06:00 Asia/Shanghai next day)
    cronExpression: '0 22 * * *',
    // 30 minutes jitter
    jitterSeconds: 1800,
    description: 'Sync Twitter tweets from followings daily at 06:00 Asia/Shanghai',
    taskQueue: NODE_TASK_QUEUE,
  },
];

/**
 * Create or update a schedule
 */
export async function createSchedule(client: Client, config: ScheduleConfig): Promise<void> {
  const handle = client.schedule.getHandle(config.id);
  const taskQueue = config.taskQueue ?? BATCH_TASK_QUEUE;

  try {
    // Check if schedule exists
    await handle.describe();

    // Update existing schedule
    await handle.update((prev) => {
      return {
        ...prev,
        spec: {
          cronExpressions: [config.cronExpression],
          jitter: `${config.jitterSeconds}s`,
        },
        action: {
          type: 'startWorkflow',
          workflowType: config.workflowType,
          taskQueue,
          args: config.workflowArgs,
        },
      };
    });

    console.log(`Updated schedule: ${config.id}`);
  } catch {
    // Schedule doesn't exist, create it
    await client.schedule.create({
      scheduleId: config.id,
      spec: {
        cronExpressions: [config.cronExpression],
        jitter: `${config.jitterSeconds}s`,
      },
      action: {
        type: 'startWorkflow',
        workflowType: config.workflowType,
        taskQueue,
        args: config.workflowArgs,
      },
      policies: {
        overlap: 'SKIP', // Skip if previous run is still running
        catchupWindow: '1h', // Only catch up 1 hour of missed runs
      },
    });

    console.log(`Created schedule: ${config.id}`);
  }
}

/**
 * Delete a schedule
 */
export async function deleteSchedule(client: Client, scheduleId: string): Promise<void> {
  const handle = client.schedule.getHandle(scheduleId);
  try {
    await handle.delete();
    console.log(`Deleted schedule: ${scheduleId}`);
  } catch {
    console.log(`Schedule ${scheduleId} not found or already deleted`);
  }
}

/**
 * List all schedules
 */
export async function listSchedules(client: Client): Promise<string[]> {
  const schedules: string[] = [];
  for await (const schedule of client.schedule.list()) {
    schedules.push(schedule.scheduleId);
  }
  return schedules;
}

/**
 * Pause a schedule
 */
export async function pauseSchedule(client: Client, scheduleId: string): Promise<void> {
  const handle = client.schedule.getHandle(scheduleId);
  await handle.pause('Paused by admin');
  console.log(`Paused schedule: ${scheduleId}`);
}

/**
 * Unpause a schedule
 */
export async function unpauseSchedule(client: Client, scheduleId: string): Promise<void> {
  const handle = client.schedule.getHandle(scheduleId);
  await handle.unpause('Resumed by admin');
  console.log(`Resumed schedule: ${scheduleId}`);
}

/**
 * Trigger a schedule immediately
 */
export async function triggerSchedule(client: Client, scheduleId: string): Promise<void> {
  const handle = client.schedule.getHandle(scheduleId);
  await handle.trigger();
  console.log(`Triggered schedule: ${scheduleId}`);
}

/**
 * Initialize all schedules
 * Call this during application startup
 */
export async function initializeSchedules(): Promise<void> {
  const connection = await Connection.connect({
    address: env.TEMPORAL_ADDRESS,
  });

  const client = new Client({ connection });

  try {
    for (const config of scheduleConfigs) {
      await createSchedule(client, config);
    }
    console.log('All schedules initialized');
  } finally {
    await connection.close();
  }
}

/**
 * Cleanup all schedules
 * Call this for cleanup or testing
 */
export async function cleanupSchedules(): Promise<void> {
  const connection = await Connection.connect({
    address: env.TEMPORAL_ADDRESS,
  });

  const client = new Client({ connection });

  try {
    for (const config of scheduleConfigs) {
      await deleteSchedule(client, config.id);
    }
    console.log('All schedules cleaned up');
  } finally {
    await connection.close();
  }
}
