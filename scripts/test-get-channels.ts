/**
 * Test getActiveChannels to see what data is returned
 */
import 'dotenv/config';
import { PrismaClient } from '../generated/prisma';

const db = new PrismaClient();

async function main() {
  const channels = await db.youTubeChannel.findMany({
    where: { isActive: true },
    select: {
      id: true,
      channelId: true,
      channelName: true,
      channelUrl: true,
      lastSyncAt: true,
    },
  });

  console.log('Channels data:');
  for (const channel of channels) {
    console.log(`- ${channel.channelName}:`);
    console.log(`  lastSyncAt: ${channel.lastSyncAt}`);
    console.log(`  lastSyncAt type: ${typeof channel.lastSyncAt}`);
    console.log(`  lastSyncAt === null: ${channel.lastSyncAt === null}`);
    console.log(`  !lastSyncAt: ${!channel.lastSyncAt}`);
    console.log('');
  }

  await db.$disconnect();
}

main().catch(console.error);
