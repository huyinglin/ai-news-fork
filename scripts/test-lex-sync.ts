import { Connection, Client } from '@temporalio/client';

async function main() {
  const connection = await Connection.connect({ address: 'localhost:7233' });
  const client = new Client({ connection });

  // Start a simple workflow to test the activity
  const handle = await client.workflow.start('youtubeDailySyncWorkflow', {
    taskQueue: 'node-queue',
    workflowId: `test-lex-sync-${Date.now()}`,
    args: [{ triggeredBy: 'manual-test' }],
  });

  console.log('Started workflow:', handle.workflowId);
  const result = await handle.result();
  console.log('Workflow result:', JSON.stringify(result, null, 2));

  await connection.close();
}

main().catch(console.error);
