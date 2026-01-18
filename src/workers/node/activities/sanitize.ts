/**
 * Activity Data Sanitization
 * T11: Sanitize activity items before storage to prevent XSS
 */

import { sanitizeAvatarUrl, sanitizeText, sanitizeUrl } from '~/lib/sanitize';
import type { ActivityItemData } from '~/temporal/interfaces';

/**
 * Sanitize a single activity item
 * Cleans title, author, url, and authorAvatar fields
 */
function sanitizeActivityItem(item: ActivityItemData): ActivityItemData {
  return {
    ...item,
    title: sanitizeText(item.title),
    author: sanitizeText(item.author),
    url: sanitizeUrl(item.url),
    authorAvatar: sanitizeAvatarUrl(item.authorAvatar),
    // Sanitize metadata body if present
    metadata: item.metadata
      ? {
          ...item.metadata,
          ...(typeof item.metadata.body === 'string'
            ? { body: sanitizeText(item.metadata.body) }
            : {}),
          ...(typeof item.metadata.message === 'string'
            ? { message: sanitizeText(item.metadata.message) }
            : {}),
        }
      : undefined,
  };
}

/**
 * Synchronous sanitization of activity items
 * Returns a new array with all text fields sanitized
 */
function sanitizeActivityItemsSync(items: ActivityItemData[]): ActivityItemData[] {
  return items.map(sanitizeActivityItem);
}

/**
 * Activity: Sanitize an array of activity items (async wrapper for Temporal)
 * Returns a new array with all text fields sanitized
 */
export async function sanitizeActivityItems(
  items: ActivityItemData[]
): Promise<ActivityItemData[]> {
  return sanitizeActivityItemsSync(items);
}

/**
 * Validate that an activity item has required fields
 * Returns true if valid, false otherwise
 */
export function validateActivityItem(item: unknown): item is ActivityItemData {
  if (!item || typeof item !== 'object') return false;

  const candidate = item as Record<string, unknown>;

  // Required fields
  if (typeof candidate.type !== 'string') return false;
  if (!['COMMIT', 'ISSUE', 'PULL_REQUEST'].includes(candidate.type)) return false;

  if (typeof candidate.externalId !== 'string' || candidate.externalId.length === 0) return false;
  if (typeof candidate.title !== 'string') return false;
  if (typeof candidate.url !== 'string') return false;
  if (typeof candidate.author !== 'string') return false;
  if (typeof candidate.commentCount !== 'number') return false;

  // Date fields
  if (!(candidate.createdAt instanceof Date) && typeof candidate.createdAt !== 'string')
    return false;
  if (!(candidate.updatedAt instanceof Date) && typeof candidate.updatedAt !== 'string')
    return false;

  // Optional fields with type checks
  if (candidate.state !== undefined) {
    if (!['OPEN', 'CLOSED', 'MERGED'].includes(candidate.state as string)) return false;
  }

  if (candidate.authorAvatar !== undefined && typeof candidate.authorAvatar !== 'string')
    return false;

  return true;
}

/**
 * Filter and sanitize activity items
 * Removes invalid items and sanitizes the rest
 */
export function filterAndSanitizeActivityItems(items: unknown[]): ActivityItemData[] {
  return items.filter(validateActivityItem).map((item) => {
    // Normalize date fields
    const normalized: ActivityItemData = {
      ...item,
      createdAt: item.createdAt
        ? item.createdAt instanceof Date
          ? item.createdAt
          : new Date(item.createdAt as string)
        : undefined,
      updatedAt: item.updatedAt
        ? item.updatedAt instanceof Date
          ? item.updatedAt
          : new Date(item.updatedAt as string)
        : undefined,
    };
    return sanitizeActivityItem(normalized);
  });
}
