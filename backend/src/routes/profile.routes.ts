import { Router, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { AuthRequest, requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';

const router = Router();
router.use(requireAuth);

const optionalString = z
  .union([z.string(), z.null(), z.undefined()])
  .transform((v) => (typeof v === 'string' && v.trim() ? v.trim() : null));

const profileSchema = z.object({
  name: z.string().trim().min(2).max(100),
  headline: optionalString,
  bio: optionalString,
  location: optionalString,
  targetRole: optionalString,
  targetSalary: optionalString,
  portfolioUrl: optionalString,
  linkedinUrl: optionalString,
  githubUrl: optionalString,
});

const settingsSchema = z.object({
  themePreference: z.enum(['dark', 'light']).optional(),
  notificationsEnabled: z.boolean().optional(),
  emailRemindersEnabled: z.boolean().optional(),
  deadlineReminderDays: z.coerce.number().int().min(1).max(30).optional(),
});

const userSelect = {
  id: true,
  email: true,
  name: true,
  headline: true,
  bio: true,
  location: true,
  targetRole: true,
  targetSalary: true,
  portfolioUrl: true,
  linkedinUrl: true,
  githubUrl: true,
  themePreference: true,
  notificationsEnabled: true,
  emailRemindersEnabled: true,
  deadlineReminderDays: true,
  createdAt: true,
  updatedAt: true,
};

router.get(
  '/',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const user = await prisma.user.findUnique({
      where: { id: req.userId! },
      select: userSelect,
    });
    res.json({ user });
  })
);

router.put(
  '/',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const data = profileSchema.parse(req.body);
    const user = await prisma.user.update({
      where: { id: req.userId! },
      data,
      select: userSelect,
    });
    res.json({ user });
  })
);

router.put(
  '/settings',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const data = settingsSchema.parse(req.body);
    const user = await prisma.user.update({
      where: { id: req.userId! },
      data,
      select: userSelect,
    });
    res.json({ user });
  })
);

router.get(
  '/tags',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const tags = await prisma.tag.findMany({
      where: { userId: req.userId! },
      orderBy: { name: 'asc' },
    });
    res.json({ tags });
  })
);

export default router;
