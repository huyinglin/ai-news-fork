import { db } from '~/server/db';

async function main() {
  // Find jobs that are still IN_PROGRESS
  const runningJobs = await db.twitterFetchJob.findMany({
    where: { status: 'IN_PROGRESS' }
  });

  console.log('Running jobs:', runningJobs.length);

  // Update them to FAILED (cancelled)
  for (const job of runningJobs) {
    await db.twitterFetchJob.update({
      where: { id: job.id },
      data: {
        status: 'FAILED',
        errorMessage: 'Workflow cancelled by user',
        completedAt: new Date()
      }
    });
    console.log('Updated job:', job.id);
  }
}

main().catch(console.error).finally(() => db.$disconnect());
