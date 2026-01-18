/**
 * GitHub API Activities
 * T027: Octokit client with Token Pool integration
 * T044: Octokit client with retry/throttling
 * T045: validateRepository activity
 */

import { Octokit } from '@octokit/rest';
import type { ActivityItemData, RateLimitedError } from '~/temporal/interfaces';
import { CACHE_TTL, getGitHubCache } from './github-cache';
import { getTokenPool } from './github-token-pool';

// Simple data types for GitHub API responses
export interface SimpleCommitData {
  sha: string;
  message: string;
  author: string;
  date: string;
  url: string;
}

export interface SimpleIssueData {
  number: number;
  title: string;
  body: string;
  state: 'open' | 'closed';
  author: string;
  createdAt: string;
  updatedAt: string;
  url: string;
  labels: string[];
}

export interface SimplePullRequestData {
  number: number;
  title: string;
  body: string;
  state: 'open' | 'closed';
  merged: boolean;
  author: string;
  createdAt: string;
  updatedAt: string;
  mergedAt: string | null;
  url: string;
}

export interface FetchResult {
  subscriptionId: string;
  owner: string;
  repo: string;
  commits: SimpleCommitData[];
  issues: SimpleIssueData[];
  pullRequests: SimplePullRequestData[];
  fetchedAt: string;
}

/**
 * GitHub API client with token pool and caching
 */
export class GitHubClient {
  private currentOctokit: Octokit | null = null;
  private currentToken: string | null = null;
  private tokenPool = getTokenPool();
  private cache = getGitHubCache();

  /**
   * Initialize connections to Redis
   */
  async initialize(): Promise<void> {
    await this.tokenPool.connect();
    await this.cache.connect();
  }

  /**
   * Cleanup connections
   */
  async cleanup(): Promise<void> {
    await this.tokenPool.disconnect();
    await this.cache.disconnect();
  }

  /**
   * Get Octokit instance with current best token
   */
  private async getOctokit(): Promise<Octokit> {
    const token = await this.tokenPool.getToken();
    if (!token) {
      throw new Error('No GitHub token available');
    }

    // Reuse existing client if same token
    if (this.currentOctokit && this.currentToken === token) {
      return this.currentOctokit;
    }

    // Create new client
    this.currentOctokit = new Octokit({
      auth: token,
      request: {
        timeout: 30000,
      },
    });
    this.currentToken = token;
    return this.currentOctokit;
  }

  /**
   * Update token quota from response headers
   */
  private async updateQuotaFromHeaders(headers: Record<string, unknown>): Promise<void> {
    if (this.currentToken) {
      const remaining = headers['x-ratelimit-remaining'];
      const reset = headers['x-ratelimit-reset'];
      await this.tokenPool.updateFromHeaders(this.currentToken, {
        'x-ratelimit-remaining': remaining ? String(remaining) : undefined,
        'x-ratelimit-reset': reset ? String(reset) : undefined,
      });
    }
  }

  /**
   * Validate that a repository exists and is accessible
   */
  async validateRepository(owner: string, repo: string): Promise<boolean> {
    const cacheKey = `validate:${owner}:${repo}`;

    return this.cache.getOrFetch(
      cacheKey,
      async () => {
        try {
          const octokit = await this.getOctokit();
          const response = await octokit.repos.get({ owner, repo });
          await this.updateQuotaFromHeaders(response.headers as Record<string, unknown>);
          return true;
        } catch (error) {
          if (error instanceof Error && 'status' in error) {
            const status = (error as { status: number }).status;
            if (status === 404) {
              return false;
            }
          }
          throw error;
        }
      },
      { ttl: CACHE_TTL.REPO_INFO }
    );
  }

