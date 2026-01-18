/**
 * Trigger YouTube Daily Sync Schedule
 * Run: npx tsx scripts/trigger-youtube-sync.ts
 */

import { Client, Connection } from '@temporalio/client';

async function main() {
  console.log('Connecting to Temporal...');
  const connection = await Connection.connect({ address: 'localhost:7233' });
  const client = new Client({ connection });

  try {
    console.log('Triggering youtube-daily-sync schedule...');
    const handle = client.schedule.getHandle('youtube-daily-sync');
    await handle.trigger();
    console.log('✅ Schedule triggered successfully!');
    console.log('Check worker logs for workflow execution.');
  } catch (err) {
    console.error('❌ Error:', err);
  } finally {
    await connection.close();
  }
}

main();
