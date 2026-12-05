import { ApplicationStatus, JobType, Prisma, Priority, WorkMode } from '@prisma/client';
import { Router, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { AuthRequest, requireAuth } from '../middleware/auth.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';

const router = Router();
router.use(requireAuth);

const optionalDateSchema = z
  .union([z.string(), z.date(), z.null(), z.undefined()])
  .transform((val) => {
    if (!val) return null;
    const d = val instanceof Date ? val : new Date(val);
    return Number.isNaN(d.getTime()) ? null : d;
  });

const optionalStringSchema = z
  .union([z.string(), z.null(), z.undefined()])
  .transform((val) => {
    if (typeof val !== 'string') return null;
    const trimmed = val.trim();
    return trimmed.length > 0 ? trimmed : null;
  });

const applicationBodySchema = z.object({
  companyId: optionalStringSchema,
  companyName: z.string().trim().min(1, 'Company name is required').max(150),
  jobTitle: z.string().trim().min(1, 'Job title is required').max(150),
  jobDescription: optionalStringSchema,
  jobType: z.nativeEnum(JobType).default('FULL_TIME'),
  jobLocation: optionalStringSchema,
  workMode: z.nativeEnum(WorkMode).default('HYBRID'),
  companyWebsite: optionalStringSchema,
  jobPostingUrl: optionalStringSchema,
  applicationSource: optionalStringSchema,
  applicationDate: optionalDateSchema,
  deadline: optionalDateSchema,
  salaryMin: z.coerce.number().int().nonnegative().nullable().optional(),
  salaryMax: z.coerce.number().int().nonnegative().nullable().optional(),
  salaryRange: optionalStringSchema,
  stipend: optionalStringSchema,
  currency: z.string().trim().min(1).max(10).default('USD'),
  status: z.nativeEnum(ApplicationStatus).default('WISHLIST'),
  customStatusLabel: optionalStringSchema,
  priority: z.nativeEnum(Priority).default('MEDIUM'),
  recruiterName: optionalStringSchema,
  recruiterEmail: optionalStringSchema,
  recruiterPhone: optionalStringSchema,
  notes: optionalStringSchema,
  resumeId: optionalStringSchema,
  resumeUsed: optionalStringSchema,
  coverLetter: optionalStringSchema,
  nextFollowUpDate: optionalDateSchema,
  kanbanOrder: z.coerce.number().int().optional(),
  tags: z.array(z.string().trim().min(1).max(40)).optional(),
});

const statusUpdateSchema = z.object({
  status: z.nativeEnum(ApplicationStatus),
  customStatusLabel: optionalStringSchema,
  note: optionalStringSchema,
  kanbanOrder: z.coerce.number().int().optional(),
});

const RESPONSE_STATUSES = new Set<ApplicationStatus>([
  'ASSESSMENT',
  'SHORTLISTED',
  'INTERVIEW',
  'OFFER',
  'REJECTED',
]);

async function resolveCompanyId(
  userId: string,
  companyName: string,
  providedCompanyId: string | null,
  companyWebsite: string | null,
  jobLocation: string | null
): Promise<string> {
  if (providedCompanyId) {
    const owned = await prisma.company.findFirst({
      where: { id: providedCompanyId, userId },
      select: { id: true },
    });
    if (owned) return owned.id;
  }

  const existing = await prisma.company.findUnique({
    where: { userId_name: { userId, name: companyName } },
    select: { id: true },
  });
  if (existing) return existing.id;

  const created = await prisma.company.create({
    data: {
      userId,
      name: companyName,
      website: companyWebsite,
      location: jobLocation,
    },
    select: { id: true },
  });
  return created.id;
}

async function resolveTags(userId: string, tagNames?: string[]) {
  if (!tagNames || tagNames.length === 0) return [];
  const uniqueNames = Array.from(new Set(tagNames.map((t) => t.trim()).filter(Boolean)));
  const tagIds: { id: string }[] = [];
  for (const name of uniqueNames) {
    const tag = await prisma.tag.upsert({
      where: { userId_name: { userId, name } },
      update: {},
      create: { userId, name },
      select: { id: true },
    });
    tagIds.push({ id: tag.id });
  }
  return tagIds;
}

function escapeCsvCell(value: unknown): string {
  const str = value == null ? '' : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

router.get(
  '/',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.userId!;
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const status = typeof req.query.status === 'string' ? req.query.status : '';
    const jobType = typeof req.query.jobType === 'string' ? req.query.jobType : '';
    const workMode = typeof req.query.workMode === 'string' ? req.query.workMode : '';
    const priority = typeof req.query.priority === 'string' ? req.query.priority : '';
    const companyId = typeof req.query.companyId === 'string' ? req.query.companyId : '';
    const tag = typeof req.query.tag === 'string' ? req.query.tag.trim() : '';
    const autoDetected = req.query.autoDetected === 'true';
    const sortBy = typeof req.query.sortBy === 'string' ? req.query.sortBy : 'updatedAt';
    const sortOrder = req.query.sortOrder === 'asc' ? 'asc' : 'desc';
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));

    const where: Prisma.ApplicationWhereInput = {
      userId,
      ...(status && status !== 'ALL' ? { status: status as ApplicationStatus } : {}),
      ...(jobType && jobType !== 'ALL' ? { jobType: jobType as JobType } : {}),
      ...(workMode && workMode !== 'ALL' ? { workMode: workMode as WorkMode } : {}),
      ...(priority && priority !== 'ALL' ? { priority: priority as Priority } : {}),
      ...(companyId ? { companyId } : {}),
      ...(autoDetected ? { isAutoDetected: true } : {}),
      ...(tag ? { tags: { some: { name: tag } } } : {}),
      ...(search
        ? {
            OR: [
              { companyName: { contains: search, mode: 'insensitive' } },
              { jobTitle: { contains: search, mode: 'insensitive' } },
              { jobLocation: { contains: search, mode: 'insensitive' } },
              { applicationSource: { contains: search, mode: 'insensitive' } },
              { notes: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const allowedSorts = new Set([
      'applicationDate',
      'deadline',
      'createdAt',
      'updatedAt',
      'companyName',
      'jobTitle',
      'priority',
      'kanbanOrder',
    ]);
    const orderField = allowedSorts.has(sortBy) ? sortBy : 'updatedAt';

    const [total, items] = await Promise.all([
      prisma.application.count({ where }),
      prisma.application.findMany({
        where,
        orderBy: { [orderField]: sortOrder },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          company: { select: { id: true, name: true, industry: true, website: true } },
          resume: { select: { id: true, title: true, versionLabel: true } },
          tags: { select: { id: true, name: true, color: true } },
          _count: {
            select: { interviews: true, assessments: true, documents: true },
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
  '/export',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.userId!;
    const format = req.query.format === 'json' ? 'json' : 'csv';

    const apps = await prisma.application.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      include: { tags: { select: { name: true } } },
    });

    if (format === 'json') {
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Content-Disposition', 'attachment; filename="careertrack-applications.json"');
      res.send(JSON.stringify(apps, null, 2));
      return;
    }

    const headers = [
      'Company',
      'Job Title',
      'Job Type',
      'Work Mode',
      'Location',
      'Status',
      'Priority',
      'Application Date',
      'Deadline',
      'Salary Range',
      'Stipend',
      'Currency',
      'Source',
      'Recruiter Name',
      'Recruiter Email',
      'Tags',
      'Job Posting URL',
    ];

    const rows = apps.map((a) =>
      [
        a.companyName,
        a.jobTitle,
        a.jobType,
        a.workMode,
        a.jobLocation,
        a.status,
        a.priority,
        a.applicationDate ? a.applicationDate.toISOString().slice(0, 10) : '',
        a.deadline ? a.deadline.toISOString().slice(0, 10) : '',
        a.salaryRange,
        a.stipend,
        a.currency,
        a.applicationSource,
        a.recruiterName,
        a.recruiterEmail,
        a.tags.map((t) => t.name).join('; '),
        a.jobPostingUrl,
      ]
        .map(escapeCsvCell)
        .join(',')
    );

    const csv = [headers.join(','), ...rows].join('\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="careertrack-applications.csv"');
    res.send(csv);
  })
);

router.post(
  '/',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.userId!;
    const data = applicationBodySchema.parse(req.body);

    const companyId = await resolveCompanyId(
      userId,
      data.companyName,
      data.companyId ?? null,
      data.companyWebsite ?? null,
      data.jobLocation ?? null
    );

    if (data.resumeId) {
      const ownedResume = await prisma.resume.findFirst({
        where: { id: data.resumeId, userId },
        select: { id: true },
      });
      if (!ownedResume) {
        throw new AppError('Selected resume not found', 404);
      }
    }

    const tagConnect = await resolveTags(userId, data.tags);

    const application = await prisma.$transaction(async (tx) => {
      const created = await tx.application.create({
        data: {
          userId,
          companyId,
          resumeId: data.resumeId,
          companyName: data.companyName,
          jobTitle: data.jobTitle,
          jobDescription: data.jobDescription,
          jobType: data.jobType,
          jobLocation: data.jobLocation,
          workMode: data.workMode,
          companyWebsite: data.companyWebsite,
          jobPostingUrl: data.jobPostingUrl,
          applicationSource: data.applicationSource,
          applicationDate: data.applicationDate,
          deadline: data.deadline,
          salaryMin: data.salaryMin ?? null,
          salaryMax: data.salaryMax ?? null,
          salaryRange: data.salaryRange,
          stipend: data.stipend,
          currency: data.currency,
          status: data.status,
          customStatusLabel: data.customStatusLabel,
          priority: data.priority,
          recruiterName: data.recruiterName,
          recruiterEmail: data.recruiterEmail,
          recruiterPhone: data.recruiterPhone,
          notes: data.notes,
          resumeUsed: data.resumeUsed,
          coverLetter: data.coverLetter,
          nextFollowUpDate: data.nextFollowUpDate,
          kanbanOrder: data.kanbanOrder ?? 0,
          firstResponseAt: RESPONSE_STATUSES.has(data.status) ? new Date() : null,
          tags: tagConnect.length > 0 ? { connect: tagConnect } : undefined,
        },
        include: {
          company: true,
          resume: true,
          tags: true,
        },
      });

      await tx.applicationStatusHistory.create({
        data: {
          applicationId: created.id,
          userId,
          fromStatus: null,
          toStatus: created.status,
          customLabel: created.customStatusLabel,
          note: 'Application created',
        },
      });

      return created;
    });

    res.status(201).json({ application });
  })
);

router.get(
  '/:id',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.userId!;
    const id = String(req.params.id);

    const application = await prisma.application.findFirst({
      where: { id, userId },
      include: {
        company: true,
        resume: true,
        tags: true,
        statusHistory: { orderBy: { changedAt: 'desc' } },
        interviews: { orderBy: { interviewDate: 'asc' } },
        assessments: { orderBy: { dueDate: 'asc' } },
        documents: {
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            title: true,
            category: true,
            originalName: true,
            mimeType: true,
            sizeBytes: true,
            version: true,
            createdAt: true,
          },
        },
        events: { orderBy: { startDate: 'asc' } },
        careerTasks: { orderBy: { createdAt: 'desc' } },
        emailEvidence: { orderBy: { receivedAt: 'desc' } },
      },
    });

    if (!application) {
      throw new AppError('Application not found', 404);
    }

    res.json({ application });
  })
);

router.put(
  '/:id',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.userId!;
    const id = String(req.params.id);
    const existing = await prisma.application.findFirst({ where: { id, userId } });
    if (!existing) {
      throw new AppError('Application not found', 404);
    }

    const data = applicationBodySchema.parse(req.body);
    const companyId = await resolveCompanyId(
      userId,
      data.companyName,
      data.companyId ?? existing.companyId,
      data.companyWebsite ?? null,
      data.jobLocation ?? null
    );

    if (data.resumeId) {
      const ownedResume = await prisma.resume.findFirst({
        where: { id: data.resumeId, userId },
        select: { id: true },
      });
      if (!ownedResume) {
        throw new AppError('Selected resume not found', 404);
      }
    }

    const tagConnect = data.tags !== undefined ? await resolveTags(userId, data.tags) : undefined;

    const updated = await prisma.$transaction(async (tx) => {
      const shouldSetFirstResponse =
        !existing.firstResponseAt && RESPONSE_STATUSES.has(data.status);

      if (existing.status !== data.status || existing.customStatusLabel !== data.customStatusLabel) {
        await tx.applicationStatusHistory.create({
          data: {
            applicationId: existing.id,
            userId,
            fromStatus: existing.status,
            toStatus: data.status,
            customLabel: data.customStatusLabel,
            note: 'Status updated via edit',
          },
        });
      }

      return tx.application.update({
        where: { id: existing.id },
        data: {
          companyId,
          resumeId: data.resumeId,
          companyName: data.companyName,
          jobTitle: data.jobTitle,
          jobDescription: data.jobDescription,
          jobType: data.jobType,
          jobLocation: data.jobLocation,
          workMode: data.workMode,
          companyWebsite: data.companyWebsite,
          jobPostingUrl: data.jobPostingUrl,
          applicationSource: data.applicationSource,
          applicationDate: data.applicationDate,
          deadline: data.deadline,
          salaryMin: data.salaryMin ?? null,
          salaryMax: data.salaryMax ?? null,
          salaryRange: data.salaryRange,
          stipend: data.stipend,
          currency: data.currency,
          status: data.status,
          customStatusLabel: data.customStatusLabel,
          priority: data.priority,
          recruiterName: data.recruiterName,
          recruiterEmail: data.recruiterEmail,
          recruiterPhone: data.recruiterPhone,
          notes: data.notes,
          resumeUsed: data.resumeUsed,
          coverLetter: data.coverLetter,
          nextFollowUpDate: data.nextFollowUpDate,
          kanbanOrder: data.kanbanOrder ?? existing.kanbanOrder,
          ...(shouldSetFirstResponse ? { firstResponseAt: new Date() } : {}),
          ...(tagConnect !== undefined ? { tags: { set: tagConnect } } : {}),
        },
        include: {
          company: true,
          resume: true,
          tags: true,
          statusHistory: { orderBy: { changedAt: 'desc' } },
        },
      });
    });

    res.json({ application: updated });
  })
);

