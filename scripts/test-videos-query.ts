/**
 * Test videos query to debug why only TED videos show
 */
import 'dotenv/config';
import { PrismaClient } from '../generated/prisma';

const db = new PrismaClient();

async function main() {
  const items = await db.youTubeVideo.findMany({
    take: 21,
    orderBy: { publishedAt: 'desc' },
    include: {
      channel: { select: { channelName: true } },
    },
  });

  console.log('Total videos returned:', items.length);
  console.log('\nFirst 20 videos by channel:');
  const channelCounts: Record<string, number> = {};
  for (const item of items.slice(0, 20)) {
    const channelName = item.channel?.channelName ?? 'Unknown';
    channelCounts[channelName] = (channelCounts[channelName] ?? 0) + 1;
  }
  console.log(channelCounts);

  console.log('\nFirst 5 videos:');
  for (const item of items.slice(0, 5)) {
    const title = item.title.length > 50 ? item.title.substring(0, 50) + '...' : item.title;
    console.log(`- ${title} (${item.channel?.channelName}, ${item.publishedAt?.toISOString()})`);
  }

  await db.$disconnect();
}

main().catch(console.error);
