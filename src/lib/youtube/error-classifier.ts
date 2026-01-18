/**
 * YouTube Processing Error Classifier
 * Classifies errors as recoverable or non-recoverable for retry logic
 */

// Recoverable errors (automatic retry)
const RECOVERABLE_PATTERNS = [
  /network.*timeout/i,
  /ECONNRESET/i,
  /ETIMEDOUT/i,
  /rate.*limit/i,
  /429/,
  /503/,
  /service.*unavailable/i,
  /temporary.*failure/i,
  /ENOTFOUND/i,
  /socket.*hang.*up/i,
];

// Non-recoverable errors (fail immediately)
const NON_RECOVERABLE_PATTERNS = [
  /video.*not.*found/i,
  /video.*private/i,
  /video.*unavailable/i,
  /video.*too.*long/i,
  /no.*transcript/i,
  /quota.*exceeded/i,
  /invalid.*api.*key/i,
  /budget.*exceeded/i,
  /authentication.*failed/i,
  /permission.*denied/i,
];

export type ErrorCategory =
  | 'NETWORK_TIMEOUT'
  | 'RATE_LIMIT_EXCEEDED'
  | 'SERVICE_UNAVAILABLE'
  | 'TEMPORARY_FAILURE'
  | 'VIDEO_NOT_FOUND'
  | 'VIDEO_PRIVATE'
  | 'VIDEO_TOO_LONG'
  | 'NO_TRANSCRIPT'
  | 'QUOTA_EXCEEDED'
  | 'INVALID_API_KEY'
  | 'BUDGET_EXCEEDED'
  | 'UNKNOWN';

export interface ClassifiedError {
  category: ErrorCategory;
  isRecoverable: boolean;
  originalMessage: string;
  suggestedAction: 'retry' | 'skip' | 'alert';
  retryDelayMs?: number;
}

/**
 * Classify an error for retry decisions
 */
export function classifyError(error: unknown): ClassifiedError {
  const message = error instanceof Error ? error.message : String(error);

  // Check non-recoverable first (more specific)
  for (const pattern of NON_RECOVERABLE_PATTERNS) {
    if (pattern.test(message)) {
      return {
        category: getCategoryFromPattern(pattern, message),
        isRecoverable: false,
        originalMessage: message,
        suggestedAction: 'skip',
      };
    }
  }

  // Check recoverable patterns
  for (const pattern of RECOVERABLE_PATTERNS) {
    if (pattern.test(message)) {
      const category = getCategoryFromPattern(pattern, message);
      return {
        category,
        isRecoverable: true,
        originalMessage: message,
        suggestedAction: 'retry',
        retryDelayMs: category === 'RATE_LIMIT_EXCEEDED' ? 60_000 : getBackoffDelay(1),
      };
    }
  }

  // Unknown error - treat as potentially recoverable for first attempt
  return {
    category: 'UNKNOWN',
    isRecoverable: true,
    originalMessage: message,
    suggestedAction: 'retry',
    retryDelayMs: getBackoffDelay(1),
  };
}

function getCategoryFromPattern(pattern: RegExp, _message: string): ErrorCategory {
  const patternStr = pattern.source.toLowerCase();

  if (patternStr.includes('timeout') || patternStr.includes('econnreset')) return 'NETWORK_TIMEOUT';
  if (patternStr.includes('rate') || patternStr.includes('429')) return 'RATE_LIMIT_EXCEEDED';
  if (patternStr.includes('503') || patternStr.includes('unavailable'))
    return 'SERVICE_UNAVAILABLE';
  if (patternStr.includes('temporary')) return 'TEMPORARY_FAILURE';
  if (patternStr.includes('not.*found')) return 'VIDEO_NOT_FOUND';
  if (patternStr.includes('private')) return 'VIDEO_PRIVATE';
  if (patternStr.includes('too.*long')) return 'VIDEO_TOO_LONG';
  if (patternStr.includes('transcript')) return 'NO_TRANSCRIPT';
  if (patternStr.includes('quota')) return 'QUOTA_EXCEEDED';
  if (patternStr.includes('api.*key') || patternStr.includes('authentication'))
    return 'INVALID_API_KEY';
  if (patternStr.includes('budget')) return 'BUDGET_EXCEEDED';

  return 'UNKNOWN';
}

/**
 * Calculate exponential backoff delay
 */
export function getBackoffDelay(attemptCount: number): number {
  const baseDelay = 60_000; // 1 minute
  const maxDelay = 300_000; // 5 minutes
  const multiplier = 2;

  const delay = baseDelay * multiplier ** (attemptCount - 1);
  return Math.min(delay, maxDelay);
}

/**
 * Check if error should trigger notification
 */
export function shouldNotify(error: ClassifiedError): boolean {
  const alertCategories: ErrorCategory[] = ['QUOTA_EXCEEDED', 'INVALID_API_KEY', 'BUDGET_EXCEEDED'];
  return alertCategories.includes(error.category);
}