router.patch(
  '/:id/status',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.userId!;
    const id = String(req.params.id);
    const { status, customStatusLabel, note, kanbanOrder } = statusUpdateSchema.parse(req.body);

    const existing = await prisma.application.findFirst({ where: { id, userId } });
    if (!existing) {
      throw new AppError('Application not found', 404);
    }

    const updated = await prisma.$transaction(async (tx) => {
      const shouldSetFirstResponse =
        !existing.firstResponseAt && RESPONSE_STATUSES.has(status);

      if (existing.status !== status || note) {
        await tx.applicationStatusHistory.create({
          data: {
            applicationId: existing.id,
            userId,
            fromStatus: existing.status,
            toStatus: status,
            customLabel: customStatusLabel ?? null,
            note: note || `Moved from ${existing.status} to ${status}`,
          },
        });
      }

      return tx.application.update({
        where: { id: existing.id },
        data: {
          status,
          customStatusLabel: customStatusLabel ?? existing.customStatusLabel,
          ...(kanbanOrder !== undefined ? { kanbanOrder } : {}),
          ...(shouldSetFirstResponse ? { firstResponseAt: new Date() } : {}),
        },
        include: {
          company: true,
          tags: true,
          statusHistory: { orderBy: { changedAt: 'desc' } },
        },
      });
    });

    res.json({ application: updated });
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.userId!;
    const id = String(req.params.id);

    const existing = await prisma.application.findFirst({
      where: { id, userId },
      select: { id: true },
    });
    if (!existing) {
      throw new AppError('Application not found', 404);
    }

    await prisma.application.delete({ where: { id: existing.id } });
    res.json({ message: 'Application deleted successfully' });
  })
);

export default router;
