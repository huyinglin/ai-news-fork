-- Hacker News Feature Rollback Script
-- Feature: 005-hackernews-aggregator
-- Purpose: Complete removal of HN aggregator feature tables and types
-- WARNING: This will DELETE ALL data. Use with extreme caution.

-- Safety: Always backup before running
-- Usage: psql -d your_database -f hn-rollback.sql

-- Confirm before execution
DO $$
BEGIN
  RAISE NOTICE '===========================================';
  RAISE NOTICE 'WARNING: This script will DROP all HN tables';
  RAISE NOTICE 'All Hacker News data will be PERMANENTLY DELETED';
  RAISE NOTICE '===========================================';
  RAISE NOTICE 'Tables to be dropped:';
  RAISE NOTICE '  - hacker_news_items';
  RAISE NOTICE '  - hn_fetch_jobs';
  RAISE NOTICE '  - hn_global_settings';
  RAISE NOTICE 'Types to be dropped:';
  RAISE NOTICE '  - "HNFetchFrequency"';
  RAISE NOTICE '  - "HNJobStatus"';
  RAISE NOTICE '===========================================';
END $$;

BEGIN;

-- Drop tables in correct order (respecting foreign key constraints)
-- hacker_news_items depends on hn_fetch_jobs

DROP TABLE IF EXISTS hacker_news_items CASCADE;
DROP TABLE IF EXISTS hn_fetch_jobs CASCADE;
DROP TABLE IF EXISTS hn_global_settings CASCADE;

-- Drop enum types
-- Prisma uses quoted enum names
DROP TYPE IF EXISTS "HNFetchFrequency" CASCADE;
DROP TYPE IF EXISTS "HNJobStatus" CASCADE;

-- Remove from Prisma migrations table if needed
-- This allows re-applying the migration if needed
-- DELETE FROM "_prisma_migrations" WHERE "migration_name" LIKE '%hacker_news%';

COMMIT;

-- Verify cleanup
DO $$
BEGIN
  RAISE NOTICE 'Rollback completed successfully.';
  RAISE NOTICE 'Verify with: \dt *hn* and \dT *HN*';
END $$;
