/**
 * Node.js Worker Activities Index
 * Export all activities for the worker
 */

// Activity Tracking (Activity Tracking Feature)
export * from './activity';
// AI Report Generation (T20)
export * from './ai-report';
// arXiv activities (arXiv Weekly Hot Papers)
export * from './arxiv';
// Data Cleanup (T24)
export * from './cleanup';
export * from './coverage';
// Dashboard activity recording (Dashboard Activity Record System)
export * from './dashboard';
// Database activities (Phase 4)
export * from './database';
// Email activities (Phase 9)
export * from './email';
// GitHub activities (Phase 3)
export * from './github';
// Hacker News activities (005-hackernews-aggregator)
export * from './hackerNews';
// Notification activities (Phase 9)
export * from './notification';
// System Notification activities (YouTube sync/process)
export * from './notifications';
// Progress publishing activities (006-realtime-progress-stream)
export * from './progress';
// RSS activities (Unified Subscription Management)
export * from './rss';
export * from './sanitize';
// Source detection activities (Unified Subscription Management)
export * from './source-detection';
// GitHub Trending activities (007-github-trending)
export * from './trending';
// Twitter activities (Twitter Hot Tweets)
export * from './twitter';
// YouTube activities (009-youtube-analysis)
export * from './youtube';
export * from './youtube-logs';

// Placeholder activity for testing
export async function ping(): Promise<string> {
  return 'pong';
}