  /**
   * Fetch commits for a repository
   */
  async fetchCommits(owner: string, repo: string, since?: Date): Promise<SimpleCommitData[]> {
    const sinceStr =
      since?.toISOString() ?? new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const cacheKey = `commits:${owner}:${repo}:${sinceStr.slice(0, 10)}`;

    return this.cache.getOrFetch(
      cacheKey,
      async () => {
        const octokit = await this.getOctokit();
        const response = await octokit.repos.listCommits({
          owner,
          repo,
          since: sinceStr,
          per_page: 100,
        });
        await this.updateQuotaFromHeaders(response.headers as Record<string, unknown>);

        return response.data.map((commit) => ({
          sha: commit.sha,
          message: commit.commit.message,
          author: commit.commit.author?.name ?? 'Unknown',
          date: commit.commit.author?.date ?? new Date().toISOString(),
          url: commit.html_url,
        }));
      },
      { ttl: CACHE_TTL.COMMITS }
    );
  }

  /**
   * Fetch issues for a repository
   */
  async fetchIssues(owner: string, repo: string, since?: Date): Promise<SimpleIssueData[]> {
    const sinceStr =
      since?.toISOString() ?? new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const cacheKey = `issues:${owner}:${repo}:${sinceStr.slice(0, 10)}`;

    return this.cache.getOrFetch(
      cacheKey,
      async () => {
        const octokit = await this.getOctokit();
        const response = await octokit.issues.listForRepo({
          owner,
          repo,
          since: sinceStr,
          state: 'all',
          per_page: 100,
        });
        await this.updateQuotaFromHeaders(response.headers as Record<string, unknown>);

        // Filter out pull requests (GitHub API returns PRs as issues too)
        return response.data
          .filter((issue) => !issue.pull_request)
          .map((issue) => ({
            number: issue.number,
            title: issue.title,
            body: issue.body ?? '',
            state: issue.state as 'open' | 'closed',
            author: issue.user?.login ?? 'Unknown',
            createdAt: issue.created_at,
            updatedAt: issue.updated_at,
            url: issue.html_url,
            labels: issue.labels.map((l) => (typeof l === 'string' ? l : (l.name ?? ''))),
          }));
      },
      { ttl: CACHE_TTL.ISSUES }
    );
  }

  /**
   * Fetch pull requests for a repository
   */
  async fetchPullRequests(
    owner: string,
    repo: string,
    since?: Date
  ): Promise<SimplePullRequestData[]> {
    const sinceDate = since ?? new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const cacheKey = `prs:${owner}:${repo}:${sinceDate.toISOString().slice(0, 10)}`;

    return this.cache.getOrFetch(
      cacheKey,
      async () => {
        const octokit = await this.getOctokit();
        const response = await octokit.pulls.list({
          owner,
          repo,
          state: 'all',
          sort: 'updated',
          direction: 'desc',
          per_page: 100,
        });
        await this.updateQuotaFromHeaders(response.headers as Record<string, unknown>);

        // Filter by date
        return response.data
          .filter((pr) => new Date(pr.updated_at) >= sinceDate)
          .map((pr) => ({
            number: pr.number,
            title: pr.title,
            body: pr.body ?? '',
            state: pr.state as 'open' | 'closed',
            merged: pr.merged_at !== null,
            author: pr.user?.login ?? 'Unknown',
            createdAt: pr.created_at,
            updatedAt: pr.updated_at,
            mergedAt: pr.merged_at,
            url: pr.html_url,
          }));
      },
      { ttl: CACHE_TTL.PULL_REQUESTS }
    );
  }

  /**
   * Search repositories
   */
  async searchRepositories(
    query: string,
    limit = 10
  ): Promise<
    Array<{
      owner: string;
      name: string;
      fullName: string;
      description: string;
      stars: number;
      url: string;
    }>
  > {
    const cacheKey = `search:${query}:${limit}`;

    return this.cache.getOrFetch(
      cacheKey,
      async () => {
        const octokit = await this.getOctokit();
        const response = await octokit.search.repos({
          q: query,
          sort: 'stars',
          order: 'desc',
          per_page: limit,
        });
        await this.updateQuotaFromHeaders(response.headers as Record<string, unknown>);

        return response.data.items.map((repo) => ({
          owner: repo.owner?.login ?? 'unknown',
          name: repo.name,
          fullName: repo.full_name,
          description: repo.description ?? '',
          stars: repo.stargazers_count ?? 0,
          url: repo.html_url,
        }));
      },
      { ttl: CACHE_TTL.SEARCH }
    );
  }
}

