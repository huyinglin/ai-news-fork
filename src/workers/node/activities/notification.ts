/**
 * Notification Activities
 * T097: sendNotifications activity
 * T099: createSiteNotification activity
 */

import { db } from '~/server/db';
import { NotificationStatus, NotificationType } from '../../../../generated/prisma';

export interface NotificationInput {
  userId: string;
  reportId: string;
  repoName: string;
  notifyPref: string;
  email: string | null;
}

/**
 * T097: Send notifications based on user preferences
 */
export async function sendNotifications(input: NotificationInput): Promise<void> {
  const { userId, reportId, notifyPref } = input;

  // Get report details
  const report = await db.report.findUnique({
    where: { id: reportId },
    select: {
      title: true,
      summary: true,
    },
  });

  if (!report) {
    throw new Error(`Report not found: ${reportId}`);
  }

  const promises: Promise<void>[] = [];

  // Create site notification
  if (notifyPref === 'SITE_ONLY' || notifyPref === 'BOTH') {
    promises.push(
      createSiteNotification({
        userId,
        reportId,
      })
    );
  }

  // TODO: 邮件发送暂时禁用，待 SMTP 配置问题解决后启用
  // Send email notification (only if email is available)
  // if ((notifyPref === 'EMAIL_ONLY' || notifyPref === 'BOTH') && email) {
  //   promises.push(
  //     sendEmail({
  //       to: email,
  //       subject: `GitHub Sentinel: ${report.title}`,
  //       html: generateEmailHtml({
  //         repoName,
  //         title: report.title,
  //         summary: report.summary ?? '',
  //         reportId,
  //       }),
  //     })
  //   );
  // }

  await Promise.all(promises);
}

/**
 * T099: Create a site notification
 * The Notification model links to a Report which contains title/summary
 */
export async function createSiteNotification(input: {
  userId: string;
  reportId: string;
}): Promise<void> {
  await db.notification.create({
    data: {
      userId: input.userId,
      reportId: input.reportId,
      type: NotificationType.SITE,
      status: NotificationStatus.SENT,
      sentAt: new Date(),
    },
  });
}
