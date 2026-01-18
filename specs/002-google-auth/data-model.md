# Data Model: Google Account Login

**Feature**: 002-google-auth
**Date**: 2026-01-04
**Status**: Complete

## Overview

This document defines the data model changes required for Google OAuth authentication. The changes are minimal since the existing schema already supports OAuth providers through the Account model.

## Schema Changes

### User Model Extension

Add optional `image` field to store Google profile picture URL:

```prisma
model User {
  id         String           @id @default(cuid())
  email      String           @unique
  password   String?          // Make optional for OAuth-only users
  name       String?
  image      String?          // NEW: Google profile picture URL
  notifyPref NotifyPreference @default(BOTH)
  createdAt  DateTime         @default(now())
  updatedAt  DateTime         @updatedAt

  // Relations
  subscriptions Subscription[]
  reports       Report[]
  notifications Notification[]

  // NextAuth required relations
  accounts Account[]
  sessions Session[]

  @@map("users")
}
```

**Changes:**
| Field | Change | Reason |
|-------|--------|--------|
| `password` | `String` → `String?` | OAuth users may not have a password |
| `image` | NEW `String?` | Store Google profile picture URL (FR-010) |

### Account Model (No Changes)

The existing Account model is fully compatible with Google OAuth:

```prisma
model Account {
  id                       String  @id @default(cuid())
  userId                   String
  type                     String       // "oauth"
  provider                 String       // "google"
  providerAccountId        String       // Google user ID
  refresh_token            String? @db.Text
  access_token             String? @db.Text
  expires_at               Int?
  token_type               String?      // "Bearer"
  scope                    String?      // OAuth scopes
  id_token                 String? @db.Text
  session_state            String?
  refresh_token_expires_in Int?

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([provider, providerAccountId])
  @@map("accounts")
}
```

**No changes required** - this model already stores all OAuth data:
- `provider`: "google"
- `providerAccountId`: Google's unique user ID
- `access_token`: Google OAuth access token
- `refresh_token`: For token refresh (if needed)
- `id_token`: Google's OpenID Connect token

## Entity Relationships

```
┌─────────────┐
│    User     │
├─────────────┤
│ id          │───┐
│ email       │   │
│ password?   │   │     ┌─────────────┐
│ name?       │   │     │   Account   │
│ image?      │   │     ├─────────────┤
│ notifyPref  │   └────►│ userId      │
│ createdAt   │         │ type        │
│ updatedAt   │         │ provider    │ ← "google"
└─────────────┘         │ providerAccountId │
                        │ access_token│
                        │ refresh_token│
                        │ expires_at  │
                        │ ...         │
                        └─────────────┘
```

**Relationships:**
- User → Account: One-to-Many (a user can have multiple OAuth providers)
- Account → User: Many-to-One with cascade delete

## Data Flow

### New User via Google OAuth

```mermaid
sequenceDiagram
    participant U as User
    participant A as App
    participant G as Google
    participant DB as Database

    U->>A: Click "Login with Google"
    A->>G: Redirect to OAuth consent
    G->>U: Show consent screen
    U->>G: Authorize
    G->>A: Callback with code
    A->>G: Exchange code for tokens
    G->>A: Access token, ID token, profile
    A->>DB: Check if user exists by email
    DB->>A: User not found
    A->>DB: Create User (email, name, image)
    A->>DB: Create Account (google, tokens)
    A->>U: Session established, redirect to dashboard
```

### Existing User via Google OAuth

```mermaid
sequenceDiagram
    participant U as User
    participant A as App
    participant G as Google
    participant DB as Database

    U->>A: Click "Login with Google"
    A->>G: Redirect to OAuth consent
    G->>A: Callback with tokens
    A->>DB: Check if user exists by email
    DB->>A: User found
    A->>DB: Check if Account exists for google provider
    alt Account exists
        DB->>A: Account found
        A->>DB: Update tokens in Account
    else Account doesn't exist
        A->>DB: Create Account, link to User
    end
    A->>U: Session established
```

## Migration Strategy

### Prisma Migration

```sql
-- Add image column to users table
ALTER TABLE "users" ADD COLUMN "image" TEXT;

-- Make password nullable for OAuth-only users
ALTER TABLE "users" ALTER COLUMN "password" DROP NOT NULL;
```

### Migration Command

```bash
bun prisma migrate dev --name add-user-image-field
```

## Validation Rules

### User Creation via OAuth

| Field | Validation | Source |
|-------|------------|--------|
| email | Must be verified by Google | `profile.email_verified === true` |
| name | Optional, from Google profile | `profile.name` |
| image | Optional, from Google profile | `profile.picture` |

### Account Creation

| Field | Validation | Source |
|-------|------------|--------|
| provider | Must be "google" | Hardcoded |
| providerAccountId | Google's unique user ID | `account.providerAccountId` |
| access_token | Required | OAuth response |
| refresh_token | Optional | OAuth response (with `access_type=offline`) |

## Security Considerations

1. **Email Verification**: Only allow login if `profile.email_verified === true`
2. **Token Storage**: Access/refresh tokens stored encrypted in database
3. **Account Linking**: Only auto-link if email matches exactly
4. **Password Nullability**: Users created via OAuth have no password; they cannot use credentials login unless they set a password

## Indexes

No new indexes required. Existing indexes are sufficient:
- `users.email` - UNIQUE index for email lookup
- `accounts.provider_providerAccountId` - UNIQUE composite index

## Seed Data (Development)

No seed data required for this feature. OAuth accounts are created dynamically during authentication.
