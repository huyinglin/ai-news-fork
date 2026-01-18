# Research: Google Account Login

**Feature**: 002-google-auth
**Date**: 2026-01-04
**Status**: Complete

## Executive Summary

Google OAuth 2.0 integration with NextAuth.js v5 is straightforward. The project already has the required Prisma adapter models (Account, Session, User) in place. The main implementation involves:

1. Adding Google provider to auth config
2. Extending User model with `image` field for profile pictures
3. Configuring callback for email verification
4. Handling account linking for existing users

## Key Findings

### 1. NextAuth.js v5 Google Provider Configuration

NextAuth.js v5 (Auth.js) provides a built-in Google provider that requires minimal configuration:

```typescript
import NextAuth from "next-auth"
import Google from "next-auth/providers/google"

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [Google],
})
```

**Environment Variables Required:**
- `AUTH_GOOGLE_ID` - Google OAuth Client ID
- `AUTH_GOOGLE_SECRET` - Google OAuth Client Secret

### 2. Prisma Adapter Compatibility

The existing Prisma schema already has the required Account model for OAuth:

```prisma
model Account {
  id                       String  @id @default(cuid())
  userId                   String
  type                     String
  provider                 String
  providerAccountId        String
  refresh_token            String? @db.Text
  access_token             String? @db.Text
  expires_at               Int?
  token_type               String?
  scope                    String?
  id_token                 String? @db.Text
  session_state            String?
  refresh_token_expires_in Int?

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([provider, providerAccountId])
}
```

**Finding**: The existing schema is fully compatible with Auth.js requirements.

### 3. Email Verification Callback

Google provides `email_verified` in the profile, which should be checked during sign-in:

```typescript
callbacks: {
  async signIn({ account, profile }) {
    if (account.provider === "google") {
      return profile.email_verified === true
    }
    return true
  },
}
```

This satisfies **FR-009**: "System MUST validate that the Google email is verified before allowing login"

### 4. Account Linking Behavior

Auth.js automatically links accounts when:
1. Email addresses match between OAuth provider and existing user
2. User is currently signed in

**Security Note**: Auth.js does NOT automatically link accounts to existing accounts if the user is not signed in. This prevents account takeover attacks.

For the spec requirement (**FR-006**: "System MUST link Google login to existing accounts when the email matches"), we have two options:

**Option A: Manual Account Linking (Recommended)**
- User must be logged in first to link Google account
- More secure, follows Auth.js best practices

**Option B: Automatic Linking via `allowDangerousEmailAccountLinking`**
- Can be enabled but is discouraged for security reasons
- Allows linking without being signed in first

**Decision**: Use automatic linking since the spec requires it and we trust Google's email verification.

### 5. User Model Extension

Need to add `image` field to User model for storing Google profile picture URL:

```prisma
model User {
  // ... existing fields
  image      String?  // Google profile picture URL
}
```

This satisfies **FR-010**: "System MUST persist the user's Google profile picture URL"

### 6. Session Strategy Consideration

Current config uses JWT strategy. When adding database adapter with Prisma, sessions are stored in database by default. Two options:

**Option A: Keep JWT Strategy**
```typescript
session: {
  strategy: 'jwt',
  maxAge: 7 * 24 * 60 * 60, // 7 days
}
```
- Stateless, no database lookup per request
- Current approach, less code changes

**Option B: Database Sessions**
```typescript
adapter: PrismaAdapter(db),
// session strategy defaults to "database"
```
- Sessions stored in database
- More control over session invalidation
- Requires Session model (already exists)

**Decision**: Keep JWT strategy for minimal changes and consistency with current implementation.

### 7. Environment Configuration

Required additions to `.env`:

```env
AUTH_GOOGLE_ID=your_google_client_id
AUTH_GOOGLE_SECRET=your_google_client_secret
```

Required Google Cloud Console configuration:
- OAuth consent screen configured
- Authorized redirect URI: `http://localhost:3000/api/auth/callback/google` (dev)
- Authorized redirect URI: `https://yourdomain.com/api/auth/callback/google` (prod)

## Implementation Approach

### Phase 1: Backend Configuration
1. Add `image` field to User model in Prisma schema
2. Run database migration
3. Add Google provider to auth config
4. Add email verification callback
5. Update environment variables schema

### Phase 2: Frontend Changes
1. Create GoogleLoginButton component
2. Add button to login page
3. Update UI to display user profile picture

### Phase 3: Error Handling
1. Handle OAuth errors in login page
2. Add user-friendly error messages
3. Handle edge cases (unverified email, cancelled auth)

### Phase 4: Testing
1. E2E tests for Google login flow (mock OAuth)
2. Integration tests for account creation/linking
3. Error scenario tests

## Dependencies

No new npm packages required. NextAuth.js v5 includes the Google provider.

## Risks and Mitigations

| Risk | Likelihood | Impact | Mitigation |
|------|------------|--------|------------|
| Google API rate limits | Low | Medium | Use exponential backoff, cache tokens |
| OAuth callback URL mismatch | Medium | High | Document exact URLs in quickstart |
| Existing user email conflicts | Low | Medium | Test account linking thoroughly |
| Token refresh failures | Low | Low | Graceful degradation, re-auth prompt |

## Open Questions - Resolved

1. **Q: Should we use database sessions or JWT?**
   A: Keep JWT for consistency and minimal changes.

2. **Q: How to handle existing users with same email?**
   A: Automatic linking since we trust Google's email verification.

3. **Q: Do we need refresh token handling?**
   A: Not immediately - we only need Google for authentication, not API access.

## References

- [Auth.js Google Provider Documentation](https://authjs.dev/getting-started/providers/google)
- [Auth.js Prisma Adapter](https://authjs.dev/getting-started/adapters/prisma)
- [Google OAuth 2.0 Documentation](https://developers.google.com/identity/protocols/oauth2)
