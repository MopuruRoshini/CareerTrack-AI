import { Router, Response } from 'express';
import { prisma } from '../config/prisma.js';
import { AuthRequest, requireAuth } from '../middleware/auth.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';
import { syncDueRemindersForUser } from '../utils/notifications.js';

const router = Router();
router.use(requireAuth);

router.get(
  '/',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.userId!;
    await syncDueRemindersForUser(userId);

    const [notifications, unreadCount, user] = await Promise.all([
      prisma.notification.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      prisma.notification.count({
        where: { userId, isRead: false },
      }),
      prisma.user.findUnique({
        where: { id: userId },
        select: { notificationsEnabled: true },
      }),
    ]);

    res.json({
      notifications,
      unreadCount,
      notificationsEnabled: user?.notificationsEnabled ?? false,
    });
  })
);

router.patch(
  '/:id/read',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.userId!;
    const id = String(req.params.id);
    const existing = await prisma.notification.findFirst({ where: { id, userId } });
    if (!existing) throw new AppError('Notification not found', 404);

    const notification = await prisma.notification.update({
      where: { id: existing.id },
      data: { isRead: true },
    });
    res.json({ notification });
  })
);

router.patch(
  '/read-all',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.userId!;
    await prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true },
    });
    res.json({ message: 'All notifications marked as read' });
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.userId!;
    const id = String(req.params.id);
    const existing = await prisma.notification.findFirst({ where: { id, userId } });
    if (!existing) throw new AppError('Notification not found', 404);
    await prisma.notification.delete({ where: { id: existing.id } });
    res.json({ message: 'Notification deleted' });
  })
);

export default router;
