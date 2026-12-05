import { InterviewMode, InterviewResult, InterviewRound } from '@prisma/client';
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

const interviewSchema = z.object({
  applicationId: z.string().min(1, 'Application is required'),
  companyName: optionalString,
  position: optionalString,
  round: z.nativeEnum(InterviewRound).default('HR'),
  interviewDate: z.string().min(1, 'Interview date is required').transform((s) => new Date(s)),
  interviewTime: optionalString,
  mode: z.nativeEnum(InterviewMode).default('ONLINE'),
  locationOrLink: optionalString,
  interviewer: optionalString,
  prepNotes: optionalString,
  questionsAsked: optionalString,
  feedback: optionalString,
  result: z.nativeEnum(InterviewResult).default('PENDING'),
});

router.get(
  '/',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.userId!;
    const filter = typeof req.query.filter === 'string' ? req.query.filter : 'all';
    const now = new Date();

    const interviews = await prisma.interview.findMany({
      where: {
        userId,
        ...(filter === 'upcoming' ? { interviewDate: { gte: now }, result: 'PENDING' } : {}),
        ...(filter === 'completed'
          ? { OR: [{ result: { not: 'PENDING' } }, { interviewDate: { lt: now } }] }
          : {}),
      },
      orderBy: { interviewDate: 'asc' },
      include: {
        application: {
          select: { id: true, companyName: true, jobTitle: true, status: true },
        },
      },
    });

    res.json({ interviews });
  })
);

router.post(
  '/',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.userId!;
    const data = interviewSchema.parse(req.body);

    const app = await prisma.application.findFirst({
      where: { id: data.applicationId, userId },
    });
    if (!app) {
      throw new AppError('Associated application not found', 404);
    }

    const interview = await prisma.$transaction(async (tx) => {
      const created = await tx.interview.create({
        data: {
          userId,
          applicationId: app.id,
          companyName: data.companyName || app.companyName,
          position: data.position || app.jobTitle,
          round: data.round,
          interviewDate: data.interviewDate,
          interviewTime: data.interviewTime,
          mode: data.mode,
          locationOrLink: data.locationOrLink,
          interviewer: data.interviewer,
          prepNotes: data.prepNotes,
          questionsAsked: data.questionsAsked,
          feedback: data.feedback,
          result: data.result,
        },
        include: {
          application: { select: { id: true, companyName: true, jobTitle: true, status: true } },
        },
      });

      // Automatically sync to Calendar Events
      await tx.event.create({
        data: {
          userId,
          applicationId: app.id,
          title: `${created.round} Interview: ${created.companyName}`,
          description: `${created.position}${created.interviewer ? ` with ${created.interviewer}` : ''}`,
          eventType: 'INTERVIEW',
          startDate: created.interviewDate,
          location: created.locationOrLink,
          color: '#06b6d4',
        },
      });

      return created;
    });

    res.status(201).json({ interview });
  })
);

router.put(
  '/:id',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.userId!;
    const id = String(req.params.id);
    const existing = await prisma.interview.findFirst({ where: { id, userId } });
    if (!existing) {
      throw new AppError('Interview not found', 404);
    }

    const data = interviewSchema.parse(req.body);
    const app = await prisma.application.findFirst({
      where: { id: data.applicationId, userId },
    });
    if (!app) {
      throw new AppError('Associated application not found', 404);
    }

    const interview = await prisma.interview.update({
      where: { id: existing.id },
      data: {
        applicationId: app.id,
        companyName: data.companyName || app.companyName,
        position: data.position || app.jobTitle,
        round: data.round,
        interviewDate: data.interviewDate,
        interviewTime: data.interviewTime,
        mode: data.mode,
        locationOrLink: data.locationOrLink,
        interviewer: data.interviewer,
        prepNotes: data.prepNotes,
        questionsAsked: data.questionsAsked,
        feedback: data.feedback,
        result: data.result,
      },
      include: {
        application: { select: { id: true, companyName: true, jobTitle: true, status: true } },
      },
    });

    res.json({ interview });
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.userId!;
    const id = String(req.params.id);
    const existing = await prisma.interview.findFirst({ where: { id, userId } });
    if (!existing) {
      throw new AppError('Interview not found', 404);
    }
    await prisma.interview.delete({ where: { id: existing.id } });
    res.json({ message: 'Interview deleted successfully' });
  })
);

export default router;