// Singleton instance
let clientInstance: GitHubClient | null = null;

export function getGitHubClient(): GitHubClient {
  if (!clientInstance) {
    clientInstance = new GitHubClient();
  }
  return clientInstance;
}

// Activity implementations for Temporal

/**
 * Activity: Validate repository existence
 */
export async function validateRepository(owner: string, repo: string): Promise<boolean> {
  const client = getGitHubClient();
  await client.initialize();
  try {
    return await client.validateRepository(owner, repo);
  } finally {
    await client.cleanup();
  }
}

/**
 * Activity: Fetch GitHub updates
 */
export async function fetchGitHubUpdates(input: {
  subscriptionId: string;
  owner: string;
  repo: string;
  since?: string;
}): Promise<FetchResult> {
  const client = getGitHubClient();
  await client.initialize();
  try {
    const since = input.since ? new Date(input.since) : undefined;

    const [commits, issues, pullRequests] = await Promise.all([
      client.fetchCommits(input.owner, input.repo, since),
      client.fetchIssues(input.owner, input.repo, since),
      client.fetchPullRequests(input.owner, input.repo, since),
    ]);

    return {
      subscriptionId: input.subscriptionId,
      owner: input.owner,
      repo: input.repo,
      commits,
      issues,
      pullRequests,
      fetchedAt: new Date().toISOString(),
    };
  } finally {
    await client.cleanup();
  }
}

/**
 * Activity: Search repositories
 */
export async function searchRepositories(
  query: string,
  limit?: number
): Promise<
  Array<{
    owner: string;
    name: string;
    fullName: string;
    description: string;
    stars: number;
    url: string;
  }>
> {
  const client = getGitHubClient();
  await client.initialize();
  try {
    return await client.searchRepositories(query, limit);
  } finally {
    await client.cleanup();
  }
}

// ============================================
// Activity Tracking - Fetch by Date
// ============================================

/**
 * Parse date string to start and end of day in UTC
 */
function getDateRange(dateStr: string): { start: Date; end: Date } {
  const start = new Date(`${dateStr}T00:00:00.000Z`);
  const end = new Date(`${dateStr}T23:59:59.999Z`);
  return { start, end };
}

/**
 * Check if error is a rate limit error and extract retry-after time
 */
function isRateLimitError(error: unknown): RateLimitedError | null {
  if (error && typeof error === 'object' && 'status' in error) {
    const status = (error as { status: number }).status;
    if (status === 403 || status === 429) {
      // Try to get retry-after from headers
      const headers = (error as { headers?: Record<string, string> }).headers;
      const retryAfter = headers?.['retry-after'];
      const rateLimitReset = headers?.['x-ratelimit-reset'];

      let retrySeconds = 60; // Default 1 minute
      if (retryAfter) {
        retrySeconds = Number.parseInt(retryAfter, 10);
      } else if (rateLimitReset) {
        const resetTime = Number.parseInt(rateLimitReset, 10) * 1000;
        retrySeconds = Math.max(1, Math.ceil((resetTime - Date.now()) / 1000));
      }

      return { type: 'RATE_LIMITED', retryAfter: retrySeconds };
    }
  }
  return null;
}

/**
 * Activity: Fetch GitHub activity items for a specific date
 * Returns commits, issues, and PRs created/updated on that date
 */
