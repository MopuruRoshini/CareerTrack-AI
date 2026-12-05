import { GoalStatus } from '@prisma/client';
import { Router, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { AuthRequest, requireAuth } from '../middleware/auth.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';
import { createNotificationIfAllowed } from '../utils/notifications.js';

const router = Router();
router.use(requireAuth);

const goalSchema = z.object({
  title: z.string().trim().min(1, 'Goal title is required').max(150),
  description: z.string().trim().max(1000).optional().nullable(),
  category: z.string().trim().min(1).max(60).default('APPLICATIONS'),
  targetValue: z.coerce.number().int().min(1, 'Target must be at least 1'),
  currentValue: z.coerce.number().int().min(0).default(0),
  unit: z.string().trim().min(1).max(40).default('items'),
  deadline: z
    .union([z.string(), z.null(), z.undefined()])
    .transform((s) => (s ? new Date(s) : null)),
  status: z.nativeEnum(GoalStatus).optional(),
});

router.get(
  '/',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.userId!;
    const goals = await prisma.careerGoal.findMany({
      where: { userId },
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
      include: { _count: { select: { tasks: true } } },
    });
    res.json({ goals });
  })
);

router.post(
  '/',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.userId!;
    const data = goalSchema.parse(req.body);
    const derivedStatus: GoalStatus =
      data.status ?? (data.currentValue >= data.targetValue ? 'COMPLETED' : 'ACTIVE');

    const goal = await prisma.careerGoal.create({
      data: {
        userId,
        title: data.title,
        description: data.description ?? null,
        category: data.category,
        targetValue: data.targetValue,
        currentValue: data.currentValue,
        unit: data.unit,
        deadline: data.deadline,
        status: derivedStatus,
      },
    });

    res.status(201).json({ goal });
  })
);

router.put(
  '/:id',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.userId!;
    const id = String(req.params.id);
    const existing = await prisma.careerGoal.findFirst({ where: { id, userId } });
    if (!existing) throw new AppError('Goal not found', 404);

    const data = goalSchema.parse(req.body);
    const derivedStatus: GoalStatus =
      data.status ?? (data.currentValue >= data.targetValue ? 'COMPLETED' : 'ACTIVE');

    const goal = await prisma.careerGoal.update({
      where: { id: existing.id },
      data: {
        title: data.title,
        description: data.description ?? null,
        category: data.category,
        targetValue: data.targetValue,
        currentValue: data.currentValue,
        unit: data.unit,
        deadline: data.deadline,
        status: derivedStatus,
      },
    });

    if (existing.status !== 'COMPLETED' && goal.status === 'COMPLETED') {
      await createNotificationIfAllowed({
        userId,
        title: 'Career Goal Completed!',
        message: `You achieved your goal: "${goal.title}" (${goal.currentValue}/${goal.targetValue} ${goal.unit}).`,
        category: 'GOAL',
        actionUrl: '/goals',
      });
    }

    res.json({ goal });
  })
);

router.patch(
  '/:id/progress',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.userId!;
    const id = String(req.params.id);
    const { delta, currentValue } = z
      .object({
        delta: z.coerce.number().int().optional(),
        currentValue: z.coerce.number().int().min(0).optional(),
      })
      .parse(req.body);

    const existing = await prisma.careerGoal.findFirst({ where: { id, userId } });
    if (!existing) throw new AppError('Goal not found', 404);

    const nextValue = Math.max(
      0,
      currentValue !== undefined ? currentValue : existing.currentValue + (delta ?? 1)
    );
    const nextStatus: GoalStatus =
      nextValue >= existing.targetValue ? 'COMPLETED' : 'ACTIVE';

    const goal = await prisma.careerGoal.update({
      where: { id: existing.id },
      data: { currentValue: nextValue, status: nextStatus },
    });

    if (existing.status !== 'COMPLETED' && goal.status === 'COMPLETED') {
      await createNotificationIfAllowed({
        userId,
        title: 'Career Goal Completed!',
        message: `You achieved your goal: "${goal.title}" (${goal.currentValue}/${goal.targetValue} ${goal.unit}).`,
        category: 'GOAL',
        actionUrl: '/goals',
      });
    }

    res.json({ goal });
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.userId!;
    const id = String(req.params.id);
    const existing = await prisma.careerGoal.findFirst({ where: { id, userId } });
    if (!existing) throw new AppError('Goal not found', 404);
    await prisma.careerGoal.delete({ where: { id: existing.id } });
    res.json({ message: 'Goal deleted successfully' });
  })
);

export default router;
