/**
 * Migration Script: Migrate Existing Data to Unified SubscriptionSource Model
 *
 * This script migrates data from:
 * - Subscription (GitHub repos) -> SubscriptionSource (type: GITHUB_REPO)
 * - YouTubeChannel -> SubscriptionSource (type: YOUTUBE_CHANNEL)
 * - HNGlobalSettings -> SubscriptionSource (type: HACKER_NEWS, singleton)
 * - ArxivGlobalSettings -> SubscriptionSource (type: ARXIV, singleton)
 *
 * Run with: npx tsx scripts/migrate-to-unified-sources.ts
 */

import { PrismaClient } from '../generated/prisma';

const prisma = new PrismaClient();

async function migrateGitHubSubscriptions() {
  console.log('\n📦 Migrating GitHub Subscriptions...');

  const subscriptions = await prisma.subscription.findMany({
    where: { status: 'ACTIVE' },
  });

  console.log(`  Found ${subscriptions.length} active GitHub subscriptions`);

  let created = 0;
  let skipped = 0;

  for (const sub of subscriptions) {
    // Check if already migrated
    const existing = await prisma.subscriptionSource.findFirst({
      where: {
        type: 'GITHUB_REPO',
        sourceUrl: sub.repoUrl,
      },
    });

    if (existing) {
      skipped++;
      continue;
    }

    // Map UpdateCycle to UnifiedSyncFrequency
    const syncFrequencyMap: Record<string, string> = {
      DAILY: 'DAILY',
      WEEKLY: 'WEEKLY',
      REALTIME: 'REALTIME',
    };

    await prisma.subscriptionSource.create({
      data: {
        type: 'GITHUB_REPO',
        status: 'ACTIVE',
        name: `${sub.repoOwner}/${sub.repoName}`,
        sourceUrl: sub.repoUrl,
        sourceId: `${sub.repoOwner}/${sub.repoName}`,
        syncFrequency: (syncFrequencyMap[sub.updateCycle] ?? 'DAILY') as 'DAILY' | 'WEEKLY' | 'REALTIME',
        lastSyncAt: sub.lastFetchedAt,
        config: {
          legacySubscriptionId: sub.id,
          originalUserId: sub.userId,
        },
      },
    });
    created++;
  }

  console.log(`  ✅ Created ${created} sources, skipped ${skipped} (already exist)`);
}

async function migrateYouTubeChannels() {
  console.log('\n📺 Migrating YouTube Channels...');

  const channels = await prisma.youTubeChannel.findMany({
    where: { isActive: true },
  });

  console.log(`  Found ${channels.length} active YouTube channels`);

  let created = 0;
  let skipped = 0;

  for (const channel of channels) {
    // Check if already migrated
    const existing = await prisma.subscriptionSource.findFirst({
      where: {
        type: 'YOUTUBE_CHANNEL',
        sourceId: channel.channelId,
      },
    });

    if (existing) {
      skipped++;
      continue;
    }

    await prisma.subscriptionSource.create({
      data: {
        type: 'YOUTUBE_CHANNEL',
        status: 'ACTIVE',
        name: channel.channelName,
        description: channel.description,
        iconUrl: channel.thumbnailUrl,
        sourceUrl: channel.channelUrl,
        sourceId: channel.channelId,
        syncFrequency: 'DAILY',
        lastSyncAt: channel.lastSyncAt,
        config: {
          legacyChannelId: channel.id,
          subscriberCount: channel.subscriberCount,
          videoCount: channel.videoCount,
        },
      },
    });
    created++;
  }

  console.log(`  ✅ Created ${created} sources, skipped ${skipped} (already exist)`);
}

