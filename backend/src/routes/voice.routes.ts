import { Router, Response } from 'express';
import { z } from 'zod';
import {
  ApplicationStatus,
  JobType,
  Priority,
  Prisma,
  ReminderType,
  VoiceMessageRole,
} from '@prisma/client';
import { getGeminiConfig } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { AuthRequest, requireAuth } from '../middleware/auth.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';
import { getResolvedWorkingModel } from '../services/geminiService.js';
import {
  gatherUserCareerContext,
  generateVoiceAssistantReply,
  SuggestedVoiceAction,
} from '../services/voiceAssistantService.js';

const router = Router();
router.use(requireAuth);

router.get(
  '/status',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { apiKey, model } = getGeminiConfig();
    const { snapshotSummary } = await gatherUserCareerContext(req.userId!);
    res.json({
      configured: Boolean(apiKey),
      model: getResolvedWorkingModel() || model,
      contextSnapshot: snapshotSummary,
    });
  })
);

router.get(
  '/conversations',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const conversations = await prisma.voiceConversation.findMany({
      where: { userId: req.userId! },
      orderBy: { updatedAt: 'desc' },
      include: {
        _count: { select: { messages: true } },
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { content: true, createdAt: true, role: true },
        },
      },
    });
    res.json({ conversations });
  })
);

router.get(
  '/conversations/:id',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const conversation = await prisma.voiceConversation.findFirst({
      where: { id: String(req.params.id), userId: req.userId! },
      include: {
        messages: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!conversation) throw new AppError('Voice conversation not found', 404);
    res.json({ conversation });
  })
);

router.post(
  '/ask',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { conversationId, transcript, inputMode } = z
      .object({
        conversationId: z.string().optional(),
        transcript: z.string().trim().min(1, 'Please speak or enter a question').max(4000),
        inputMode: z.enum(['VOICE', 'TEXT']).optional().default('VOICE'),
      })
      .parse(req.body);

    let conversation = conversationId
      ? await prisma.voiceConversation.findFirst({
          where: { id: conversationId, userId: req.userId! },
          include: { messages: { orderBy: { createdAt: 'desc' }, take: 6 } },
        })
      : null;

    if (conversationId && !conversation) {
      throw new AppError('Voice conversation not found', 404);
    }

    if (!conversation) {
      const autoTitle = transcript.slice(0, 60) + (transcript.length > 60 ? '...' : '');
      conversation = await prisma.voiceConversation.create({
        data: {
          userId: req.userId!,
          title: autoTitle,
        },
        include: { messages: true },
      });
    }

    const userMessage = await prisma.voiceMessage.create({
      data: {
        conversationId: conversation.id,
        userId: req.userId!,
        role: VoiceMessageRole.USER,
        content: transcript,
        inputMode,
      },
    });

    const recentMessages = [...(conversation.messages || [])]
      .reverse()
      .map((m) => ({ role: m.role, content: m.content }));

    const reply = await generateVoiceAssistantReply({
      userId: req.userId!,
      transcript,
      recentMessages,
    });

    const assistantMessage = await prisma.voiceMessage.create({
      data: {
        conversationId: conversation.id,
        userId: req.userId!,
        role: VoiceMessageRole.ASSISTANT,
        content: reply.spokenReply,
        inputMode,
        modelUsed: reply.modelUsed,
        toolsUsed: reply.toolsUsed,
        suggestedAction: reply.suggestedAction
          ? (reply.suggestedAction as unknown as Prisma.InputJsonValue)
          : Prisma.JsonNull,
      },
    });

    await prisma.voiceConversation.update({
      where: { id: conversation.id },
      data: { updatedAt: new Date() },
    });

    res.status(201).json({
      conversation: { id: conversation.id, title: conversation.title },
      userMessage,
      assistantMessage,
      contextSnapshot: reply.snapshotSummary,
    });
  })
);

