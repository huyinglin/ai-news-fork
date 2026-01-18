/**
 * XSS Sanitization Utilities
 * Cleans user-provided and external data to prevent XSS attacks
 */

import DOMPurify from 'isomorphic-dompurify';

/**
 * GitHub activity raw data from API
 */
export interface GitHubActivityRaw {
  title: string;
  author: string;
  authorAvatar?: string;
  url: string;
  body?: string;
  [key: string]: unknown;
}

/**
 * Sanitized activity data safe for storage and rendering
 */
export interface SanitizedActivity {
  title: string;
  author: string;
  authorAvatar?: string;
  url: string;
  body?: string;
}

/**
 * Remove all HTML tags from a string
 * @param input - The string to sanitize
 * @returns Plain text with all HTML tags removed
 */
export function sanitizeText(input: string): string {
  if (!input || typeof input !== 'string') {
    return '';
  }
  // Remove all HTML tags, leaving only text content
  return DOMPurify.sanitize(input, { ALLOWED_TAGS: [] }).trim();
}

/**
 * Validate and sanitize a URL to only allow GitHub domains
 * @param url - The URL to validate
 * @returns The original URL if valid, '#' if invalid
 */
export function sanitizeUrl(url: string): string {
  if (!url || typeof url !== 'string') {
    return '#';
  }

  try {
    const parsed = new URL(url);

    // Only allow github.com and its subdomains
    const allowedHosts = ['github.com', 'www.github.com', 'api.github.com'];
    if (!allowedHosts.includes(parsed.hostname) && !parsed.hostname.endsWith('.github.com')) {
      return '#';
    }

    // Only allow HTTPS
    if (parsed.protocol !== 'https:') {
      return '#';
    }

    return url;
  } catch {
    return '#';
  }
}

/**
 * Validate and sanitize an avatar URL
 * Allows GitHub avatars and Gravatar
 * @param url - The avatar URL to validate
 * @returns The original URL if valid, undefined if invalid
 */
export function sanitizeAvatarUrl(url: string | undefined): string | undefined {
  if (!url || typeof url !== 'string') {
    return undefined;
  }

  try {
    const parsed = new URL(url);

    // Allow GitHub avatars and Gravatar
    const allowedHosts = [
      'avatars.githubusercontent.com',
      'github.com',
      'www.gravatar.com',
      'gravatar.com',
    ];

    if (
      !allowedHosts.some((host) => parsed.hostname === host || parsed.hostname.endsWith(`.${host}`))
    ) {
      return undefined;
    }

    // Only allow HTTPS
    if (parsed.protocol !== 'https:') {
      return undefined;
    }

    return url;
  } catch {
    return undefined;
  }
}

/**
 * Sanitize raw GitHub activity data for safe storage
 * @param raw - Raw activity data from GitHub API
 * @returns Sanitized activity data
 */
export function sanitizeGitHubActivity(raw: GitHubActivityRaw): SanitizedActivity {
  return {
    title: sanitizeText(raw.title),
    author: sanitizeText(raw.author),
    authorAvatar: sanitizeAvatarUrl(raw.authorAvatar),
    url: sanitizeUrl(raw.url),
    body: raw.body ? sanitizeText(raw.body) : undefined,
  };
}

/**
 * Sanitize an array of GitHub activities
 * @param items - Array of raw activity data
 * @returns Array of sanitized activity data
 */
export function sanitizeGitHubActivities(items: GitHubActivityRaw[]): SanitizedActivity[] {
  return items.map(sanitizeGitHubActivity);
}

/**
 * Sanitize Markdown content for AI-generated reports
 * Allows basic formatting but removes potentially dangerous elements
 * @param markdown - The markdown content to sanitize
 * @returns Sanitized markdown
 */
export function sanitizeMarkdown(markdown: string): string {
  if (!markdown || typeof markdown !== 'string') {
    return '';
  }

  // Allow safe Markdown elements
  return DOMPurify.sanitize(markdown, {
    ALLOWED_TAGS: [
      'p',
      'br',
      'strong',
      'em',
      'ul',
      'ol',
      'li',
      'code',
      'pre',
      'h1',
      'h2',
      'h3',
      'h4',
      'a',
      'blockquote',
    ],
    ALLOWED_ATTR: ['href'],
    ALLOW_DATA_ATTR: false,
  });
}