export async function fetchGitHubActivityByDate(input: {
  owner: string;
  repo: string;
  date: string; // YYYY-MM-DD format
}): Promise<ActivityItemData[]> {
  const client = getGitHubClient();
  await client.initialize();

  try {
    const { start, end } = getDateRange(input.date);
    const activities: ActivityItemData[] = [];

    const octokit = new Octokit({
      auth: process.env.GITHUB_TOKEN,
      request: { timeout: 30000 },
    });

    // Fetch commits for the date
    try {
      const commitsResponse = await octokit.repos.listCommits({
        owner: input.owner,
        repo: input.repo,
        since: start.toISOString(),
        until: end.toISOString(),
        per_page: 100,
      });

      for (const commit of commitsResponse.data) {
        activities.push({
          type: 'COMMIT',
          externalId: `COMMIT:${commit.sha}`,
          title: commit.commit.message.split('\n')[0] ?? 'No message',
          url: commit.html_url,
          author: commit.author?.login ?? commit.commit.author?.name ?? 'Unknown',
          authorAvatar: commit.author?.avatar_url,
          commentCount: commit.commit.comment_count ?? 0,
          createdAt: new Date(commit.commit.author?.date ?? new Date()),
          updatedAt: new Date(commit.commit.committer?.date ?? new Date()),
          metadata: {
            sha: commit.sha,
            message: commit.commit.message,
            additions: (commit as { stats?: { additions?: number } }).stats?.additions,
            deletions: (commit as { stats?: { deletions?: number } }).stats?.deletions,
          },
        });
      }
    } catch (error) {
      const rateLimitError = isRateLimitError(error);
      if (rateLimitError) throw rateLimitError;
      throw error;
    }

    // Fetch issues updated on the date
    try {
      const issuesResponse = await octokit.issues.listForRepo({
        owner: input.owner,
        repo: input.repo,
        since: start.toISOString(),
        state: 'all',
        per_page: 100,
      });

      for (const issue of issuesResponse.data) {
        // Skip pull requests (GitHub API returns PRs as issues)
        if (issue.pull_request) continue;

        // Filter to only include items updated within the date range
        const updatedAt = new Date(issue.updated_at);
        if (updatedAt < start || updatedAt > end) continue;

        activities.push({
          type: 'ISSUE',
          externalId: `ISSUE:${issue.number}`,
          title: issue.title,
          url: issue.html_url,
          author: issue.user?.login ?? 'Unknown',
          authorAvatar: issue.user?.avatar_url,
          state: issue.state === 'open' ? 'OPEN' : 'CLOSED',
          commentCount: issue.comments,
          createdAt: new Date(issue.created_at),
          updatedAt: new Date(issue.updated_at),
          metadata: {
            number: issue.number,
            body: issue.body,
            labels: issue.labels.map((l) => (typeof l === 'string' ? l : l.name)),
          },
        });
      }
    } catch (error) {
      const rateLimitError = isRateLimitError(error);
      if (rateLimitError) throw rateLimitError;
      throw error;
    }

    // Fetch pull requests updated on the date
    try {
      const prsResponse = await octokit.pulls.list({
        owner: input.owner,
        repo: input.repo,
        state: 'all',
        sort: 'updated',
        direction: 'desc',
        per_page: 100,
      });

      for (const pr of prsResponse.data) {
        // Filter to only include items updated within the date range
        const updatedAt = new Date(pr.updated_at);
        if (updatedAt < start || updatedAt > end) continue;

        let state: 'OPEN' | 'CLOSED' | 'MERGED' = 'OPEN';
        if (pr.merged_at) {
          state = 'MERGED';
        } else if (pr.state === 'closed') {
          state = 'CLOSED';
        }

        // Note: pulls.list doesn't return comments/additions/deletions/changed_files
        // Those would require individual PR fetches (too expensive for bulk operations)
        activities.push({
          type: 'PULL_REQUEST',
          externalId: `PULL_REQUEST:${pr.number}`,
          title: pr.title,
          url: pr.html_url,
          author: pr.user?.login ?? 'Unknown',
          authorAvatar: pr.user?.avatar_url,
          state,
          commentCount: 0, // Not available in list API
          createdAt: new Date(pr.created_at),
          updatedAt: new Date(pr.updated_at),
          metadata: {
            number: pr.number,
            body: pr.body,
            mergedAt: pr.merged_at,
            draft: pr.draft,
          },
        });
      }
    } catch (error) {
      const rateLimitError = isRateLimitError(error);
      if (rateLimitError) throw rateLimitError;
      throw error;
    }

    return activities;
  } finally {
    await client.cleanup();
  }
}
