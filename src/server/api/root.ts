import { activityRouter } from '~/server/api/routers/activity';
import { arxivRouter } from '~/server/api/routers/arxiv';
import { authRouter } from '~/server/api/routers/auth';
import { dashboardRouter } from '~/server/api/routers/dashboard';
import { hackerNewsRouter } from '~/server/api/routers/hackerNews';
import { notificationRouter } from '~/server/api/routers/notification';
import { postRouter } from '~/server/api/routers/post';
import { reportRouter } from '~/server/api/routers/report';
import { rssFeedRouter } from '~/server/api/routers/rssFeed';
import { searchRouter } from '~/server/api/routers/search';
import { smsAuthRouter } from '~/server/api/routers/sms-auth';
import { subscriptionRouter } from '~/server/api/routers/subscription';
import { subscriptionSourceRouter } from '~/server/api/routers/subscriptionSource';
import { trendingRouter } from '~/server/api/routers/trending';
import { twitterRouter } from '~/server/api/routers/twitter';
import { youtubeRouter } from '~/server/api/routers/youtube';
import { createCallerFactory, createTRPCRouter } from '~/server/api/trpc';

/**
 * This is the primary router for your server.
 *
 * All routers added in /api/routers should be manually added here.
 */
export const appRouter = createTRPCRouter({
  activity: activityRouter,
  arxiv: arxivRouter,
  auth: authRouter,
  dashboard: dashboardRouter,
  hackerNews: hackerNewsRouter,
  post: postRouter,
  rssFeed: rssFeedRouter,
  subscription: subscriptionRouter,
  subscriptionSource: subscriptionSourceRouter,
  report: reportRouter,
  search: searchRouter,
  notification: notificationRouter,
  smsAuth: smsAuthRouter,
  trending: trendingRouter,
  twitter: twitterRouter,
  youtube: youtubeRouter,
});

// export type definition of API
export type AppRouter = typeof appRouter;

/**
 * Create a server-side caller for the tRPC API.
 * @example
 * const trpc = createCaller(createContext);
 * const res = await trpc.post.all();
 *       ^? Post[]
 */
export const createCaller = createCallerFactory(appRouter);
