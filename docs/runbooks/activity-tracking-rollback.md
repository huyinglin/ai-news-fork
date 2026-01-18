# Activity Tracking Rollback Runbook

This runbook provides step-by-step instructions for rolling back the Activity Tracking feature in case of critical issues.

## Table of Contents

1. [Quick Reference](#quick-reference)
2. [Rollback Scenarios](#rollback-scenarios)
3. [Database Schema Rollback](#database-schema-rollback)
4. [Temporal Schedule Management](#temporal-schedule-management)
5. [Data Recovery](#data-recovery)
6. [Emergency Contacts](#emergency-contacts)

---

## Quick Reference

### Critical Commands

```bash
# Pause all activity tracking schedules
temporal schedule pause --schedule-id cleanup-activity-data --reason "Emergency rollback"

# Check schedule status
temporal schedule list

# Verify database connection
npx prisma db pull

# Run migration rollback
npx prisma migrate resolve --rolled-back <migration-name>
```

### Key Files

| File | Purpose |
|------|---------|
| `prisma/schema.prisma` | Database schema definitions |
| `src/temporal/schedules.ts` | Schedule configurations |
| `src/temporal/workflows.ts` | Workflow definitions |
| `src/workers/node/activities/cleanup.ts` | Cleanup activity logic |

---

## Rollback Scenarios

### Scenario 1: Schema Migration Failure

**Symptoms:**
- `prisma migrate deploy` fails
- Application cannot connect to database
- Foreign key constraint errors

**Resolution:**
1. Identify the failed migration
2. Apply the rollback steps in [Database Schema Rollback](#database-schema-rollback)

### Scenario 2: Cleanup Workflow Issues

**Symptoms:**
- Unexpected data deletion
- Workflow stuck in running state
- High database load during cleanup

**Resolution:**
1. Pause the cleanup schedule immediately
2. Investigate workflow execution in Temporal UI
3. Apply fixes and resume

### Scenario 3: Performance Degradation

**Symptoms:**
- Slow queries on activity_items table
- High CPU/memory usage
- Request timeouts

**Resolution:**
1. Verify indexes are present
2. Check for missing query optimizations
3. Consider adding additional indexes

---

## Database Schema Rollback

### Step 1: Identify Current Migration State

```bash
npx prisma migrate status
```

### Step 2: Mark Migration as Rolled Back

```bash
# Replace <migration-name> with the actual migration name
npx prisma migrate resolve --rolled-back <migration-name>
```

### Step 3: Manual Schema Rollback (if needed)

If automatic rollback fails, execute manual SQL:

```sql
-- Drop ActivityCoverage table
DROP TABLE IF EXISTS "activity_coverage";

-- Drop ActivityItem table
DROP TABLE IF EXISTS "activity_items";

-- Drop enums
DROP TYPE IF EXISTS "ActivityState";
DROP TYPE IF EXISTS "ActivityType";

-- Remove any added indexes
-- (check _prisma_migrations table for applied changes)
```

### Step 4: Verify Rollback

```bash
npx prisma db pull
npx prisma validate
```

---

## Temporal Schedule Management

### Pause All Activity Schedules

```bash
# Pause cleanup schedule
temporal schedule pause \
  --schedule-id cleanup-activity-data \
  --reason "Rollback in progress"

# Verify pause
temporal schedule describe --schedule-id cleanup-activity-data
```

### Resume Schedules After Fix

```bash
temporal schedule unpause \
  --schedule-id cleanup-activity-data \
  --reason "Issue resolved"
```

### Delete Schedule (if removing feature)

```bash
temporal schedule delete --schedule-id cleanup-activity-data
```

### Cancel Running Workflows

```bash
# List running cleanup workflows
temporal workflow list --query "WorkflowType='cleanupActivityDataWorkflow' AND ExecutionStatus='Running'"

# Terminate specific workflow
temporal workflow terminate \
  --workflow-id <workflow-id> \
  --reason "Rollback required"
```

---

## Data Recovery

### From Database Backup

1. **Identify backup point:**
   ```bash
   # List available backups (PostgreSQL example)
   pg_restore --list /path/to/backup.dump
   ```

2. **Restore specific tables:**
   ```bash
   pg_restore \
     --data-only \
     --table=activity_items \
     --table=activity_coverage \
     -d github_sentinel \
     /path/to/backup.dump
   ```

3. **Verify data integrity:**
   ```sql
   SELECT COUNT(*) FROM activity_items;
   SELECT COUNT(*) FROM activity_coverage;
   ```

### Recover Soft-Deleted Items

If items were incorrectly soft-deleted:

```sql
-- Recover all recently soft-deleted items
UPDATE activity_items
SET deleted_at = NULL
WHERE deleted_at > NOW() - INTERVAL '24 hours';

-- Verify recovery
SELECT COUNT(*) FROM activity_items WHERE deleted_at IS NULL;
```

---

## Emergency Contacts

| Role | Name | Contact |
|------|------|---------|
| **On-Call Engineer** | TBD | TBD |
| **Database Admin** | TBD | TBD |
| **Tech Lead** | TBD | TBD |

### Escalation Path

1. **Level 1 (0-15 min):** On-Call Engineer
2. **Level 2 (15-30 min):** Tech Lead
3. **Level 3 (30+ min):** Database Admin + Management

---

## Post-Incident Checklist

- [ ] Root cause identified
- [ ] Fix implemented and tested
- [ ] Schedules resumed (if paused)
- [ ] Data integrity verified
- [ ] Incident report drafted
- [ ] Team notified of resolution
- [ ] Monitoring alerts reviewed
