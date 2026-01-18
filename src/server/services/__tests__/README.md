# Phone SMS Auth Services - Unit Tests

This directory contains comprehensive unit tests for the phone SMS authentication services.

## Test Files

- `phone-crypto.test.ts` - Tests for encryption, hashing, masking, and validation (24 tests)
- `rate-limiter.test.ts` - Tests for Redis-based rate limiting (24 tests)
- `verification-code.test.ts` - Tests for code generation and verification (34 tests)

## Quick Start

```bash
# Run all tests
npm test

# Run tests with coverage
npm run test:coverage

# Run tests in watch mode (for development)
npm test -- --watch

# Run specific test file
npm test -- phone-crypto.test.ts
```

## Test Coverage

Current coverage: **98.61%** overall

| File | Coverage |
|------|----------|
| phone-crypto.ts | 94.59% |
| rate-limiter.ts | 100% |
| verification-code.ts | 100% |

## Writing New Tests

### Test Structure

```typescript
import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';

describe('service-name', () => {
  beforeEach(async () => {
    // Setup: Clear Redis, initialize variables
    const { getRedis } = await import('~/lib/redis');
    const redis = getRedis();
    await redis.flushall();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('function-name', () => {
    it('should do something', async () => {
      // Arrange
      const input = 'test-data';

      // Act
      const result = await functionName(input);

      // Assert
      expect(result).toBe(expected);
    });
  });
});
```

### Mocking Redis

All tests use `ioredis-mock` to avoid needing a real Redis instance:

```typescript
vi.mock('~/lib/redis', () => {
  const redis = new RedisMock();
  return {
    getRedis: () => redis,
  };
});
```

### Testing Async Operations

```typescript
it('should handle async operations', async () => {
  await storeCode(phoneHash, '123456');
  const result = await verifyCode(phoneHash, '123456');
  expect(result.valid).toBe(true);
});
```

### Testing Time-Based Logic

For tests involving TTL or timeouts:

```typescript
it('should respect TTL', async () => {
  await recordSend(phoneHash);

  // Wait for time to pass
  await new Promise((resolve) => setTimeout(resolve, 1100));

  const result = await checkRateLimit(phoneHash);
  expect(result.allowed).toBe(true);
});
```

## Environment Variables

Tests use environment variables configured in `/src/test/setup.ts`:

```typescript
process.env.PHONE_ENCRYPTION_KEY = '0123456789abcdef...'; // 64 hex chars
process.env.PHONE_HASH_SALT = 'test-salt-for-hashing';
process.env.REDIS_URL = 'redis://localhost:6379';
```

These are automatically set when running tests.

## Common Patterns

### Testing Error Cases

```typescript
it('should throw error for invalid input', () => {
  expect(() => decryptPhone('invalid-format')).toThrow('Invalid encrypted phone format');
});
```

### Testing Redis Operations

```typescript
it('should set Redis key', async () => {
  const { getRedis } = await import('~/lib/redis');
  const redis = getRedis();

  await storeCode(phoneHash, '123456');

  const key = `sms:code:${phoneHash}`;
  const exists = await redis.exists(key);
  expect(exists).toBe(1);
});
```

### Testing Integration Scenarios

```typescript
it('should handle complete flow', async () => {
  // 1. Generate and store code
  const code = generateCode();
  await storeCode(phoneHash, code);

  // 2. Verify code
  const result = await verifyCode(phoneHash, code);
  expect(result.valid).toBe(true);

  // 3. Mark as used
  await markCodeUsed(phoneHash);

  // 4. Verify cannot reuse
  const result2 = await verifyCode(phoneHash, code);
  expect(result2.valid).toBe(false);
  expect(result2.reason).toBe('used');
});
```

## Debugging Tests

### View Test Output

```bash
# Run with verbose output
npm test -- --reporter=verbose

# Run specific test with pattern
npm test -- --grep="should encrypt and decrypt"
```

### Check Coverage for Specific File

```bash
npm run test:coverage -- phone-crypto.test.ts
```

### Debug Failed Tests

1. Check the test output for assertion errors
2. Add `console.log()` statements to see intermediate values
3. Use `it.only()` to run a single test in isolation
4. Check Redis mock state with `redis.keys('*')`

## Best Practices

### 1. Test Isolation
- Clear Redis between tests using `beforeEach`
- Don't share state between tests
- Use unique phone hashes for each test if needed

### 2. Descriptive Test Names
```typescript
// Good
it('should return valid: false, reason: "expired" when no code exists')

// Bad
it('should work')
```

### 3. Arrange-Act-Assert Pattern
```typescript
it('should do something', async () => {
  // Arrange: Setup test data
  const phoneHash = hashPhone('13800138000');

  // Act: Execute the function
  const result = await verifyCode(phoneHash, '123456');

  // Assert: Check the result
  expect(result.valid).toBe(false);
});
```

### 4. Test Both Happy and Error Paths
```typescript
describe('verifyCode', () => {
  it('should return valid for correct code', async () => {
    // Happy path
  });

  it('should return invalid for wrong code', async () => {
    // Error path
  });

  it('should return expired when no code exists', async () => {
    // Edge case
  });
});
```

### 5. Use Integration Tests
Test complete workflows to ensure services work together:
```typescript
it('should handle complete verification flow', async () => {
  // Test entire user journey
});
```

## Troubleshooting

### Tests Hanging
- Check for missing `await` keywords
- Ensure timeouts are set for long-running operations
- Clear Redis properly in `beforeEach`

### Flaky Tests
- Avoid relying on exact timing
- Use `toBeLessThanOrEqual` instead of exact values for TTL
- Increase timeout for time-based tests if needed

### Coverage Not Updated
- Run `npm run test:coverage` instead of `npm test`
- Check that test files end with `.test.ts`
- Ensure files are not excluded in `vitest.config.ts`

## Additional Resources

- [Vitest Documentation](https://vitest.dev/)
- [ioredis-mock Documentation](https://github.com/stipsan/ioredis-mock)
- [Testing Best Practices](https://github.com/goldbergyoni/javascript-testing-best-practices)
