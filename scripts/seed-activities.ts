import { PrismaClient } from '../generated/prisma';

const db = new PrismaClient();

async function main() {
  const now = new Date();
  
  await db.dashboardActivity.createMany({
    data: [
      {
        type: 'HN_FETCH',
        status: 'SUCCESS',
        title: '抓取了 30 篇 Hacker News 热点',
        summary: '成功获取并排名了 30 篇技术热点文章',
        itemCount: 30,
        contentType: 'hacker_news',
        completedAt: now,
        triggeredBy: 'test',
      },
      {
        type: 'ARXIV_FETCH',
        status: 'SUCCESS',
        title: '抓取了 15 篇 arXiv 论文',
        summary: '成功获取并处理了 15 篇 AI/ML 领域论文',
        itemCount: 15,
        contentType: 'arxiv',
        completedAt: new Date(now.getTime() - 10 * 60 * 1000),
        triggeredBy: 'test',
      },
      {
        type: 'TRENDING_FETCH',
        status: 'SUCCESS',
        title: '获取了 25 个热门仓库',
        summary: '成功获取 25 个仓库和 10 位开发者（daily）',
        itemCount: 35,
        contentType: 'trending',
        completedAt: new Date(now.getTime() - 30 * 60 * 1000),
        triggeredBy: 'test',
      },
      {
        type: 'RSS_SYNC',
        status: 'SUCCESS',
        title: '同步了 8 篇 RSS 文章',
        summary: '成功同步 TechCrunch RSS',
        itemCount: 8,
        contentType: 'rss',
        completedAt: new Date(now.getTime() - 60 * 60 * 1000),
        triggeredBy: 'test',
      },
      {
        type: 'YOUTUBE_PROCESS',
        status: 'SUCCESS',
        title: '处理了 3 个 YouTube 视频',
        summary: '完成视频转录和热点提取',
        itemCount: 3,
        contentType: 'youtube',
        completedAt: new Date(now.getTime() - 2 * 60 * 60 * 1000),
        triggeredBy: 'test',
      },
      {
        type: 'HN_FETCH',
        status: 'FAILED',
        title: 'Hacker News 抓取失败',
        summary: '网络连接超时',
        itemCount: 0,
        contentType: 'hacker_news',
        errorMessage: 'Connection timeout after 30s',
        completedAt: new Date(now.getTime() - 3 * 60 * 60 * 1000),
        triggeredBy: 'test',
      },
    ],
    skipDuplicates: true,
  });

  console.log('Test activities created!');
  
  const count = await db.dashboardActivity.count();
  console.log(`Total activities: ${count}`);
}

main()
  .catch(console.error)
  .finally(() => db.$disconnect());
