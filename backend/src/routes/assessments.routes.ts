import { AssessmentStatus } from '@prisma/client';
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

const assessmentSchema = z.object({
  applicationId: z.string().min(1, 'Application is required'),
  title: z.string().trim().min(1, 'Title is required').max(150),
  platform: optionalString,
  assessmentType: z.string().trim().min(1).max(60).default('CODING'),
  dueDate: z.string().min(1, 'Due date is required').transform((s) => new Date(s)),
  durationMinutes: z.coerce.number().int().positive().nullable().optional(),
  submissionUrl: optionalString,
  score: optionalString,
  status: z.nativeEnum(AssessmentStatus).default('PENDING'),
  notes: optionalString,
});

router.get(
  '/',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.userId!;
    const assessments = await prisma.assessment.findMany({
      where: { userId },
      orderBy: { dueDate: 'asc' },
      include: {
        application: {
          select: { id: true, companyName: true, jobTitle: true, status: true },
        },
      },
    });
    res.json({ assessments });
  })
);

router.post(
  '/',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.userId!;
    const data = assessmentSchema.parse(req.body);

    const app = await prisma.application.findFirst({ where: { id: data.applicationId, userId } });
    if (!app) {
      throw new AppError('Associated application not found', 404);
    }

    const assessment = await prisma.$transaction(async (tx) => {
      const created = await tx.assessment.create({
        data: {
          userId,
          applicationId: app.id,
          title: data.title,
          platform: data.platform,
          assessmentType: data.assessmentType,
          dueDate: data.dueDate,
          durationMinutes: data.durationMinutes ?? null,
          submissionUrl: data.submissionUrl,
          score: data.score,
          status: data.status,
          notes: data.notes,
        },
        include: {
          application: { select: { id: true, companyName: true, jobTitle: true, status: true } },
        },
      });

      await tx.event.create({
        data: {
          userId,
          applicationId: app.id,
          title: `Assessment Due: ${created.title} (${app.companyName})`,
          description: created.platform ? `Platform: ${created.platform}` : undefined,
          eventType: 'ASSESSMENT',
          startDate: created.dueDate,
          color: '#a855f7',
        },
      });

      return created;
    });

    res.status(201).json({ assessment });
  })
);

router.put(
  '/:id',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.userId!;
    const id = String(req.params.id);
    const existing = await prisma.assessment.findFirst({ where: { id, userId } });
    if (!existing) {
      throw new AppError('Assessment not found', 404);
    }

    const data = assessmentSchema.parse(req.body);
    const app = await prisma.application.findFirst({ where: { id: data.applicationId, userId } });
    if (!app) {
      throw new AppError('Associated application not found', 404);
    }

    const assessment = await prisma.assessment.update({
      where: { id: existing.id },
      data: {
        applicationId: app.id,
        title: data.title,
        platform: data.platform,
        assessmentType: data.assessmentType,
        dueDate: data.dueDate,
        durationMinutes: data.durationMinutes ?? null,
        submissionUrl: data.submissionUrl,
        score: data.score,
        status: data.status,
        notes: data.notes,
      },
      include: {
        application: { select: { id: true, companyName: true, jobTitle: true, status: true } },
      },
    });

    res.json({ assessment });
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.userId!;
    const id = String(req.params.id);
    const existing = await prisma.assessment.findFirst({ where: { id, userId } });
    if (!existing) {
      throw new AppError('Assessment not found', 404);
    }
    await prisma.assessment.delete({ where: { id: existing.id } });
    res.json({ message: 'Assessment deleted successfully' });
  })
);

export default router;
