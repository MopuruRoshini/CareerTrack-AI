import crypto from 'crypto';
import { ApplicationStatus, EmailDetectionStatus, JobType, Prisma, WorkMode } from '@prisma/client';
import { Router, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { AuthRequest, requireAuth } from '../middleware/auth.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';
import { defaultGmailClient, GMAIL_READONLY_SCOPE } from '../services/gmailApiClient.js';
import {
  approvePendingDetection,
  syncUserGmail,
} from '../services/gmailSyncService.js';
import { decryptSecret, encryptSecret } from '../utils/crypto.js';

const router = Router();

interface OAuthStatePayload {
  userId: string;
  nonce: string;
}

function signOAuthState(userId: string): string {
  const payload: OAuthStatePayload = {
    userId,
    nonce: crypto.randomBytes(12).toString('hex'),
  };
  return jwt.sign(payload, env.JWT_SECRET, { expiresIn: '15m' });
}

function verifyOAuthState(state: string): OAuthStatePayload {
  return jwt.verify(state, env.JWT_SECRET) as OAuthStatePayload;
}

// Public Google OAuth 2.0 Callback
router.get(
  '/oauth/callback',
  asyncHandler(async (req: Request, res: Response) => {
    const code = typeof req.query.code === 'string' ? req.query.code : '';
    const state = typeof req.query.state === 'string' ? req.query.state : '';
    const oauthError = typeof req.query.error === 'string' ? req.query.error : '';

    if (oauthError) {
      res.redirect(
        `${env.FRONTEND_URL}/settings?gmail=error&reason=${encodeURIComponent(oauthError)}`
      );
      return;
    }

    if (!code || !state) {
      res.redirect(`${env.FRONTEND_URL}/settings?gmail=error&reason=missing_code_or_state`);
      return;
    }

    let parsedState: OAuthStatePayload;
    try {
      parsedState = verifyOAuthState(state);
    } catch {
      res.redirect(`${env.FRONTEND_URL}/settings?gmail=error&reason=invalid_state`);
      return;
    }

    if (!defaultGmailClient.isConfigured()) {
      res.redirect(`${env.FRONTEND_URL}/settings?gmail=error&reason=oauth_not_configured`);
      return;
    }

    try {
      const tokens = await defaultGmailClient.exchangeCode(code);
      const profile = await defaultGmailClient.getProfile(tokens.access_token);
      const expiresAt = new Date(Date.now() + (tokens.expires_in || 3600) * 1000);

      const existing = await prisma.gmailAccount.findUnique({
        where: { userId: parsedState.userId },
      });

      await prisma.gmailAccount.upsert({
        where: { userId: parsedState.userId },
        update: {
          email: profile.emailAddress,
          encryptedAccessToken: encryptSecret(tokens.access_token),
          ...(tokens.refresh_token
            ? { encryptedRefreshToken: encryptSecret(tokens.refresh_token) }
            : {}),
          tokenExpiresAt: expiresAt,
          scope: tokens.scope || GMAIL_READONLY_SCOPE,
          status: 'CONNECTED',
          lastError: null,
          connectedAt: new Date(),
          ...(existing?.lastHistoryId ? {} : { lastHistoryId: profile.historyId }),
        },
        create: {
          userId: parsedState.userId,
          email: profile.emailAddress,
          encryptedAccessToken: encryptSecret(tokens.access_token),
          encryptedRefreshToken: tokens.refresh_token
            ? encryptSecret(tokens.refresh_token)
            : null,
          tokenExpiresAt: expiresAt,
          scope: tokens.scope || GMAIL_READONLY_SCOPE,
          status: 'CONNECTED',
          lastHistoryId: profile.historyId,
        },
      });

      // Trigger initial sync immediately so applications appear on the dashboard right away
      await syncUserGmail(parsedState.userId, 'INITIAL').catch((err) => {
        console.warn('Initial Gmail sync warning:', err instanceof Error ? err.message : err);
      });

      res.redirect(`${env.FRONTEND_URL}/settings?gmail=connected`);
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'oauth_callback_failed';
      res.redirect(`${env.FRONTEND_URL}/settings?gmail=error&reason=${encodeURIComponent(reason)}`);
    }
  })
);

// Public Pub/Sub Push Webhook for near-real-time Gmail updates
router.post(
  '/webhook',
  asyncHandler(async (req: Request, res: Response) => {
    const encodedData = req.body?.message?.data;
    if (!encodedData || typeof encodedData !== 'string') {
      res.status(200).json({ ok: true, ignored: true });
      return;
    }

    try {
      const decoded = JSON.parse(Buffer.from(encodedData, 'base64').toString('utf8')) as {
        emailAddress?: string;
        historyId?: string | number;
      };

      if (decoded.emailAddress) {
        const accounts = await prisma.gmailAccount.findMany({
          where: { email: decoded.emailAddress, status: 'CONNECTED' },
          select: { userId: true },
        });
        for (const acc of accounts) {
          syncUserGmail(acc.userId, 'WEBHOOK').catch((err) => {
            console.warn('Webhook Gmail sync error:', err instanceof Error ? err.message : err);
          });
        }
      }
    } catch {
      // Acknowledge invalid Pub/Sub payload gracefully to prevent retry storms
    }

    res.status(200).json({ ok: true });
  })
);

// All routes below require an authenticated CareerTrack user
router.use(requireAuth);

router.get(
  '/status',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.userId!;

    const [
      account,
      recentSyncs,
      totalProcessed,
      autoDetectedApps,
      pendingVerificationCount,
      duplicatesIgnored,
    ] = await Promise.all([
      prisma.gmailAccount.findUnique({
        where: { userId },
        select: {
          id: true,
          email: true,
          scope: true,
          status: true,
          lastSyncedAt: true,
          lastError: true,
          watchExpiration: true,
          connectedAt: true,
        },
      }),
      prisma.gmailSyncHistory.findMany({
        where: { userId },
        orderBy: { startedAt: 'desc' },
        take: 8,
      }),
      prisma.processedMessageId.count({ where: { userId } }),
      prisma.application.count({ where: { userId, isAutoDetected: true } }),
      prisma.emailDetection.count({ where: { userId, status: 'PENDING_VERIFICATION' } }),
      prisma.emailDetection.count({ where: { userId, status: 'DUPLICATE_IGNORED' } }),
    ]);

    res.json({
      oauthConfigured: defaultGmailClient.isConfigured(),
      redirectUri: env.GOOGLE_REDIRECT_URI,
      requiredScope: GMAIL_READONLY_SCOPE,
      account,
      stats: {
        totalProcessed,
        autoDetectedApps,
        pendingVerificationCount,
        duplicatesIgnored,
      },
      recentSyncs,
    });
  })
);

