/**
 * Seed script for E2E test user
 * Creates the test user required for E2E tests
 *
 * Run with: npx tsx prisma/seed-test-user.ts
 */

import { PrismaClient } from '../generated/prisma';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const TEST_USER = {
  email: 'test@example.com',
  password: 'TestPassword123!',
  name: 'Test User',
};

async function main() {
  console.log('Seeding test user...');

  // Hash password
  const hashedPassword = await bcrypt.hash(TEST_USER.password, 12);

  // Upsert test user
  const user = await prisma.user.upsert({
    where: { email: TEST_USER.email },
    update: {
      password: hashedPassword,
      name: TEST_USER.name,
    },
    create: {
      email: TEST_USER.email,
      password: hashedPassword,
      name: TEST_USER.name,
    },
  });

  console.log(`Test user created/updated: ${user.email} (ID: ${user.id})`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
