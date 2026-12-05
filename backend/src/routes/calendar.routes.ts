import { EventType, Priority, ReminderType } from '@prisma/client';
import { Router, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { AuthRequest, requireAuth } from '../middleware/auth.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';

const router = Router();
router.use(requireAuth);

const optionalString = z
  .union([z.string(), z.null(), z.undefined()])
  .transform((v) => (typeof v === 'string' && v.trim() ? v.trim() : null));

const eventSchema = z.object({
  applicationId: optionalString,
  title: z.string().trim().min(1, 'Title is required').max(150),
  description: optionalString,
  eventType: z.nativeEnum(EventType).default('OTHER'),
  startDate: z.string().min(1, 'Start date is required').transform((s) => new Date(s)),
  endDate: z
    .union([z.string(), z.null(), z.undefined()])
    .transform((s) => (s ? new Date(s) : null)),
  allDay: z.boolean().default(false),
  location: optionalString,
  color: optionalString,
  completed: z.boolean().default(false),
});

const taskSchema = z.object({
  applicationId: optionalString,
  goalId: optionalString,
  title: z.string().trim().min(1, 'Task title is required').max(150),
  description: optionalString,
  dueDate: z
    .union([z.string(), z.null(), z.undefined()])
    .transform((s) => (s ? new Date(s) : null)),
  priority: z.nativeEnum(Priority).default('MEDIUM'),
  completed: z.boolean().default(false),
});

const reminderSchema = z.object({
  applicationId: optionalString,
  eventId: optionalString,
  title: z.string().trim().min(1, 'Reminder title is required').max(150),
  message: optionalString,
  remindAt: z.string().min(1, 'Reminder date/time is required').transform((s) => new Date(s)),
  reminderType: z.nativeEnum(ReminderType).default('CUSTOM'),
});

// Events
router.get(
  '/events',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.userId!;
    const [events, interviews, assessments, deadlines] = await Promise.all([
      prisma.event.findMany({
        where: { userId },
        orderBy: { startDate: 'asc' },
        include: { application: { select: { id: true, companyName: true, jobTitle: true } } },
      }),
      prisma.interview.findMany({
        where: { userId },
        select: {
          id: true,
          companyName: true,
          position: true,
          round: true,
          interviewDate: true,
          interviewTime: true,
          locationOrLink: true,
          applicationId: true,
        },
      }),
      prisma.assessment.findMany({
        where: { userId },
        include: { application: { select: { id: true, companyName: true, jobTitle: true } } },
      }),
      prisma.application.findMany({
        where: { userId, deadline: { not: null } },
        select: { id: true, companyName: true, jobTitle: true, deadline: true, status: true },
      }),
    ]);

    res.json({ events, interviews, assessments, deadlines });
  })
);

router.post(
  '/events',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.userId!;
    const data = eventSchema.parse(req.body);
    if (data.applicationId) {
      const app = await prisma.application.findFirst({ where: { id: data.applicationId, userId } });
      if (!app) throw new AppError('Application not found', 404);
    }
    const event = await prisma.event.create({
      data: { userId, ...data },
    });
    res.status(201).json({ event });
  })
);

router.put(
  '/events/:id',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.userId!;
    const id = String(req.params.id);
    const existing = await prisma.event.findFirst({ where: { id, userId } });
    if (!existing) throw new AppError('Event not found', 404);
    const data = eventSchema.parse(req.body);
    const event = await prisma.event.update({
      where: { id: existing.id },
      data,
    });
    res.json({ event });
  })
);

router.delete(
  '/events/:id',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.userId!;
    const id = String(req.params.id);
    const existing = await prisma.event.findFirst({ where: { id, userId } });
    if (!existing) throw new AppError('Event not found', 404);
    await prisma.event.delete({ where: { id: existing.id } });
    res.json({ message: 'Event deleted successfully' });
  })
);

// Tasks
router.get(
  '/tasks',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.userId!;
    const tasks = await prisma.careerTask.findMany({
      where: { userId },
      orderBy: [{ completed: 'asc' }, { dueDate: 'asc' }, { createdAt: 'desc' }],
      include: {
        application: { select: { id: true, companyName: true, jobTitle: true } },
        goal: { select: { id: true, title: true } },
      },
    });
    res.json({ tasks });
  })
);

router.post(
  '/tasks',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.userId!;
    const data = taskSchema.parse(req.body);
    const task = await prisma.careerTask.create({
      data: {
        userId,
        ...data,
        completedAt: data.completed ? new Date() : null,
      },
    });
    res.status(201).json({ task });
  })
);

router.patch(
  '/tasks/:id/toggle',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.userId!;
    const id = String(req.params.id);
    const existing = await prisma.careerTask.findFirst({ where: { id, userId } });
    if (!existing) throw new AppError('Task not found', 404);
    const nextCompleted = !existing.completed;
    const task = await prisma.careerTask.update({
      where: { id: existing.id },
      data: {
        completed: nextCompleted,
        completedAt: nextCompleted ? new Date() : null,
      },
    });
    res.json({ task });
  })
);

router.delete(
  '/tasks/:id',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.userId!;
    const id = String(req.params.id);
    const existing = await prisma.careerTask.findFirst({ where: { id, userId } });
    if (!existing) throw new AppError('Task not found', 404);
    await prisma.careerTask.delete({ where: { id: existing.id } });
    res.json({ message: 'Task deleted successfully' });
  })
);

// Reminders
router.get(
  '/reminders',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.userId!;
    const reminders = await prisma.reminder.findMany({
      where: { userId, isDismissed: false },
      orderBy: { remindAt: 'asc' },
      include: { application: { select: { id: true, companyName: true, jobTitle: true } } },
    });
    res.json({ reminders });
  })
);

router.post(
  '/reminders',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.userId!;
    const data = reminderSchema.parse(req.body);
    const reminder = await prisma.reminder.create({
      data: { userId, ...data },
    });
    res.status(201).json({ reminder });
  })
);

router.delete(
  '/reminders/:id',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.userId!;
    const id = String(req.params.id);
    const existing = await prisma.reminder.findFirst({ where: { id, userId } });
    if (!existing) throw new AppError('Reminder not found', 404);
    await prisma.reminder.delete({ where: { id: existing.id } });
    res.json({ message: 'Reminder deleted successfully' });
  })
);

export default router;
