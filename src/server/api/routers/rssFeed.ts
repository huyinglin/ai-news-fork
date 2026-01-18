/**
 * RSS Feed Router
 * Feature: RSS Feed List Page
 *
 * Provides endpoints for fetching RSS feeds and items
 */

import { z } from 'zod';
import { createTRPCRouter, protectedProcedure } from '~/server/api/trpc';

export const rssFeedRouter = createTRPCRouter({
  /**
   * Get all RSS feeds (from SubscriptionSource)
   */
  getFeeds: protectedProcedure.query(async ({ ctx }) => {
    const feeds = await ctx.db.subscriptionSource.findMany({
      where: {
        type: 'RSS_FEED',
        status: 'ACTIVE',
      },
      select: {
        id: true,
        name: true,
        sourceUrl: true,
        iconUrl: true,
        lastSyncAt: true,
      },
      orderBy: {
        name: 'asc',
      },
    });

    // Get item counts for each feed
    const feedsWithCounts = await Promise.all(
      feeds.map(async (feed) => {
        // Find the RssFeed record linked to this source
        const rssFeed = await ctx.db.rssFeed.findFirst({
          where: { sourceId: feed.id },
          select: {
            id: true,
            _count: {
              select: { items: true },
            },
          },
        });

        return {
          ...feed,
          itemCount: rssFeed?._count.items ?? 0,
        };
      })
    );

    return feedsWithCounts;
  }),

  /**
   * List RSS items with pagination and optional feed filter
   */
  listItems: protectedProcedure
    .input(
      z.object({
        feedId: z.string().optional(), // SubscriptionSource ID
        pageSize: z.number().min(1).max(100).default(20),
        cursor: z.string().optional(),
      })
    )
    .query(async ({ ctx, input }) => {
      const { feedId, pageSize, cursor } = input;

      // Build where clause
      const whereClause: {
        feed?: { sourceId: string };
        id?: { lt: string };
      } = {};

      if (feedId) {
        whereClause.feed = { sourceId: feedId };
      }

      if (cursor) {
        whereClause.id = { lt: cursor };
      }

      const items = await ctx.db.rssFeedItem.findMany({
        where: whereClause,
        select: {
          id: true,
          title: true,
          titleCn: true,
          link: true,
          summaryCn: true,
          pubDate: true,
          author: true,
          categories: true,
          fetchedAt: true,
          feed: {
            select: {
              id: true,
              feedTitle: true,
              sourceId: true,
              source: {
                select: {
                  id: true,
                  name: true,
                  iconUrl: true,
                },
              },
            },
          },
        },
        orderBy: [{ pubDate: 'desc' }, { fetchedAt: 'desc' }],
        take: pageSize + 1,
      });

      let nextCursor: string | undefined;
      if (items.length > pageSize) {
        const nextItem = items.pop();
        nextCursor = nextItem?.id;
      }

      return {
        items,
        nextCursor,
      };
    }),

  /**
   * Get RSS stats
   */
  getStats: protectedProcedure.query(async ({ ctx }) => {
    const totalFeeds = await ctx.db.subscriptionSource.count({
      where: { type: 'RSS_FEED' },
    });

    const totalItems = await ctx.db.rssFeedItem.count();

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const todayItems = await ctx.db.rssFeedItem.count({
      where: {
        fetchedAt: { gte: todayStart },
      },
    });

    const latestItem = await ctx.db.rssFeedItem.findFirst({
      orderBy: { fetchedAt: 'desc' },
      select: { fetchedAt: true },
    });

    return {
      totalFeeds,
      totalItems,
      todayItems,
      lastFetchedAt: latestItem?.fetchedAt ?? null,
    };
  }),

  /**
   * Get single RSS item detail
   */
  getItem: protectedProcedure.input(z.object({ id: z.string() })).query(async ({ ctx, input }) => {
    const item = await ctx.db.rssFeedItem.findUnique({
      where: { id: input.id },
      include: {
        feed: {
          include: {
            source: {
              select: {
                id: true,
                name: true,
                iconUrl: true,
              },
            },
          },
        },
      },
    });

    if (!item) {
      throw new Error('RSS item not found');
    }

    return item;
  }),
});