router.get(
  '/oauth/url',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    if (!defaultGmailClient.isConfigured()) {
      throw new AppError(
        'Google OAuth is not configured on the backend. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in backend/.env.',
        503
      );
    }
    const state = signOAuthState(req.userId!);
    const url = defaultGmailClient.buildAuthUrl(state);
    res.json({ url });
  })
);

router.post(
  '/sync',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const syncResult = await syncUserGmail(req.userId!, 'MANUAL');
    res.json({ sync: syncResult });
  })
);

router.post(
  '/disconnect',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.userId!;
    const account = await prisma.gmailAccount.findUnique({ where: { userId } });
    if (!account) {
      res.json({ message: 'No Gmail account was connected.' });
      return;
    }

    try {
      const tokenToRevoke = account.encryptedRefreshToken
        ? decryptSecret(account.encryptedRefreshToken)
        : decryptSecret(account.encryptedAccessToken);
      if (tokenToRevoke && !tokenToRevoke.startsWith('revoked:')) {
        await defaultGmailClient.revokeToken(tokenToRevoke);
      }
    } catch {
      // Continue disconnecting locally even if Google revoke fails
    }

    await prisma.gmailAccount.update({
      where: { id: account.id },
      data: {
        status: 'DISCONNECTED',
        encryptedAccessToken: encryptSecret(`revoked:${Date.now()}`),
        encryptedRefreshToken: null,
        tokenExpiresAt: null,
        watchExpiration: null,
        lastError: null,
      },
    });

    res.json({ message: 'Gmail disconnected and access revoked.' });
  })
);

