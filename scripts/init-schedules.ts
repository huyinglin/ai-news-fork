/**
 * Initialize Temporal Schedules
 * Run: npx tsx scripts/init-schedules.ts
 */

import 'dotenv/config';
import { initializeSchedules } from '../src/temporal/schedules';

async function main() {
  console.log('Initializing Temporal schedules...');
  try {
    await initializeSchedules();
    console.log('Done!');
    process.exit(0);
  } catch (error) {
    console.error('Failed to initialize schedules:', error);
    process.exit(1);
  }
}

main();
