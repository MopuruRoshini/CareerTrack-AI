import {
  ApplicationStatus,
  GmailAccount,
  GmailSyncType,
  JobType,
  WorkMode,
} from '@prisma/client';
import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { AppError } from '../middleware/errorHandler.js';
import { decryptSecret, encryptSecret } from '../utils/crypto.js';
import { createNotificationIfAllowed } from '../utils/notifications.js';
import { defaultGmailClient, GmailApiClient } from './gmailApiClient.js';
import {
  ClassificationResult,
  classifyAndExtractEmail,
  RawEmailInput,
} from './gmailClassifier.js';

const RECRUITMENT_SEARCH_QUERY =
  'newer_than:90d (application OR applied OR interview OR assessment OR shortlisted OR offer OR "thank you for applying" OR "thanks for applying" OR "application received" OR linkedin OR naukri OR internshala OR unstop OR indeed OR wellfound OR greenhouse OR lever OR workday)';

const STAGE_RANK: Record<ApplicationStatus, number> = {
  WISHLIST: 0,
  PREPARING: 1,
  APPLIED: 2,
  ASSESSMENT: 3,
  SHORTLISTED: 4,
  INTERVIEW: 5,
  OFFER: 6,
  REJECTED: 7,
  WITHDRAWN: 8,
};

