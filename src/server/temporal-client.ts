/**
 * Temporal Client Singleton
 * T015: Create Temporal Client singleton for starting workflows
 */

import { Client, Connection } from '@temporalio/client';
import { env } from '~/env';

let client: Client | null = null;
let connection: Connection | null = null;

/**
 * Get or create the Temporal client singleton
 */
export async function getTemporalClient(): Promise<Client> {
  if (client) {
    return client;
  }

  const address = env.TEMPORAL_ADDRESS || 'localhost:7233';

  connection = await Connection.connect({
    address,
  });

  client = new Client({
    connection,
    namespace: 'default',
  });

  return client;
}

/**
 * Close the Temporal client connection
 */
export async function closeTemporalClient(): Promise<void> {
  if (connection) {
    await connection.close();
    connection = null;
    client = null;
  }
}

/**
 * Task queue names for different workers
 */
export const TASK_QUEUES = {
  NODE: 'node-queue',
  PYTHON: 'python-queue',
} as const;

/**
 * Workflow IDs patterns
 */
export function getWorkflowId(type: string, id: string): string {
  return `${type}-${id}-${Date.now()}`;
}
