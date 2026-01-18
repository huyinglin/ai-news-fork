-- Hacker News Data Cleanup Script
-- Feature: 005-hackernews-aggregator
-- Purpose: Remove old data to manage database size
-- Run frequency: Monthly (recommended)

-- Safety: Always backup before running
-- Usage: psql -d your_database -f hn-cleanup-30days.sql

BEGIN;

-- Delete HN news items older than 30 days
-- This will also cascade to any related data
DELETE FROM hacker_news_items
WHERE "fetchedAt" < NOW() - INTERVAL '30 days';

-- Delete fetch job records older than 7 days
-- Keep recent jobs for debugging and monitoring
DELETE FROM hn_fetch_jobs
WHERE "startedAt" < NOW() - INTERVAL '7 days';

-- Log cleanup summary
DO $$
DECLARE
  deleted_items INTEGER;
  deleted_jobs INTEGER;
BEGIN
  GET DIAGNOSTICS deleted_items = ROW_COUNT;
  RAISE NOTICE 'Cleanup completed. Deleted % news items and % job records.',
    (SELECT COUNT(*) FROM hacker_news_items WHERE "fetchedAt" < NOW() - INTERVAL '30 days'),
    (SELECT COUNT(*) FROM hn_fetch_jobs WHERE "startedAt" < NOW() - INTERVAL '7 days');
END $$;

COMMIT;

-- Optional: Analyze tables after cleanup to update statistics
ANALYZE hacker_news_items;
ANALYZE hn_fetch_jobs;
