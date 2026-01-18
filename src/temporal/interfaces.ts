/**
 * Temporal Workflow Type Definitions
 * T014: Shared type definitions for Temporal workflows and activities
 */

// ============================================
// GitHub Data Types
// ============================================

export interface CommitData {
  sha: string;
  message: string;
  author: string;
  date: string;
  url: string;
  additions: number;
  deletions: number;
  files: string[];
}

export interface IssueData {
  number: number;
  title: string;
  state: 'open' | 'closed';
  author: string;
  url: string;
  createdAt: string;
  updatedAt: string;
  labels: string[];
  action: 'created' | 'updated' | 'closed' | 'reopened';
}

export interface PullRequestData {
  number: number;
  title: string;
  state: 'open' | 'closed' | 'merged';
  author: string;
  url: string;
  createdAt: string;
  mergedAt?: string;
  additions: number;
  deletions: number;
  changedFiles: number;
  labels: string[];
  action: 'created' | 'updated' | 'merged' | 'closed';
}

// ============================================
// Workflow Input/Output Types
// ============================================

export interface FetchInput {
  subscriptionId: string;
  owner: string;
  repo: string;
  since?: string; // ISO date string
  // Legacy field names for backwards compatibility
  repoOwner?: string;
  repoName?: string;
  periodStart?: string;
  periodEnd?: string;
}

export interface FetchOutput {
  subscriptionId: string;
  owner: string;
  repo: string;
  commits: CommitData[];
  issues: IssueData[];
  pullRequests: PullRequestData[];
  fetchedAt: string;
  hasChanges?: boolean;
  // Legacy field names for backwards compatibility
  repoOwner?: string;
  repoName?: string;
  periodStart?: string;
  periodEnd?: string;
}

export interface AnalyzeInput {
  repositoryUpdateId: string;
  repoOwner: string;
  repoName: string;
  periodStart: string;
  periodEnd: string;
  commits: CommitData[];
  issues: IssueData[];
  pullRequests: PullRequestData[];
}

export interface AnalyzeOutput {
  title: string;
  content: string; // Markdown content
  summary: string;
}

export interface NotifyInput {
  userId: string;
  reportId: string;
  repoName: string;
  notifyPref: 'SITE_ONLY' | 'EMAIL_ONLY' | 'BOTH' | 'NONE';
  email: string;
}

// ============================================
// Workflow Types
// ============================================

export interface GitHubSentinelWorkflowInput {
  subscriptionId: string;
  userId: string;
  repoOwner: string;
  repoName: string;
  repoUrl: string;
  userEmail: string | null;
  notifyPref: 'SITE_ONLY' | 'EMAIL_ONLY' | 'BOTH' | 'NONE';
}

export interface GitHubSentinelWorkflowOutput {
  success: boolean;
  repositoryUpdateId?: string;
  reportId?: string;
  hasChanges: boolean;
  error?: string;
}

export interface BatchUpdateInput {
  updateCycle: 'DAILY' | 'WEEKLY';
  triggerTime: string; // ISO date string
}

export interface BatchUpdateOutput {
  processedCount: number;
  successCount: number;
  failedCount: number;
  errors: Array<{
    subscriptionId: string;
    error: string;
  }>;
}

// ============================================
// Activity Types
// ============================================

export interface SubscriptionInfo {
  id: string;
  userId: string;
  repoOwner: string;
  repoName: string;
  repoUrl: string;
  userEmail: string | null;
  notifyPref: 'SITE_ONLY' | 'EMAIL_ONLY' | 'BOTH' | 'NONE';
  lastFetchedAt: string | null;
}

export interface SaveReportInput {
  userId: string;
  repositoryUpdateId: string;
  title: string;
  content: string;
  summary: string;
}

export interface SaveReportOutput {
  reportId: string;
}

// ============================================
// Activity Tracking Types (Activity Tracking Feature)
// ============================================

/**
 * Input for fetching activity by a specific date
 */
export interface FetchActivityByDateInput {
  subscriptionId: string;
  repoOwner: string;
  repoName: string;
  date: string; // YYYY-MM-DD format
}

/**
 * Output from fetching activity by date
 */
export interface FetchActivityByDateOutput {
  success: boolean;
  itemsCount: number;
  error?: string;
}

/**
 * Input for generating an activity report
 */
export interface GenerateActivityReportInput {
  subscriptionId: string;
  userId: string;
  repoOwner: string;
  repoName: string;
  startDate: string; // YYYY-MM-DD format
  endDate: string; // YYYY-MM-DD format
}

/**
 * Output from generating an activity report
 */
export interface GenerateActivityReportOutput {
  success: boolean;
  reportId?: string;
  error?: string;
}

/**
 * Unified activity item data structure
 * Used for commits, issues, and pull requests
 */
export interface ActivityItemData {
  type: 'COMMIT' | 'ISSUE' | 'PULL_REQUEST';
  externalId: string; // Format: "{type}:{github_id}"
  title: string;
  url: string;
  author: string;
  authorAvatar?: string;
  state?: string; // open, closed, merged, etc.
  commentCount: number;
  occurredAt?: string; // ISO date string
  createdAt?: Date;
  updatedAt?: Date;
  labels?: string[];
  metadata?: Record<string, unknown>;
}

/**
 * Coverage check result for a specific date
 */
export interface CoverageCheckResult {
  isCovered: boolean;
  itemCount: number;
}

/**
 * Rate limit error type for GitHub API
 */
export interface RateLimitedError {
  type: 'RATE_LIMITED';
  retryAfter: number; // seconds
}

/**
 * Input for AI report generation workflow
 */
export interface GenerateReportWorkflowInput {
  subscriptionId: string;
  userId: string;
  repoOwner: string;
  repoName: string;
  startDate: string; // YYYY-MM-DD format
  endDate: string; // YYYY-MM-DD format
}

/**
 * Output from AI report generation workflow
 */
export interface GenerateReportWorkflowOutput {
  success: boolean;
  reportId?: string;
  title?: string;
  error?: string;
}

/**
 * AI Report generation result
 */
export interface AIReportResult {
  title: string;
  content: string;
  summary: string;
}