function normalizeText(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function mapEventToStatus(eventType: string): ApplicationStatus {
  switch (eventType) {
    case 'ASSESSMENT':
      return 'ASSESSMENT';
    case 'SHORTLISTED':
      return 'SHORTLISTED';
    case 'INTERVIEW':
      return 'INTERVIEW';
    case 'OFFER':
      return 'OFFER';
    case 'REJECTED':
      return 'REJECTED';
    default:
      return 'APPLIED';
  }
}

export async function getValidAccessToken(
  account: GmailAccount,
  gmailClient: GmailApiClient = defaultGmailClient
): Promise<string> {
  if (account.status === 'DISCONNECTED') {
    throw new AppError('Gmail account is disconnected. Please reconnect in Settings.', 400);
  }

  const now = Date.now();
  const expiresMs = account.tokenExpiresAt ? account.tokenExpiresAt.getTime() : 0;
  const needsRefresh = !account.tokenExpiresAt || expiresMs - now < 2 * 60 * 1000;

  if (!needsRefresh) {
    return decryptSecret(account.encryptedAccessToken);
  }

  if (!account.encryptedRefreshToken) {
    await prisma.gmailAccount.update({
      where: { id: account.id },
      data: {
        status: 'EXPIRED',
        lastError: 'Access token expired and no refresh token is available. Please reconnect Gmail.',
      },
    });
    throw new AppError('Gmail session expired. Please reconnect your Gmail account.', 401);
  }

  try {
    const refreshPlain = decryptSecret(account.encryptedRefreshToken);
    const refreshed = await gmailClient.refreshToken(refreshPlain);
    const nextExpiry = new Date(Date.now() + (refreshed.expires_in || 3600) * 1000);

    await prisma.gmailAccount.update({
      where: { id: account.id },
      data: {
        encryptedAccessToken: encryptSecret(refreshed.access_token),
        ...(refreshed.refresh_token
          ? { encryptedRefreshToken: encryptSecret(refreshed.refresh_token) }
          : {}),
        tokenExpiresAt: nextExpiry,
        status: 'CONNECTED',
        lastError: null,
      },
    });

    return refreshed.access_token;
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Token refresh failed';
    await prisma.gmailAccount.update({
      where: { id: account.id },
      data: {
        status: 'EXPIRED',
        lastError: msg,
      },
    });
    throw new AppError(`Gmail token refresh failed: ${msg}`, 401);
  }
}

async function findMatchingApplication(
  userId: string,
  companyName: string | null,
  jobTitle: string | null,
  referenceId: string | null
) {
  if (referenceId) {
    const byRef = await prisma.application.findFirst({
      where: {
        userId,
        OR: [
          { externalReferenceId: referenceId },
          { emailEvidence: { some: { referenceId } } },
        ],
      },
      orderBy: { updatedAt: 'desc' },
    });
    if (byRef) return byRef;
  }

  if (!companyName) return null;

  const candidates = await prisma.application.findMany({
    where: {
      userId,
      companyName: { equals: companyName, mode: 'insensitive' },
    },
    orderBy: { updatedAt: 'desc' },
  });

  if (candidates.length === 0) return null;
  if (!jobTitle) {
    return candidates.length === 1 ? candidates[0] : null;
  }

  const targetNorm = normalizeText(jobTitle);
  const exact = candidates.find((c) => normalizeText(c.jobTitle) === targetNorm);
  if (exact) return exact;

  const partial = candidates.find((c) => {
    const existingNorm = normalizeText(c.jobTitle);
    return existingNorm.includes(targetNorm) || targetNorm.includes(existingNorm);
  });
  return partial || null;
}

export async function processClassifiedEmail(
  userId: string,
  rawEmail: RawEmailInput,
  classification: ClassificationResult
): Promise<{
  outcome: 'created' | 'updated' | 'pending' | 'duplicate' | 'ignored';
  applicationId?: string;
  detectionId?: string;
}> {
  const alreadyProcessed = await prisma.processedMessageId.findUnique({
    where: {
      userId_gmailMessageId: {
        userId,
        gmailMessageId: rawEmail.gmailMessageId,
      },
    },
  });

  if (alreadyProcessed) {
    return { outcome: 'duplicate' };
  }

  await prisma.processedMessageId.create({
    data: {
      userId,
      gmailMessageId: rawEmail.gmailMessageId,
      threadId: rawEmail.threadId || null,
    },
  });

  if (classification.eventType === 'IGNORED') {
    const ignored = await prisma.emailDetection.create({
      data: {
        userId,
        gmailMessageId: rawEmail.gmailMessageId,
        threadId: rawEmail.threadId || null,
        senderEmail: classification.extracted.senderEmail,
        subject: classification.extracted.emailSubject,
        receivedAt: rawEmail.receivedAt,
        snippet: rawEmail.snippet || null,
        detectedEventType: 'IGNORED',
        confidence: classification.confidence,
        confidenceScore: classification.confidenceScore,
        status: 'IGNORED',
        extractedData: classification.extracted as object,
        reason: classification.reason,
      },
    });
    return { outcome: 'ignored', detectionId: ignored.id };
  }

  const { extracted } = classification;
  const targetStatus = mapEventToStatus(classification.eventType);
  const existingApp = await findMatchingApplication(
    userId,
    extracted.companyName,
    extracted.jobTitle,
    extracted.applicationReferenceId
  );

  // Case 1: Matches an existing application
  if (existingApp) {
    const isDuplicateConfirmation =
      classification.eventType === 'APPLIED' &&
      STAGE_RANK[existingApp.status] >= STAGE_RANK.APPLIED;

    if (isDuplicateConfirmation) {
      const det = await prisma.emailDetection.create({
        data: {
          userId,
          applicationId: existingApp.id,
          gmailMessageId: rawEmail.gmailMessageId,
          threadId: rawEmail.threadId || null,
          senderEmail: extracted.senderEmail,
          subject: extracted.emailSubject,
          receivedAt: rawEmail.receivedAt,
          snippet: rawEmail.snippet || null,
          detectedEventType: classification.eventType,
          confidence: classification.confidence,
          confidenceScore: classification.confidenceScore,
          status: 'DUPLICATE_IGNORED',
          extractedData: extracted as object,
          reason: 'Duplicate confirmation email matched an existing application',
        },
      });

      await prisma.applicationEmailEvidence.upsert({
        where: {
          userId_applicationId_gmailMessageId: {
            userId,
            applicationId: existingApp.id,
            gmailMessageId: rawEmail.gmailMessageId,
          },
        },
        update: {},
        create: {
          userId,
          applicationId: existingApp.id,
          gmailMessageId: rawEmail.gmailMessageId,
          threadId: rawEmail.threadId || null,
          senderEmail: extracted.senderEmail,
          subject: extracted.emailSubject,
          receivedAt: rawEmail.receivedAt,
          detectedStage: classification.eventType,
          snippet: rawEmail.snippet || null,
          referenceId: extracted.applicationReferenceId,
        },
      });

      return { outcome: 'duplicate', applicationId: existingApp.id, detectionId: det.id };
    }

    // Check stage progression intelligence: do not downgrade OFFER/INTERVIEW back to earlier non-terminal stage
    const canTransition =
      targetStatus === 'REJECTED' ||
      (existingApp.status !== 'OFFER' &&
        STAGE_RANK[targetStatus] > STAGE_RANK[existingApp.status]);

    const det = await prisma.$transaction(async (tx) => {
      await tx.applicationEmailEvidence.create({
        data: {
          userId,
          applicationId: existingApp.id,
          gmailMessageId: rawEmail.gmailMessageId,
          threadId: rawEmail.threadId || null,
          senderEmail: extracted.senderEmail,
          subject: extracted.emailSubject,
          receivedAt: rawEmail.receivedAt,
          detectedStage: classification.eventType,
          snippet: rawEmail.snippet || null,
          referenceId: extracted.applicationReferenceId,
        },
      });

      if (canTransition) {
        await tx.application.update({
          where: { id: existingApp.id },
          data: {
            status: targetStatus,
            ...(existingApp.firstResponseAt ? {} : { firstResponseAt: rawEmail.receivedAt }),
            ...(extracted.applicationReferenceId && !existingApp.externalReferenceId
              ? { externalReferenceId: extracted.applicationReferenceId }
              : {}),
          },
        });

        await tx.applicationStatusHistory.create({
          data: {
            applicationId: existingApp.id,
            userId,
            fromStatus: existingApp.status,
            toStatus: targetStatus,
            note: `Auto-updated from Gmail (${extracted.senderEmail}): "${extracted.emailSubject}"`,
          },
        });
      }

      return tx.emailDetection.create({
        data: {
          userId,
          applicationId: existingApp.id,
          gmailMessageId: rawEmail.gmailMessageId,
          threadId: rawEmail.threadId || null,
          senderEmail: extracted.senderEmail,
          subject: extracted.emailSubject,
          receivedAt: rawEmail.receivedAt,
          snippet: rawEmail.snippet || null,
          detectedEventType: classification.eventType,
          confidence: classification.confidence,
          confidenceScore: classification.confidenceScore,
          status: 'UPDATED_EXISTING',
          extractedData: extracted as object,
          reason: canTransition
            ? `Updated application stage from ${existingApp.status} to ${targetStatus}`
            : `Linked email evidence to existing application (${existingApp.status})`,
        },
      });
    });

    if (canTransition) {
      await createNotificationIfAllowed({
        userId,
        title: `Gmail Update: ${existingApp.companyName}`,
        message: `${existingApp.jobTitle} moved to ${targetStatus} based on email "${extracted.emailSubject}".`,
        category:
          targetStatus === 'INTERVIEW'
            ? 'INTERVIEW'
            : targetStatus === 'ASSESSMENT'
            ? 'ASSESSMENT'
            : 'SYSTEM',
        actionUrl: `/applications/${existingApp.id}`,
      });
    }

    return { outcome: 'updated', applicationId: existingApp.id, detectionId: det.id };
  }

  // Case 2: No matching application -> High confidence auto-create vs Pending Verification
  if (
    classification.confidence === 'HIGH' &&
    extracted.companyName &&
    extracted.jobTitle &&
    classification.eventType !== 'AMBIGUOUS'
  ) {
    const companyName = extracted.companyName;
    const jobTitle = extracted.jobTitle;

    const created = await prisma.$transaction(async (tx) => {
      const company = await tx.company.upsert({
        where: { userId_name: { userId, name: companyName } },
        update: {},
        create: {
          userId,
          name: companyName,
          location: extracted.jobLocation,
        },
      });

      const app = await tx.application.create({
        data: {
          userId,
          companyId: company.id,
          companyName,
          jobTitle,
          jobDescription: extracted.jobDescription,
          jobType: extracted.jobType || 'FULL_TIME',
          jobLocation: extracted.jobLocation,
          workMode: extracted.workMode || 'HYBRID',
          jobPostingUrl: extracted.jobPostingUrl,
          applicationSource: extracted.applicationSource || 'Gmail Automatic Detection',
          applicationDate: rawEmail.receivedAt,
          stipend: extracted.stipendOrSalary,
          status: targetStatus,
          priority: 'MEDIUM',
          notes: `Automatically detected from Gmail.\nSubject: ${extracted.emailSubject}\nFrom: ${extracted.senderEmail}`,
          isAutoDetected: true,
          externalReferenceId: extracted.applicationReferenceId,
          detectedAt: new Date(),
          firstResponseAt:
            targetStatus !== 'APPLIED' && targetStatus !== 'WISHLIST' ? rawEmail.receivedAt : null,
        },
      });

      await tx.applicationStatusHistory.create({
        data: {
          applicationId: app.id,
          userId,
          fromStatus: null,
          toStatus: targetStatus,
          note: `Auto-created from Gmail (${extracted.senderEmail}): "${extracted.emailSubject}"`,
        },
      });

      await tx.applicationEmailEvidence.create({
        data: {
          userId,
          applicationId: app.id,
          gmailMessageId: rawEmail.gmailMessageId,
          threadId: rawEmail.threadId || null,
          senderEmail: extracted.senderEmail,
          subject: extracted.emailSubject,
          receivedAt: rawEmail.receivedAt,
          detectedStage: classification.eventType,
          snippet: rawEmail.snippet || null,
          referenceId: extracted.applicationReferenceId,
        },
      });

      const detection = await tx.emailDetection.create({
        data: {
          userId,
          applicationId: app.id,
          gmailMessageId: rawEmail.gmailMessageId,
          threadId: rawEmail.threadId || null,
          senderEmail: extracted.senderEmail,
          subject: extracted.emailSubject,
          receivedAt: rawEmail.receivedAt,
          snippet: rawEmail.snippet || null,
          detectedEventType: classification.eventType,
          confidence: classification.confidence,
          confidenceScore: classification.confidenceScore,
          status: 'AUTO_CREATED',
          extractedData: extracted as object,
          reason: classification.reason,
        },
      });

      return { app, detection };
    });

    await createNotificationIfAllowed({
      userId,
      title: `New Application Detected: ${companyName}`,
      message: `${jobTitle} (${targetStatus}) was automatically added from Gmail.`,
      category: 'SYSTEM',
      actionUrl: `/applications/${created.app.id}`,
    });

    return {
      outcome: 'created',
      applicationId: created.app.id,
      detectionId: created.detection.id,
    };
  }

  // Case 3: Ambiguous or incomplete -> Pending Verification
  const pending = await prisma.emailDetection.create({
    data: {
      userId,
      gmailMessageId: rawEmail.gmailMessageId,
      threadId: rawEmail.threadId || null,
      senderEmail: extracted.senderEmail,
      subject: extracted.emailSubject,
      receivedAt: rawEmail.receivedAt,
      snippet: rawEmail.snippet || null,
      detectedEventType: classification.eventType,
      confidence: classification.confidence,
      confidenceScore: classification.confidenceScore,
      status: 'PENDING_VERIFICATION',
      extractedData: extracted as object,
      reason: classification.reason,
    },
  });

  await createNotificationIfAllowed({
    userId,
    title: 'Pending Gmail Verification',
    message: `Potential application email "${extracted.emailSubject}" needs quick review.`,
    category: 'SYSTEM',
    actionUrl: '/applications/pending',
  });

  return { outcome: 'pending', detectionId: pending.id };
}

export async function syncUserGmail(
  userId: string,
  syncType: GmailSyncType = 'MANUAL',
  gmailClient: GmailApiClient = defaultGmailClient
) {
  const account = await prisma.gmailAccount.findUnique({ where: { userId } });
  if (!account || account.status === 'DISCONNECTED') {
    throw new AppError('No connected Gmail account found. Connect Gmail in Settings first.', 400);
  }

  const runningSync = await prisma.gmailSyncHistory.findFirst({
    where: {
      userId,
      status: 'RUNNING',
      startedAt: { gte: new Date(Date.now() - 5 * 60 * 1000) },
    },
  });
  if (runningSync) {
    throw new AppError('A Gmail synchronization is already in progress.', 409);
  }

  const syncLog = await prisma.gmailSyncHistory.create({
    data: {
      userId,
      gmailAccountId: account.id,
      syncType,
      status: 'RUNNING',
    },
  });

  let emailsScanned = 0;
  let applicationsCreated = 0;
  let applicationsUpdated = 0;
  let pendingVerificationCount = 0;
  let duplicatesIgnored = 0;

  try {
    const accessToken = await getValidAccessToken(account, gmailClient);
    let messageIds: string[] = [];
    let nextHistoryId = account.lastHistoryId;

    if (account.lastHistoryId && syncType !== 'INITIAL') {
      const historyResult = await gmailClient.listHistoryMessageIds(
        accessToken,
        account.lastHistoryId
      );
      if (!historyResult.historyExpired) {
        messageIds = historyResult.messageIds;
        if (historyResult.historyId) nextHistoryId = historyResult.historyId;
      } else {
        const profile = await gmailClient.getProfile(accessToken);
        nextHistoryId = profile.historyId;
        messageIds = await gmailClient.listMessageIds(accessToken, RECRUITMENT_SEARCH_QUERY, 40);
      }
    } else {
      const profile = await gmailClient.getProfile(accessToken);
      nextHistoryId = profile.historyId;
      messageIds = await gmailClient.listMessageIds(accessToken, RECRUITMENT_SEARCH_QUERY, 50);
    }

    for (const msgId of messageIds) {
      const seen = await prisma.processedMessageId.findUnique({
        where: { userId_gmailMessageId: { userId, gmailMessageId: msgId } },
        select: { id: true },
      });
      if (seen) {
        duplicatesIgnored += 1;
        continue;
      }

      emailsScanned += 1;
      const rawEmail = await gmailClient.getMessage(accessToken, msgId);
      const classification = classifyAndExtractEmail(rawEmail);
      const result = await processClassifiedEmail(userId, rawEmail, classification);

      if (result.outcome === 'created') applicationsCreated += 1;
      else if (result.outcome === 'updated') applicationsUpdated += 1;
      else if (result.outcome === 'pending') pendingVerificationCount += 1;
      else if (result.outcome === 'duplicate') duplicatesIgnored += 1;
    }

    // Optional Gmail users.watch renewal if Pub/Sub topic is configured
    let watchExpiration = account.watchExpiration;
    if (
      env.GMAIL_PUBSUB_TOPIC &&
      (!watchExpiration || watchExpiration.getTime() - Date.now() < 24 * 60 * 60 * 1000)
    ) {
      try {
        const watchRes = await gmailClient.watchInbox(accessToken, env.GMAIL_PUBSUB_TOPIC);
        if (watchRes.expiration) {
          watchExpiration = new Date(Number(watchRes.expiration));
        }
        if (watchRes.historyId) {
          nextHistoryId = watchRes.historyId;
        }
      } catch {
        // Watch failure should not fail message sync
      }
    }

    await prisma.gmailAccount.update({
      where: { id: account.id },
      data: {
        lastHistoryId: nextHistoryId,
        watchExpiration,
        lastSyncedAt: new Date(),
        lastError: null,
        status: 'CONNECTED',
      },
    });

    const completed = await prisma.gmailSyncHistory.update({
      where: { id: syncLog.id },
      data: {
        status: 'SUCCESS',
        emailsScanned,
        applicationsCreated,
        applicationsUpdated,
        pendingVerificationCount,
        duplicatesIgnored,
        completedAt: new Date(),
      },
    });

    return completed;
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : 'Gmail sync failed';
    await prisma.gmailAccount.update({
      where: { id: account.id },
      data: { lastError: errorMessage },
    });
    await prisma.gmailSyncHistory.update({
      where: { id: syncLog.id },
      data: {
        status: 'FAILED',
        emailsScanned,
        applicationsCreated,
        applicationsUpdated,
        pendingVerificationCount,
        duplicatesIgnored,
        errorMessage,
        completedAt: new Date(),
      },
    });
    throw err;
  }
}

export async function approvePendingDetection(
  userId: string,
  detectionId: string,
  overrides: {
    companyName?: string;
    jobTitle?: string;
    status?: ApplicationStatus;
    jobType?: JobType;
    workMode?: WorkMode;
    applicationSource?: string;
    existingApplicationId?: string;
  }
) {
  const detection = await prisma.emailDetection.findFirst({
    where: { id: detectionId, userId },
  });
  if (!detection) {
    throw new AppError('Detection record not found', 404);
  }
  if (detection.status !== 'PENDING_VERIFICATION') {
    throw new AppError('This detection has already been resolved', 400);
  }

  const extracted = (detection.extractedData || {}) as Record<string, unknown>;

  if (overrides.existingApplicationId) {
    const targetApp = await prisma.application.findFirst({
      where: { id: overrides.existingApplicationId, userId },
    });
    if (!targetApp) {
      throw new AppError('Target application not found', 404);
    }

    const nextStatus = overrides.status || targetApp.status;
    await prisma.$transaction(async (tx) => {
      await tx.applicationEmailEvidence.upsert({
        where: {
          userId_applicationId_gmailMessageId: {
            userId,
            applicationId: targetApp.id,
            gmailMessageId: detection.gmailMessageId,
          },
        },
        update: {},
        create: {
          userId,
          applicationId: targetApp.id,
          gmailMessageId: detection.gmailMessageId,
          threadId: detection.threadId,
          senderEmail: detection.senderEmail,
          subject: detection.subject,
          receivedAt: detection.receivedAt,
          detectedStage: detection.detectedEventType,
          snippet: detection.snippet,
          referenceId: (extracted.applicationReferenceId as string) || null,
        },
      });

      if (nextStatus !== targetApp.status) {
        await tx.application.update({
          where: { id: targetApp.id },
          data: { status: nextStatus },
        });
        await tx.applicationStatusHistory.create({
          data: {
            applicationId: targetApp.id,
            userId,
            fromStatus: targetApp.status,
            toStatus: nextStatus,
            note: `Verified from Gmail detection: "${detection.subject}"`,
          },
        });
      }

      await tx.emailDetection.update({
        where: { id: detection.id },
        data: { status: 'APPROVED', applicationId: targetApp.id },
      });
    });

    return { applicationId: targetApp.id };
  }

  const companyName = (overrides.companyName || (extracted.companyName as string) || '').trim();
  const jobTitle = (overrides.jobTitle || (extracted.jobTitle as string) || '').trim();

  if (!companyName || !jobTitle) {
    throw new AppError('Company name and job title are required to create an application', 400);
  }

  const finalStatus = overrides.status || mapEventToStatus(detection.detectedEventType);
  const createdApp = await prisma.$transaction(async (tx) => {
    const company = await tx.company.upsert({
      where: { userId_name: { userId, name: companyName } },
      update: {},
      create: { userId, name: companyName },
    });

    const app = await tx.application.create({
      data: {
        userId,
        companyId: company.id,
        companyName,
        jobTitle,
        jobDescription: (extracted.jobDescription as string) || detection.snippet || null,
        jobType: overrides.jobType || (extracted.jobType as JobType) || 'FULL_TIME',
        workMode: overrides.workMode || (extracted.workMode as WorkMode) || 'HYBRID',
        jobLocation: (extracted.jobLocation as string) || null,
        jobPostingUrl: (extracted.jobPostingUrl as string) || null,
        applicationSource:
          overrides.applicationSource ||
          (extracted.applicationSource as string) ||
          'Gmail Automatic Detection',
        applicationDate: detection.receivedAt,
        stipend: (extracted.stipendOrSalary as string) || null,
        status: finalStatus,
        isAutoDetected: true,
        externalReferenceId: (extracted.applicationReferenceId as string) || null,
        detectedAt: new Date(),
        notes: `Verified from Gmail detection.\nSubject: ${detection.subject}\nFrom: ${detection.senderEmail}`,
      },
    });

    await tx.applicationStatusHistory.create({
      data: {
        applicationId: app.id,
        userId,
        fromStatus: null,
        toStatus: finalStatus,
        note: `Approved from Pending Verification: "${detection.subject}"`,
      },
    });

    await tx.applicationEmailEvidence.create({
      data: {
        userId,
        applicationId: app.id,
        gmailMessageId: detection.gmailMessageId,
        threadId: detection.threadId,
        senderEmail: detection.senderEmail,
        subject: detection.subject,
        receivedAt: detection.receivedAt,
        detectedStage: detection.detectedEventType,
        snippet: detection.snippet,
        referenceId: (extracted.applicationReferenceId as string) || null,
      },
    });

    await tx.emailDetection.update({
      where: { id: detection.id },
      data: { status: 'APPROVED', applicationId: app.id },
    });

    return app;
  });

  return { applicationId: createdApp.id };
}
