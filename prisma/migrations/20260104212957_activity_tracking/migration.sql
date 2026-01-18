-- CreateEnum
CREATE TYPE "ActivityType" AS ENUM ('COMMIT', 'ISSUE', 'PULL_REQUEST');

-- CreateEnum
CREATE TYPE "ActivityState" AS ENUM ('OPEN', 'CLOSED', 'MERGED');

-- CreateTable
CREATE TABLE "activity_items" (
    "id" TEXT NOT NULL,
    "subscriptionId" TEXT NOT NULL,
    "type" "ActivityType" NOT NULL,
    "externalId" TEXT NOT NULL,
    "title" VARCHAR(500) NOT NULL,
    "url" VARCHAR(2048) NOT NULL,
    "author" VARCHAR(100) NOT NULL,
    "authorAvatar" VARCHAR(2048),
    "state" "ActivityState",
    "commentCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ NOT NULL,
    "updatedAt" TIMESTAMPTZ NOT NULL,
    "fetchedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deletedAt" TIMESTAMPTZ,
    "metadata" JSONB,

    CONSTRAINT "activity_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "activity_coverage" (
    "id" TEXT NOT NULL,
    "subscriptionId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "itemCount" INTEGER NOT NULL DEFAULT 0,
    "checkedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "activity_coverage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "activity_items_subscriptionId_type_state_createdAt_idx" ON "activity_items"("subscriptionId", "type", "state", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "activity_items_subscriptionId_createdAt_idx" ON "activity_items"("subscriptionId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "activity_items_author_createdAt_idx" ON "activity_items"("author", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "activity_items_fetchedAt_idx" ON "activity_items"("fetchedAt");

-- CreateIndex
CREATE INDEX "activity_items_deletedAt_fetchedAt_idx" ON "activity_items"("deletedAt", "fetchedAt");

-- CreateIndex
CREATE UNIQUE INDEX "activity_items_subscriptionId_type_externalId_key" ON "activity_items"("subscriptionId", "type", "externalId");

-- CreateIndex
CREATE INDEX "activity_coverage_subscriptionId_date_idx" ON "activity_coverage"("subscriptionId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "activity_coverage_subscriptionId_date_key" ON "activity_coverage"("subscriptionId", "date");

-- AddForeignKey
ALTER TABLE "activity_items" ADD CONSTRAINT "activity_items_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "subscriptions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activity_coverage" ADD CONSTRAINT "activity_coverage_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "subscriptions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