async function migrateHackerNewsSettings() {
  console.log('\n📰 Migrating Hacker News Settings...');

  const hnSettings = await prisma.hNGlobalSettings.findFirst();

  if (!hnSettings) {
    console.log('  No HN settings found, creating default...');
  }

  // Check if already migrated
  const existing = await prisma.subscriptionSource.findFirst({
    where: { type: 'HACKER_NEWS' },
  });

  if (existing) {
    console.log('  ⏭️ HN source already exists, skipping');
    return;
  }

  // Map HNFetchFrequency to UnifiedSyncFrequency
  const syncFrequencyMap: Record<string, string> = {
    HOURLY: 'HOURLY',
    EVERY_4H: 'EVERY_4H',
    EVERY_8H: 'EVERY_8H',
    DAILY: 'DAILY',
    WEEKLY: 'WEEKLY',
  };

  await prisma.subscriptionSource.create({
    data: {
      type: 'HACKER_NEWS',
      status: 'ACTIVE',
      name: 'Hacker News',
      description: 'Hacker News 热门内容',
      sourceUrl: 'https://news.ycombinator.com',
      sourceId: 'hacker-news-singleton',
      syncFrequency: hnSettings
        ? ((syncFrequencyMap[hnSettings.fetchFrequency] ?? 'DAILY') as 'DAILY' | 'HOURLY' | 'EVERY_4H' | 'EVERY_8H' | 'WEEKLY')
        : 'DAILY',
      lastSyncAt: hnSettings?.lastFetchedAt,
      nextScheduledAt: hnSettings?.nextScheduledAt,
      config: {
        legacySettingsId: hnSettings?.id,
        singleton: true,
      },
    },
  });

  console.log('  ✅ Created HN source');
}

async function migrateArxivSettings() {
  console.log('\n📄 Migrating arXiv Settings...');

  const arxivSettings = await prisma.arxivGlobalSettings.findFirst();

  if (!arxivSettings) {
    console.log('  No arXiv settings found, creating default...');
  }

  // Check if already migrated
  const existing = await prisma.subscriptionSource.findFirst({
    where: { type: 'ARXIV' },
  });

  if (existing) {
    console.log('  ⏭️ arXiv source already exists, skipping');
    return;
  }

  // Map ArxivFetchFrequency to UnifiedSyncFrequency
  const syncFrequencyMap: Record<string, string> = {
    DAILY: 'DAILY',
    WEEKLY: 'WEEKLY',
    BIWEEKLY: 'WEEKLY', // Map to weekly as closest match
    MONTHLY: 'WEEKLY', // Map to weekly as closest match
  };

  await prisma.subscriptionSource.create({
    data: {
      type: 'ARXIV',
      status: 'ACTIVE',
      name: 'arXiv 论文',
      description: 'arXiv 最新论文',
      sourceUrl: 'https://arxiv.org',
      sourceId: 'arxiv-singleton',
      syncFrequency: arxivSettings
        ? ((syncFrequencyMap[arxivSettings.fetchFrequency] ?? 'WEEKLY') as 'DAILY' | 'WEEKLY')
        : 'WEEKLY',
      lastSyncAt: arxivSettings?.lastFetchedAt,
      nextScheduledAt: arxivSettings?.nextScheduledAt,
      config: {
        legacySettingsId: arxivSettings?.id,
        categories: arxivSettings?.categories ?? ['cs.AI', 'cs.LG', 'cs.CL', 'cs.CV'],
        singleton: true,
      },
    },
  });

  console.log('  ✅ Created arXiv source');
}

async function printSummary() {
  console.log('\n📊 Migration Summary:');

  const counts = await prisma.subscriptionSource.groupBy({
    by: ['type'],
    _count: true,
  });

  for (const item of counts) {
    console.log(`  ${item.type}: ${item._count}`);
  }

  const total = await prisma.subscriptionSource.count();
  console.log(`\n  Total: ${total} subscription sources`);
}

async function main() {
  console.log('🚀 Starting migration to unified subscription sources...\n');
  console.log('=' .repeat(50));

  try {
    await migrateGitHubSubscriptions();
    await migrateYouTubeChannels();
    await migrateHackerNewsSettings();
    await migrateArxivSettings();

    console.log('\n' + '='.repeat(50));
    await printSummary();

    console.log('\n✨ Migration completed successfully!');
  } catch (error) {
    console.error('\n❌ Migration failed:', error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

main();
