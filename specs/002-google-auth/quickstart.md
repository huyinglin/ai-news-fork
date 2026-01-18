# Quickstart: Google Account Login

**Feature**: 002-google-auth
**Prerequisites**: Node.js 20+, Bun 1.3+, PostgreSQL, Google Cloud Console access

## 1. Google Cloud Console Setup

### Create OAuth Credentials

1. Go to [Google Cloud Console](https://console.cloud.google.com)
2. Create a new project or select existing one
3. Navigate to **APIs & Services** → **OAuth consent screen**
4. Configure consent screen:
   - User Type: **External**
   - App name: **GitHub Sentinel**
   - User support email: your email
   - Authorized domains: your domain (optional for localhost)
   - Developer contact email: your email
5. Add scopes:
   - `email`
   - `profile`
   - `openid`
6. Navigate to **APIs & Services** → **Credentials**
7. Click **Create Credentials** → **OAuth client ID**
8. Application type: **Web application**
9. Name: **GitHub Sentinel Dev**
10. Authorized JavaScript origins:
    ```
    http://localhost:3000
    ```
11. Authorized redirect URIs:
    ```
    http://localhost:3000/api/auth/callback/google
    ```
12. Click **Create** and save the Client ID and Client Secret

## 2. Environment Configuration

Add to `.env`:

```env
# Google OAuth
AUTH_GOOGLE_ID=your-client-id.apps.googleusercontent.com
AUTH_GOOGLE_SECRET=GOCSPX-your-client-secret
```

## 3. Database Migration

Run the migration to add the `image` field to the User model:

```bash
bun prisma migrate dev --name add-user-image-field
```

Or if just pushing changes:

```bash
bun prisma db push
```

## 4. Start Development Server

```bash
bun run dev
```

## 5. Test Google Login

1. Open http://localhost:3000/login
2. Click "Continue with Google"
3. Complete Google authentication
4. Verify redirect to dashboard
5. Check that user profile shows Google name and picture

## Verification Checklist

- [ ] Google OAuth credentials configured in `.env`
- [ ] Database migrated with `image` field
- [ ] "Continue with Google" button visible on login page
- [ ] Clicking button redirects to Google consent
- [ ] After consent, user is redirected back and logged in
- [ ] New users have account created automatically
- [ ] Existing users (same email) are logged into existing account
- [ ] User profile picture displays from Google
- [ ] Logout works correctly
- [ ] Error messages display for failed auth attempts

## Troubleshooting

### "redirect_uri_mismatch" Error [R4]

The redirect URI in Google Console must exactly match:
```
http://localhost:3000/api/auth/callback/google
```

**Validation Checklist:**
- [ ] No trailing slashes in the URI
- [ ] Protocol matches (HTTP for localhost, HTTPS for production)
- [ ] Port number is correct (3000 for development)
- [ ] Path is exactly `/api/auth/callback/google`
- [ ] `AUTH_GOOGLE_ID` ends with `.apps.googleusercontent.com`
- [ ] No whitespace in environment variables

**Common Mistakes:**
1. Using `localhost:3000/` instead of `localhost:3000` (trailing slash)
2. Missing `/api/auth/callback/google` path
3. Copying credentials with hidden characters
4. Using HTTPS for localhost (should be HTTP)

**Validation in Code:**
The `AUTH_GOOGLE_ID` is validated via Zod schema in `src/env.js` to ensure it matches the Google OAuth Client ID format.

### "access_denied" Error

User denied consent. This is expected behavior. User should be redirected to login page.

### Account Not Linking

If a user with the same email exists but isn't being linked:
1. Verify the email in the database matches exactly
2. Check `email_verified` in Google profile is `true`
3. Review NextAuth.js logs for account linking errors

### Session Not Persisting

1. Check `AUTH_SECRET` is set in `.env`
2. Verify JWT strategy is configured
3. Check browser cookies are enabled

## Production Configuration

For production, update Google Console with:

**Authorized JavaScript origins:**
```
https://your-domain.com
```

**Authorized redirect URIs:**
```
https://your-domain.com/api/auth/callback/google
```

Also ensure:
- OAuth consent screen is published (not in testing mode)
- `AUTH_SECRET` is set to a strong random value
- HTTPS is enforced
