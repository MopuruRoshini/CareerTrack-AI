import { NotificationCategory } from '@prisma/client';
import { prisma } from '../config/prisma.js';

export async function createNotificationIfAllowed(params: {
  userId: string;
  title: string;
  message: string;
  category: NotificationCategory;
  actionUrl?: string;
  reminderId?: string;
}) {
  const user = await prisma.user.findUnique({
    where: { id: params.userId },
    select: { notificationsEnabled: true },
  });

  if (!user?.notificationsEnabled) {
    return null;
  }

  return prisma.notification.create({
    data: {
      userId: params.userId,
      title: params.title,
      message: params.message,
      category: params.category,
      actionUrl: params.actionUrl,
      reminderId: params.reminderId,
    },
  });
}

export async function syncDueRemindersForUser(userId: string): Promise<number> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { notificationsEnabled: true, deadlineReminderDays: true },
  });

  if (!user?.notificationsEnabled) {
    return 0;
  }

  const now = new Date();
  let createdCount = 0;

  // 1. Trigger due unsent Reminder records
  const dueReminders = await prisma.reminder.findMany({
    where: {
      userId,
      isSent: false,
      isDismissed: false,
      remindAt: { lte: now },
    },
  });

  for (const reminder of dueReminders) {
    await prisma.$transaction([
      prisma.notification.create({
        data: {
          userId,
          reminderId: reminder.id,
          title: reminder.title,
          message: reminder.message || `Reminder: ${reminder.title}`,
          category:
            reminder.reminderType === 'CUSTOM'
              ? 'SYSTEM'
              : (reminder.reminderType as NotificationCategory),
          actionUrl: reminder.applicationId
            ? `/applications/${reminder.applicationId}`
            : '/notifications',
        },
      }),
      prisma.reminder.update({
        where: { id: reminder.id },
        data: { isSent: true },
      }),
    ]);
    createdCount += 1;
  }

  // 2. Check upcoming application deadlines within user's deadlineReminderDays window
  const windowEnd = new Date(
    now.getTime() + Math.max(1, user.deadlineReminderDays) * 24 * 60 * 60 * 1000
  );
  const upcomingDeadlines = await prisma.application.findMany({
    where: {
      userId,
      deadline: { gte: now, lte: windowEnd },
      status: { in: ['WISHLIST', 'PREPARING', 'APPLIED', 'ASSESSMENT', 'SHORTLISTED'] },
    },
    select: { id: true, companyName: true, jobTitle: true, deadline: true },
  });

  for (const app of upcomingDeadlines) {
    const actionUrl = `/applications/${app.id}`;
    const existing = await prisma.notification.findFirst({
      where: {
        userId,
        category: 'DEADLINE',
        actionUrl,
        createdAt: { gte: new Date(now.getTime() - 24 * 60 * 60 * 1000) },
      },
    });
    if (!existing && app.deadline) {
      await prisma.notification.create({
        data: {
          userId,
          title: `Upcoming Deadline: ${app.companyName}`,
          message: `${app.jobTitle} deadline is on ${app.deadline.toISOString().slice(0, 10)}.`,
          category: 'DEADLINE',
          actionUrl,
        },
      });
      createdCount += 1;
    }
  }

  return createdCount;
}
