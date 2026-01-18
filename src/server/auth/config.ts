/**
 * NextAuth.js Configuration with Credentials and Google OAuth Providers
 * T005-T007: Add Google OAuth provider with email verification
 */

import { PrismaAdapter } from '@auth/prisma-adapter';
import type { NextAuthConfig } from 'next-auth';
import CredentialsProvider from 'next-auth/providers/credentials';
import GitHub from 'next-auth/providers/github';
import Google from 'next-auth/providers/google';
import { z } from 'zod';

import { db } from '~/server/db';
import { verifyPassword } from './password';

// TODO: 手机号登录功能暂时隐藏，待阿里云配置完成后启用
// import { createPhoneProvider } from './phone-provider';

const credentialsSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
});

/**
 * Google profile type for type-safe access
 */
interface GoogleProfile {
  sub: string;
  email: string;
  email_verified: boolean;
  name?: string;
  picture?: string;
}

/**
 * GitHub profile type for type-safe access
 * GitHub 不返回 email_verified 字段，需要通过 /user/emails API 验证
 */
interface GitHubProfile {
  id: number;
  login: string;
  email: string | null;
  name: string | null;
  avatar_url: string;
}

/**
 * NextAuth configuration options
 */
export const authConfig = {
  adapter: PrismaAdapter(db),
  providers: [
    // Google OAuth Provider (T005, T006)
    Google({
      clientId: process.env.AUTH_GOOGLE_ID,
      clientSecret: process.env.AUTH_GOOGLE_SECRET,
      authorization: {
        params: {
          prompt: 'select_account', // 每次登录都显示账号选择页面
        },
      },
    }),
    // GitHub OAuth Provider (T004)
    GitHub({
      clientId: process.env.AUTH_GITHUB_ID,
      clientSecret: process.env.AUTH_GITHUB_SECRET,
      authorization: {
        params: {
          prompt: 'select_account', // 每次登录都显示账号选择页面
          scope: 'read:user user:email', // 请求邮箱权限 (R8 风险缓解)
        },
      },
    }),
    // Credentials Provider (existing)
    CredentialsProvider({
      name: 'credentials',
      credentials: {
        email: { label: 'Email', type: 'email', placeholder: 'you@example.com' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials) {
        const parsed = credentialsSchema.safeParse(credentials);
        if (!parsed.success) {
          return null;
        }

        const { email, password } = parsed.data;

        const user = await db.user.findUnique({
          where: { email },
        });

        if (!user || !user.password) {
          return null;
        }

        const isValid = await verifyPassword(password, user.password);
        if (!isValid) {
          return null;
        }

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          image: user.image, // Include profile picture from database
        };
      },
    }),
    // TODO: 手机号登录功能暂时隐藏，待阿里云配置完成后启用
    // Phone Provider for SMS login (T006-FR007)
    // createPhoneProvider(),
  ],
  session: {
    strategy: 'jwt',
    maxAge: 7 * 24 * 60 * 60, // 7 days (SC-005)
  },
  callbacks: {
    /**
     * signIn callback - validates OAuth email and handles account linking
     * - Google: validates email_verified (T007, FR-009, R1)
     * - GitHub: validates email is available (T005, R8)
     * Also logs account linking events for existing users
     */
    async signIn({ account, profile }) {
      // GitHub OAuth handling (T005, T009)
      if (account?.provider === 'github') {
        const githubProfile = profile as unknown as GitHubProfile;

        // [R8] Check if email is available (GitHub private email scenario)
        if (!githubProfile.email) {
          console.warn('[AUTH] GitHub login rejected: email is private', {
            login: githubProfile.login,
          });
          return '/login?error=EmailRequired';
        }

        // T009: Check if this is an account linking event (existing user)
        const existingUser = await db.user.findUnique({
          where: { email: githubProfile.email },
          include: { accounts: true },
        });

        if (existingUser) {
          const hasGitHubAccount = existingUser.accounts.some((acc) => acc.provider === 'github');
          if (!hasGitHubAccount) {
            // This is an account linking event - user had credentials/Google, now adding GitHub
            console.info('[AUTH] GitHub account linked to existing user', {
              userId: existingUser.id,
              email: githubProfile.email,
              login: githubProfile.login,
              hadPassword: !!existingUser.password,
              provider: 'github',
            });
          } else {
            // Returning user with GitHub
            console.info('[AUTH] GitHub login successful (returning user)', {
              userId: existingUser.id,
              email: githubProfile.email,
              login: githubProfile.login,
              provider: 'github',
            });
          }
          // Update user's profile picture from GitHub if not already set
          if (!existingUser.image && githubProfile.avatar_url) {
            await db.user.update({
              where: { id: existingUser.id },
              data: { image: githubProfile.avatar_url },
            });
            console.info('[AUTH] Updated user profile picture from GitHub', {
              userId: existingUser.id,
            });
          }
        } else {
          // New user registration via GitHub
          console.info('[AUTH] GitHub login successful (new user)', {
            email: githubProfile.email,
            login: githubProfile.login,
            provider: 'github',
          });
        }

        return true;
      }

      // Google OAuth handling
      if (account?.provider === 'google') {
        const googleProfile = profile as GoogleProfile;
        // [R1] Prevent account hijacking: Only allow verified Google emails
        if (!googleProfile.email_verified) {
          console.warn('[AUTH] Google login rejected: email not verified', {
            email: googleProfile.email,
          });
          return '/login?error=EmailNotVerified';
        }

        // T017-T018: Check if this is an account linking event (existing user)
        const existingUser = await db.user.findUnique({
          where: { email: googleProfile.email },
          include: { accounts: true },
        });

        if (existingUser) {
          const hasGoogleAccount = existingUser.accounts.some((acc) => acc.provider === 'google');
          if (!hasGoogleAccount) {
            // This is an account linking event - user had credentials, now adding Google
            console.info('[AUTH] Google account linked to existing user', {
              userId: existingUser.id,
              email: googleProfile.email,
              hadPassword: !!existingUser.password,
              provider: 'google',
            });
          } else {
            // Returning user with Google
            console.info('[AUTH] Google login successful (returning user)', {
              userId: existingUser.id,
              email: googleProfile.email,
              provider: 'google',
            });
          }
          // Update user's profile picture from Google if not already set
          if (!existingUser.image && googleProfile.picture) {
            await db.user.update({
              where: { id: existingUser.id },
              data: { image: googleProfile.picture },
            });
            console.info('[AUTH] Updated user profile picture from Google', {
              userId: existingUser.id,
            });
          }
        } else {
          // New user registration via Google
          console.info('[AUTH] Google login successful (new user)', {
            email: googleProfile.email,
            provider: 'google',
          });
        }
        return true;
      }
      return true;
    },
    /**
     * JWT callback - stores user ID and image in token (T022)
     */
    jwt({ token, user, profile }) {
      if (user) {
        token.sub = user.id;
        // Prioritize OAuth profile picture over database (in case DB hasn't been updated yet)
        const oauthPicture =
          (profile as GoogleProfile | undefined)?.picture ??
          (profile as GitHubProfile | undefined)?.avatar_url;
        token.picture = oauthPicture ?? user.image;
      }
      return token;
    },
    /**
     * Session callback - includes user image in session (T022)
     */
    session({ session, token }) {
      if (token && session.user) {
        session.user.id = token.sub ?? ''; // L2 fix: avoid non-null assertion
        // Include profile picture in session
        session.user.image = token.picture as string | undefined;
      }
      return session;
    },
  },
  pages: {
    signIn: '/login',
    error: '/login',
  },
  // Trust host only in development/testing (H1 security fix)
  trustHost: process.env.NODE_ENV !== 'production',
} satisfies NextAuthConfig;
