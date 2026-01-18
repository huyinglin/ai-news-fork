/**
 * Node.js Temporal Worker
 * T016: Setup Node.js Worker entry point
 */

// Load environment variables first
import 'dotenv/config';

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NativeConnection, Worker } from '@temporalio/worker';
import * as activities from './activities';

// Get the workflows path for ESM compatibility
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const workflowsPath = path.resolve(__dirname, '../../temporal/workflows.ts');

async function run() {
  const connection = await NativeConnection.connect({
    address: process.env.TEMPORAL_ADDRESS || 'localhost:7233',
  });

  const worker = await Worker.create({
    connection,
    namespace: 'default',
    taskQueue: 'node-queue',
    workflowsPath,
    activities,
  });

  console.log('Node.js Worker started, listening on task queue: node-queue');

  await worker.run();
}

run().catch((err) => {
  console.error('Worker failed to start:', err);
  process.exit(1);
});