router.get(
  '/activity',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.userId!;
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const eventType = typeof req.query.eventType === 'string' ? req.query.eventType : '';
    const status = typeof req.query.status === 'string' ? req.query.status : '';
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));

    const where: Prisma.EmailDetectionWhereInput = {
      userId,
      ...(eventType && eventType !== 'ALL' ? { detectedEventType: eventType } : {}),
      ...(status && status !== 'ALL' ? { status: status as EmailDetectionStatus } : {}),
      ...(search
        ? {
            OR: [
              { subject: { contains: search, mode: 'insensitive' } },
              { senderEmail: { contains: search, mode: 'insensitive' } },
              { snippet: { contains: search, mode: 'insensitive' } },
              { reason: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [totalDetections, items, totalProcessedCount] = await Promise.all([
      prisma.emailDetection.count({ where }),
      prisma.emailDetection.findMany({
        where,
        orderBy: { receivedAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          application: {
            select: { id: true, companyName: true, jobTitle: true, status: true },
          },
        },
      }),
      prisma.processedMessageId.count({ where: { userId } }),
    ]);

    res.json({
      items,
      totalProcessedCount,
      pagination: {
        page,
        limit,
        total: totalDetections,
        totalPages: Math.ceil(totalDetections / limit) || 1,
      },
    });
  })
);

router.get(
  '/auto-detected',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.userId!;
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const status = typeof req.query.status === 'string' ? req.query.status : '';
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));

    const where: Prisma.ApplicationWhereInput = {
      userId,
      isAutoDetected: true,
      ...(status && status !== 'ALL' ? { status: status as ApplicationStatus } : {}),
      ...(search
        ? {
            OR: [
              { companyName: { contains: search, mode: 'insensitive' } },
              { jobTitle: { contains: search, mode: 'insensitive' } },
              { applicationSource: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [total, items] = await Promise.all([
      prisma.application.count({ where }),
      prisma.application.findMany({
        where,
        orderBy: [{ detectedAt: 'desc' }, { createdAt: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
        include: {
          emailDetections: {
            orderBy: { createdAt: 'desc' },
            take: 1,
            select: {
              id: true,
              confidence: true,
              confidenceScore: true,
              subject: true,
              senderEmail: true,
              receivedAt: true,
              status: true,
            },
          },
          _count: {
            select: { emailEvidence: true },
          },
        },
      }),
    ]);

    res.json({
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    });
  })
);

router.get(
  '/duplicates',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.userId!;
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));

    const where: Prisma.EmailDetectionWhereInput = {
      userId,
      status: 'DUPLICATE_IGNORED',
      ...(search
        ? {
            OR: [
              { subject: { contains: search, mode: 'insensitive' } },
              { senderEmail: { contains: search, mode: 'insensitive' } },
              {
                application: {
                  OR: [
                    { companyName: { contains: search, mode: 'insensitive' } },
                    { jobTitle: { contains: search, mode: 'insensitive' } },
                  ],
                },
              },
            ],
          }
        : {}),
    };

    const [total, items] = await Promise.all([
      prisma.emailDetection.count({ where }),
      prisma.emailDetection.findMany({
        where,
        orderBy: { receivedAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          application: {
            select: {
              id: true,
              companyName: true,
              jobTitle: true,
              status: true,
              applicationDate: true,
            },
          },
        },
      }),
    ]);

    res.json({
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    });
  })
);

router.get(
  '/detections',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.userId!;
    const status = typeof req.query.status === 'string' ? req.query.status : '';

    const detections = await prisma.emailDetection.findMany({
      where: {
        userId,
        ...(status && status !== 'ALL'
          ? { status: status as EmailDetectionStatus }
          : { status: { not: 'IGNORED' } }),
      },
      orderBy: { receivedAt: 'desc' },
      take: 100,
      include: {
        application: {
          select: { id: true, companyName: true, jobTitle: true, status: true },
        },
      },
    });

    res.json({ detections });
  })
);

router.post(
  '/detections/:id/approve',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const id = String(req.params.id);
    const body = z
      .object({
        companyName: z.string().trim().optional(),
        jobTitle: z.string().trim().optional(),
        status: z.nativeEnum(ApplicationStatus).optional(),
        jobType: z.nativeEnum(JobType).optional(),
        workMode: z.nativeEnum(WorkMode).optional(),
        applicationSource: z.string().trim().optional(),
        existingApplicationId: z.string().trim().optional(),
      })
      .parse(req.body || {});

    const result = await approvePendingDetection(req.userId!, id, body);
    res.json({ message: 'Detection verified and applied.', ...result });
  })
);

router.post(
  '/detections/:id/dismiss',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.userId!;
    const id = String(req.params.id);

    const existing = await prisma.emailDetection.findFirst({ where: { id, userId } });
    if (!existing) {
      throw new AppError('Detection record not found', 404);
    }

    const updated = await prisma.emailDetection.update({
      where: { id: existing.id },
      data: { status: 'DISMISSED' },
    });

    res.json({ detection: updated });
  })
);

export default router;