router.post(
  '/actions/confirm',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { messageId, decision } = z
      .object({
        messageId: z.string().min(1),
        decision: z.enum(['CONFIRM', 'DISMISS']),
      })
      .parse(req.body);

    const message = await prisma.voiceMessage.findFirst({
      where: { id: messageId, userId: req.userId! },
    });
    if (!message) throw new AppError('Assistant message not found', 404);

    const action = message.suggestedAction as unknown as SuggestedVoiceAction | null;
    if (!action || !action.type) {
      throw new AppError('This message has no pending action to confirm.', 400);
    }

    if (action.status !== 'PENDING_CONFIRMATION') {
      return res.json({ message, alreadyProcessed: true });
    }

    if (decision === 'DISMISS') {
      const updated = await prisma.voiceMessage.update({
        where: { id: message.id },
        data: {
          suggestedAction: { ...action, status: 'DISMISSED' } as unknown as Prisma.InputJsonValue,
        },
      });
      return res.json({ message: updated, createdRecord: null });
    }

    // Explicit CONFIRM -> execute only allowed draft/reminder/goal actions cleanly
    let createdRecord: unknown = null;
    const p = action.payload || {};

    if (action.type === 'CREATE_REMINDER') {
      const title = String(p.title || action.label || 'CareerTrack Reminder').slice(0, 140);
      const rawDate = p.remindAt ? new Date(String(p.remindAt)) : new Date(Date.now() + 24 * 60 * 60 * 1000);
      const remindAt = Number.isNaN(rawDate.getTime())
        ? new Date(Date.now() + 24 * 60 * 60 * 1000)
        : rawDate;
      createdRecord = await prisma.reminder.create({
        data: {
          userId: req.userId!,
          title,
          message: String(p.message || action.summary || title),
          remindAt,
          reminderType: ReminderType.CUSTOM,
        },
      });
    } else if (action.type === 'CREATE_GOAL') {
      createdRecord = await prisma.careerGoal.create({
        data: {
          userId: req.userId!,
          title: String(p.title || action.label || 'Career Goal').slice(0, 140),
          description: p.description ? String(p.description) : action.summary,
          category: String(p.category || 'PREPARATION'),
          targetValue: Math.max(1, Number(p.targetValue) || 1),
          unit: String(p.unit || 'items'),
        },
      });
    } else if (action.type === 'PREPARE_APPLICATION') {
      const companyName = String(p.companyName || 'Draft Company').slice(0, 120);
      const jobTitle = String(p.jobTitle || 'Draft Role').slice(0, 120);
      createdRecord = await prisma.application.create({
        data: {
          userId: req.userId!,
          companyName,
          jobTitle,
          jobType: p.jobType === 'INTERNSHIP' ? JobType.INTERNSHIP : JobType.FULL_TIME,
          status: ApplicationStatus.PREPARING,
          priority: Priority.MEDIUM,
          notes: `Prepared draft via AI Voice Assistant (${new Date().toLocaleDateString()}). Review before applying.`,
          statusHistory: {
            create: {
              userId: req.userId!,
              toStatus: ApplicationStatus.PREPARING,
              note: 'Draft prepared with user confirmation via AI Voice Assistant',
            },
          },
        },
      });
    }

    const updated = await prisma.voiceMessage.update({
      where: { id: message.id },
      data: {
        suggestedAction: { ...action, status: 'CONFIRMED' } as unknown as Prisma.InputJsonValue,
      },
    });

    res.json({ message: updated, createdRecord });
  })
);

router.delete(
  '/conversations/:id',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const existing = await prisma.voiceConversation.findFirst({
      where: { id: String(req.params.id), userId: req.userId! },
    });
    if (!existing) throw new AppError('Voice conversation not found', 404);
    await prisma.voiceConversation.delete({ where: { id: existing.id } });
    res.json({ deleted: true });
  })
);

router.delete(
  '/conversations',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const deleted = await prisma.voiceConversation.deleteMany({
      where: { userId: req.userId! },
    });
    res.json({ deletedCount: deleted.count });
  })
);

export default router;
