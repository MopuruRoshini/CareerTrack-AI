import { Router, Response } from 'express';
import fs from 'fs';
import multer from 'multer';
import os from 'os';
import path from 'path';
import { z } from 'zod';
import {
  ApplicationStatus,
  JobType,
  OpportunityPaidStatus,
  Priority,
  Prisma,
  WorkMode,
} from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { AuthRequest, requireAuth } from '../middleware/auth.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';
import { extractDocumentText } from '../utils/extractText.js';
import {
  evaluateEligibility,
  extractOpportunityDetails,
  ParsedOpportunityInput,
} from '../services/eligibilityService.js';

const router = Router();
router.use(requireAuth);

const jdUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => {
      const tmpDir = path.join(os.tmpdir(), 'careertrack-jd-uploads');
      fs.mkdirSync(tmpDir, { recursive: true });
      cb(null, tmpDir);
    },
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      cb(null, `${Date.now()}-${Math.random().toString(36).slice(2)}${ext}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!['.pdf', '.docx', '.doc', '.txt'].includes(ext)) {
      cb(new AppError('Only PDF, DOCX, DOC, or TXT job description files are allowed.', 400));
      return;
    }
    cb(null, true);
  },
});

const optionalNullableString = z
  .union([z.string(), z.null(), z.undefined()])
  .transform((v) => (typeof v === 'string' && v.trim() ? v.trim() : null));

const studentProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  degree: optionalNullableString,
  branch: optionalNullableString,
  college: optionalNullableString,
  graduationYear: z.union([z.coerce.number().int().min(2000).max(2040), z.null()]).optional(),
  cgpa: z.union([z.coerce.number().min(0).max(10), z.null()]).optional(),
  cgpaScale: z.coerce.number().min(4).max(10).optional().default(10),
  activeBacklogs: z.coerce.number().int().min(0).max(50).optional().default(0),
  backlogHistoryCount: z.coerce.number().int().min(0).max(50).optional().default(0),
  technicalSkills: z.array(z.string().trim().min(1)).optional().default([]),
  certifications: z.array(z.string().trim().min(1)).optional().default([]),
  projects: z
    .array(
      z.object({
        title: z.string().trim().min(1),
        description: z.string().optional().default(''),
        techStack: z.union([z.array(z.string()), z.string()]).optional().default([]),
        url: z.string().optional().nullable(),
      })
    )
    .optional(),
  internshipExperience: z
    .array(
      z.object({
        company: z.string().trim().min(1),
        role: z.string().trim().min(1),
        durationMonths: z.coerce.number().min(0).max(120),
        paid: z.boolean().optional().default(true),
        description: z.string().optional().default(''),
      })
    )
    .optional(),
  preferredRoles: z.array(z.string().trim().min(1)).optional().default([]),
  preferredWorkMode: z.nativeEnum(WorkMode).nullable().optional(),
  paidInternshipOnly: z.boolean().optional().default(true),
  minExpectedStipend: z.union([z.coerce.number().int().min(0), z.null()]).optional(),
  stipendCurrency: z.string().trim().min(1).max(10).optional().default('INR'),
});

const opportunityInputSchema = z.object({
  company: z.string().trim().min(1),
  role: z.string().trim().min(1),
  sourceType: z.string().optional().default('MANUAL'),
  applicationUrl: optionalNullableString,
  rawDescription: optionalNullableString,
  jobType: z.nativeEnum(JobType).optional().default(JobType.INTERNSHIP),
  allowedDegrees: z.array(z.string().trim().min(1)).optional().default([]),
  allowedBranches: z.array(z.string().trim().min(1)).optional().default([]),
  allowedGradYears: z.array(z.coerce.number().int()).optional().default([]),
  minCgpa: z.union([z.coerce.number().min(0).max(10), z.null()]).optional(),
  maxBacklogsAllowed: z.union([z.coerce.number().int().min(0).max(50), z.null()]).optional(),
  requiredSkills: z.array(z.string().trim().min(1)).optional().default([]),
  preferredSkills: z.array(z.string().trim().min(1)).optional().default([]),
  experienceRequired: optionalNullableString,
  minExperienceMonths: z.union([z.coerce.number().int().min(0), z.null()]).optional(),
  internshipDuration: optionalNullableString,
  durationMonths: z.union([z.coerce.number().int().min(0), z.null()]).optional(),
  stipendText: optionalNullableString,
  stipendMin: z.union([z.coerce.number().int().min(0), z.null()]).optional(),
  stipendMax: z.union([z.coerce.number().int().min(0), z.null()]).optional(),
  currency: z.string().optional().default('INR'),
  paidStatus: z.nativeEnum(OpportunityPaidStatus).optional().default(OpportunityPaidStatus.STIPEND_UNKNOWN),
  location: optionalNullableString,
  workMode: z.nativeEnum(WorkMode).nullable().optional(),
  deadline: optionalNullableString,
  isSaved: z.boolean().optional().default(true),
});

async function getOrCreateStudentProfile(userId: string) {
  let profile = await prisma.studentProfile.findUnique({ where: { userId } });
  if (!profile) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { name: true, targetRole: true },
    });
    profile = await prisma.studentProfile.create({
      data: {
        userId,
        fullName: user?.name || 'Student',
        preferredRoles: user?.targetRole ? [user.targetRole] : [],
      },
    });
  }
  return profile;
}

function parseOptionalDate(val?: string | null): Date | null {
  if (!val) return null;
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? null : d;
}

router.get(
  '/profile',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const profile = await getOrCreateStudentProfile(req.userId!);
    res.json({ profile });
  })
);

router.put(
  '/profile',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const data = studentProfileSchema.parse(req.body);
    await getOrCreateStudentProfile(req.userId!);

    const profile = await prisma.studentProfile.update({
      where: { userId: req.userId! },
      data: {
        fullName: data.fullName,
        degree: data.degree ?? null,
        branch: data.branch ?? null,
        college: data.college ?? null,
        graduationYear: data.graduationYear ?? null,
        cgpa: data.cgpa ?? null,
        cgpaScale: data.cgpaScale,
        activeBacklogs: data.activeBacklogs,
        backlogHistoryCount: data.backlogHistoryCount,
        technicalSkills: data.technicalSkills,
        certifications: data.certifications,
        projects: (data.projects ?? Prisma.JsonNull) as Prisma.InputJsonValue,
        internshipExperience: (data.internshipExperience ?? Prisma.JsonNull) as Prisma.InputJsonValue,
        preferredRoles: data.preferredRoles,
        preferredWorkMode: data.preferredWorkMode ?? null,
        paidInternshipOnly: data.paidInternshipOnly,
        minExpectedStipend: data.minExpectedStipend ?? null,
        stipendCurrency: data.stipendCurrency,
      },
    });

    res.json({ profile });
  })
);

router.get(
  '/opportunities',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const paidFilter = typeof req.query.paidStatus === 'string' ? req.query.paidStatus : undefined;
    const workMode = typeof req.query.workMode === 'string' ? req.query.workMode : undefined;
    const minStipend = req.query.minStipend ? Number(req.query.minStipend) : undefined;
    const maxStipend = req.query.maxStipend ? Number(req.query.maxStipend) : undefined;
    const maxDurationMonths = req.query.maxDurationMonths ? Number(req.query.maxDurationMonths) : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : undefined;

    const where: Prisma.OpportunityWhereInput = { userId: req.userId! };
    if (paidFilter && ['PAID', 'UNPAID', 'STIPEND_UNKNOWN'].includes(paidFilter)) {
      where.paidStatus = paidFilter as OpportunityPaidStatus;
    }
    if (workMode && ['REMOTE', 'HYBRID', 'ONSITE'].includes(workMode)) {
      where.workMode = workMode as WorkMode;
    }
    if (minStipend !== undefined && !Number.isNaN(minStipend)) {
      where.stipendMax = { gte: minStipend };
    }
    if (maxStipend !== undefined && !Number.isNaN(maxStipend)) {
      where.stipendMin = { lte: maxStipend };
    }
    if (maxDurationMonths !== undefined && !Number.isNaN(maxDurationMonths)) {
      where.durationMonths = { lte: maxDurationMonths };
    }
    if (search) {
      where.OR = [
        { company: { contains: search, mode: 'insensitive' } },
        { role: { contains: search, mode: 'insensitive' } },
        { location: { contains: search, mode: 'insensitive' } },
      ];
    }

    const items = await prisma.opportunity.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }],
    });

    // Prioritize PAID internships in recommendations ahead of unknown/unpaid
    const paidRank: Record<OpportunityPaidStatus, number> = {
      PAID: 0,
      STIPEND_UNKNOWN: 1,
      UNPAID: 2,
    };
    items.sort((a, b) => {
      const rankDiff = paidRank[a.paidStatus] - paidRank[b.paidStatus];
      if (rankDiff !== 0) return rankDiff;
      return (b.stipendMax || 0) - (a.stipendMax || 0);
    });

    res.json({ opportunities: items });
  })
);

router.post(
  '/opportunities/extract',
  jdUpload.single('file'),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const file = req.file;
    try {
      let rawDescription = typeof req.body.rawDescription === 'string' ? req.body.rawDescription : '';
      const applicationUrl = typeof req.body.applicationUrl === 'string' ? req.body.applicationUrl.trim() : undefined;
      let sourceType = typeof req.body.sourceType === 'string' ? req.body.sourceType : 'PASTED';
      const useAi = req.body.useAi !== 'false' && req.body.useAi !== false;

      if (file) {
        sourceType = 'DOCUMENT';
        const ext = path.extname(file.originalname).toLowerCase();
        if (ext === '.txt') {
          rawDescription = fs.readFileSync(file.path, 'utf-8').slice(0, 25000);
        } else {
          rawDescription = await extractDocumentText(file.path, file.originalname);
        }
        if (!rawDescription.trim()) {
          throw new AppError('Could not extract readable text from uploaded document.', 400);
        }
      }

      if (!rawDescription.trim() && !applicationUrl) {
        throw new AppError('Provide a job description, application URL, or upload a JD file.', 400);
      }

      const { extracted, warnings, modelUsed } = await extractOpportunityDetails({
        rawDescription,
        applicationUrl,
        sourceType,
        useAi,
        overrides: {
          company: typeof req.body.company === 'string' ? req.body.company : undefined,
          role: typeof req.body.role === 'string' ? req.body.role : undefined,
        },
      });

      res.json({ extracted, warnings, modelUsed });
    } finally {
      if (file && fs.existsSync(file.path)) {
        fs.unlinkSync(file.path);
      }
    }
  })
);

router.post(
  '/opportunities',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const data = opportunityInputSchema.parse(req.body);
    const opportunity = await prisma.opportunity.create({
      data: {
        userId: req.userId!,
        company: data.company,
        role: data.role,
        sourceType: data.sourceType,
        applicationUrl: data.applicationUrl ?? null,
        rawDescription: data.rawDescription ?? null,
        jobType: data.jobType,
        allowedDegrees: data.allowedDegrees,
        allowedBranches: data.allowedBranches,
        allowedGradYears: data.allowedGradYears,
        minCgpa: data.minCgpa ?? null,
        maxBacklogsAllowed: data.maxBacklogsAllowed ?? null,
        requiredSkills: data.requiredSkills,
        preferredSkills: data.preferredSkills,
        experienceRequired: data.experienceRequired ?? null,
        minExperienceMonths: data.minExperienceMonths ?? null,
        internshipDuration: data.internshipDuration ?? null,
        durationMonths: data.durationMonths ?? null,
        stipendText: data.stipendText ?? null,
        stipendMin: data.stipendMin ?? null,
        stipendMax: data.stipendMax ?? null,
        currency: data.currency,
        paidStatus: data.paidStatus,
        location: data.location ?? null,
        workMode: data.workMode ?? null,
        deadline: parseOptionalDate(data.deadline),
        isSaved: data.isSaved,
      },
    });
    res.status(201).json({ opportunity });
  })
);

router.delete(
  '/opportunities/:id',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const existing = await prisma.opportunity.findFirst({
      where: { id: String(req.params.id), userId: req.userId! },
    });
    if (!existing) throw new AppError('Opportunity not found', 404);
    await prisma.opportunity.delete({ where: { id: existing.id } });
    res.json({ deleted: true });
  })
);

router.post(
  '/check',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const schema = z.object({
      opportunityId: z.string().optional(),
      applicationId: z.string().optional(),
      rawDescription: z.string().optional(),
      applicationUrl: z.string().optional().nullable(),
      saveOpportunity: z.boolean().optional().default(true),
      useAi: z.boolean().optional().default(true),
      opportunity: opportunityInputSchema.partial().optional(),
    });

    const body = schema.parse(req.body);
    const profile = await getOrCreateStudentProfile(req.userId!);

    let oppRecord: Awaited<ReturnType<typeof prisma.opportunity.findFirst>> = null;
    let parsedOpp: ParsedOpportunityInput;
    let warnings: string[] = [];

    if (body.opportunityId) {
      oppRecord = await prisma.opportunity.findFirst({
        where: { id: body.opportunityId, userId: req.userId! },
      });
      if (!oppRecord) throw new AppError('Saved opportunity not found', 404);
      parsedOpp = {
        company: oppRecord.company,
        role: oppRecord.role,
        sourceType: oppRecord.sourceType,
        applicationUrl: oppRecord.applicationUrl,
        rawDescription: oppRecord.rawDescription,
        jobType: oppRecord.jobType,
        allowedDegrees: oppRecord.allowedDegrees,
        allowedBranches: oppRecord.allowedBranches,
        allowedGradYears: oppRecord.allowedGradYears,
        minCgpa: oppRecord.minCgpa,
        maxBacklogsAllowed: oppRecord.maxBacklogsAllowed,
        requiredSkills: oppRecord.requiredSkills,
        preferredSkills: oppRecord.preferredSkills,
        experienceRequired: oppRecord.experienceRequired,
        minExperienceMonths: oppRecord.minExperienceMonths,
        internshipDuration: oppRecord.internshipDuration,
        durationMonths: oppRecord.durationMonths,
        stipendText: oppRecord.stipendText,
        stipendMin: oppRecord.stipendMin,
        stipendMax: oppRecord.stipendMax,
        currency: oppRecord.currency,
        paidStatus: oppRecord.paidStatus,
        location: oppRecord.location,
        workMode: oppRecord.workMode,
        deadline: oppRecord.deadline ? oppRecord.deadline.toISOString() : null,
      };
    } else if (body.applicationId) {
      const appRecord = await prisma.application.findFirst({
        where: { id: body.applicationId, userId: req.userId! },
      });
      if (!appRecord) throw new AppError('Application not found', 404);
      const result = await extractOpportunityDetails({
        rawDescription: appRecord.jobDescription || `${appRecord.jobTitle} at ${appRecord.companyName}`,
        applicationUrl: appRecord.jobPostingUrl || undefined,
        sourceType: 'APPLICATION',
        useAi: body.useAi,
        overrides: {
          company: appRecord.companyName,
          role: appRecord.jobTitle,
          jobType: appRecord.jobType,
          workMode: appRecord.workMode,
          location: appRecord.jobLocation,
          stipendText: appRecord.stipend || appRecord.salaryRange || null,
        },
      });
      parsedOpp = result.extracted;
      warnings = result.warnings;
    } else if (body.opportunity && body.opportunity.company && body.opportunity.role) {
      const validated = opportunityInputSchema.parse(body.opportunity);
      parsedOpp = {
        ...validated,
        applicationUrl: validated.applicationUrl ?? null,
        rawDescription: validated.rawDescription ?? null,
        minCgpa: validated.minCgpa ?? null,
        maxBacklogsAllowed: validated.maxBacklogsAllowed ?? null,
        experienceRequired: validated.experienceRequired ?? null,
        minExperienceMonths: validated.minExperienceMonths ?? null,
        internshipDuration: validated.internshipDuration ?? null,
        durationMonths: validated.durationMonths ?? null,
        stipendText: validated.stipendText ?? null,
        stipendMin: validated.stipendMin ?? null,
        stipendMax: validated.stipendMax ?? null,
        location: validated.location ?? null,
        workMode: validated.workMode ?? null,
        deadline: validated.deadline ?? null,
      };
    } else {
      if (!body.rawDescription?.trim() && !body.applicationUrl?.trim()) {
        throw new AppError('Provide opportunity details, text, URL, or saved opportunity ID.', 400);
      }
      const result = await extractOpportunityDetails({
        rawDescription: body.rawDescription,
        applicationUrl: body.applicationUrl || undefined,
        useAi: body.useAi,
        overrides: body.opportunity,
      });
      parsedOpp = result.extracted;
      warnings = result.warnings;
    }

    if (!oppRecord && body.saveOpportunity) {
      oppRecord = await prisma.opportunity.create({
        data: {
          userId: req.userId!,
          company: parsedOpp.company,
          role: parsedOpp.role,
          sourceType: parsedOpp.sourceType,
          applicationUrl: parsedOpp.applicationUrl ?? null,
          rawDescription: parsedOpp.rawDescription ?? null,
          jobType: parsedOpp.jobType,
          allowedDegrees: parsedOpp.allowedDegrees,
          allowedBranches: parsedOpp.allowedBranches,
          allowedGradYears: parsedOpp.allowedGradYears,
          minCgpa: parsedOpp.minCgpa,
          maxBacklogsAllowed: parsedOpp.maxBacklogsAllowed,
          requiredSkills: parsedOpp.requiredSkills,
          preferredSkills: parsedOpp.preferredSkills,
          experienceRequired: parsedOpp.experienceRequired,
          minExperienceMonths: parsedOpp.minExperienceMonths,
          internshipDuration: parsedOpp.internshipDuration,
          durationMonths: parsedOpp.durationMonths,
          stipendText: parsedOpp.stipendText,
          stipendMin: parsedOpp.stipendMin,
          stipendMax: parsedOpp.stipendMax,
          currency: parsedOpp.currency,
          paidStatus: parsedOpp.paidStatus,
          location: parsedOpp.location,
          workMode: parsedOpp.workMode,
          deadline: parseOptionalDate(parsedOpp.deadline),
          isSaved: true,
        },
      });
    }

    const evaluation = evaluateEligibility(profile, parsedOpp);

    const check = await prisma.eligibilityCheck.create({
      data: {
        userId: req.userId!,
        studentProfileId: profile.id,
        opportunityId: oppRecord?.id ?? null,
        company: parsedOpp.company,
        role: parsedOpp.role,
        overallScore: evaluation.overallScore,
        verdict: evaluation.verdict,
        degreeCompatible: evaluation.degreeCompatible,
        gradYearCompatible: evaluation.gradYearCompatible,
        cgpaCompatible: evaluation.cgpaCompatible,
        skillsMatchPercent: evaluation.skillsMatchPercent,
        experienceCompatible: evaluation.experienceCompatible,
        backlogCompatible: evaluation.backlogCompatible,
        paidClassification: evaluation.paidClassification,
        matchedSkills: evaluation.matchedSkills,
        missingSkills: evaluation.missingSkills,
        missingPreferredSkills: evaluation.missingPreferredSkills,
        failedRequirements: evaluation.failedRequirements,
        verificationNeededItems: evaluation.verificationNeededItems,
        recommendedImprovements: evaluation.recommendedImprovements,
        breakdown: evaluation.breakdown as unknown as Prisma.InputJsonValue,
        snapshotOpportunity: parsedOpp as unknown as Prisma.InputJsonValue,
      },
    });

    res.status(201).json({
      check,
      opportunity: oppRecord,
      evaluation,
      warnings,
    });
  })
);

router.get(
  '/history',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const checks = await prisma.eligibilityCheck.findMany({
      where: { userId: req.userId! },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    res.json({ checks });
  })
);

router.get(
  '/history/:id',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const check = await prisma.eligibilityCheck.findFirst({
      where: { id: String(req.params.id), userId: req.userId! },
    });
    if (!check) throw new AppError('Eligibility check not found', 404);
    res.json({ check });
  })
);

router.delete(
  '/history/:id',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const existing = await prisma.eligibilityCheck.findFirst({
      where: { id: String(req.params.id), userId: req.userId! },
    });
    if (!existing) throw new AppError('Eligibility check not found', 404);
    await prisma.eligibilityCheck.delete({ where: { id: existing.id } });
    res.json({ deleted: true });
  })
);

router.post(
  '/compare',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { opportunityIds } = z
      .object({
        opportunityIds: z.array(z.string().min(1)).min(2).max(6),
      })
      .parse(req.body);

    const profile = await getOrCreateStudentProfile(req.userId!);
    const opportunities = await prisma.opportunity.findMany({
      where: { id: { in: opportunityIds }, userId: req.userId! },
    });

    if (opportunities.length < 2) {
      throw new AppError('Select at least 2 saved opportunities to compare.', 400);
    }

    const paidPriority: Record<OpportunityPaidStatus, number> = {
      PAID: 0,
      STIPEND_UNKNOWN: 1,
      UNPAID: 2,
    };

    const comparison = opportunities
      .map((opp) => {
        const evalResult = evaluateEligibility(profile, opp);
        return {
          opportunity: opp,
          evaluation: evalResult,
        };
      })
      .sort((a, b) => {
        const scoreDiff = b.evaluation.overallScore - a.evaluation.overallScore;
        if (Math.abs(scoreDiff) > 5) return scoreDiff;
        return paidPriority[a.opportunity.paidStatus] - paidPriority[b.opportunity.paidStatus];
      });

    res.json({ comparison });
  })
);

router.post(
  '/checks/:id/add-to-applications',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const check = await prisma.eligibilityCheck.findFirst({
      where: { id: String(req.params.id), userId: req.userId! },
      include: { opportunity: true },
    });
    if (!check) throw new AppError('Eligibility check not found', 404);

    if (check.opportunity?.linkedApplicationId) {
      const existingApp = await prisma.application.findFirst({
        where: { id: check.opportunity.linkedApplicationId, userId: req.userId! },
      });
      if (existingApp) {
        return res.json({ application: existingApp, alreadyExists: true });
      }
    }

    // Also prevent duplicate company+role active application
    const duplicate = await prisma.application.findFirst({
      where: {
        userId: req.userId!,
        companyName: { equals: check.company, mode: 'insensitive' },
        jobTitle: { equals: check.role, mode: 'insensitive' },
      },
    });
    if (duplicate) {
      if (check.opportunityId) {
        await prisma.opportunity.updateMany({
          where: { id: check.opportunityId, userId: req.userId! },
          data: { linkedApplicationId: duplicate.id },
        });
      }
      return res.json({ application: duplicate, alreadyExists: true });
    }

    const snap = check.snapshotOpportunity as unknown as ParsedOpportunityInput;
    const company = await prisma.company.upsert({
      where: { userId_name: { userId: req.userId!, name: check.company } },
      update: {},
      create: { userId: req.userId!, name: check.company, location: snap?.location || null },
    });

    const application = await prisma.application.create({
      data: {
        userId: req.userId!,
        companyId: company.id,
        companyName: check.company,
        jobTitle: check.role,
        jobDescription: snap?.rawDescription || null,
        jobType: snap?.jobType || JobType.INTERNSHIP,
        jobLocation: snap?.location || null,
        workMode: snap?.workMode || WorkMode.HYBRID,
        jobPostingUrl: snap?.applicationUrl || null,
        applicationSource: 'Eligibility Checker',
        deadline: parseOptionalDate(snap?.deadline),
        stipend: snap?.stipendText || null,
        currency: snap?.currency || 'INR',
        status: ApplicationStatus.PREPARING,
        priority: Priority.MEDIUM,
        notes: `Added from Eligibility Check (${check.verdict}, ${check.overallScore}% match).`,
        statusHistory: {
          create: {
            userId: req.userId!,
            toStatus: ApplicationStatus.PREPARING,
            note: 'Added from Internship Eligibility Checker',
          },
        },
      },
    });

    if (check.opportunityId) {
      await prisma.opportunity.updateMany({
        where: { id: check.opportunityId, userId: req.userId! },
        data: { linkedApplicationId: application.id },
      });
    }

    res.status(201).json({ application, alreadyExists: false });
  })
);

router.get(
  '/checks/:id/export',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const check = await prisma.eligibilityCheck.findFirst({
      where: { id: String(req.params.id), userId: req.userId! },
    });
    if (!check) throw new AppError('Eligibility check not found', 404);

    const format = req.query.format === 'json' ? 'json' : 'md';
    const safeFile = `${check.company}-${check.role}`.replace(/[^a-z0-9-_]+/gi, '_').toLowerCase();

    if (format === 'json') {
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Content-Disposition', `attachment; filename="eligibility-${safeFile}.json"`);
      return res.send(JSON.stringify(check, null, 2));
    }

    const lines = [
      `# CareerTrack AI — Eligibility Report`,
      ``,
      `- **Company:** ${check.company}`,
      `- **Role:** ${check.role}`,
      `- **Verdict:** ${check.verdict} (${check.overallScore}%)`,
      `- **Skills Match:** ${check.skillsMatchPercent}%`,
      `- **Compensation Classification:** ${check.paidClassification}`,
      `- **Checked At:** ${check.createdAt.toISOString()}`,
      ``,
      `## Compatibility Matrix`,
      `- Degree: ${check.degreeCompatible}`,
      `- Graduation Year: ${check.gradYearCompatible}`,
      `- CGPA: ${check.cgpaCompatible}`,
      `- Experience: ${check.experienceCompatible}`,
      `- Backlogs: ${check.backlogCompatible}`,
      ``,
      `## Matched Skills`,
      check.matchedSkills.length ? check.matchedSkills.map((s) => `- ${s}`).join('\n') : `- None`,
      ``,
      `## Missing Required Skills`,
      check.missingSkills.length ? check.missingSkills.map((s) => `- ${s}`).join('\n') : `- None`,
      ``,
      `## Failed Requirements`,
      check.failedRequirements.length ? check.failedRequirements.map((f) => `- ${f}`).join('\n') : `- None`,
      ``,
      `## Items Needing Verification`,
      check.verificationNeededItems.length
        ? check.verificationNeededItems.map((v) => `- ${v}`).join('\n')
        : `- None`,
      ``,
      `## Recommended Improvements`,
      check.recommendedImprovements.map((r) => `- ${r}`).join('\n'),
    ];

    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="eligibility-${safeFile}.md"`);
    return res.send(lines.join('\n'));
  })
);

export default router;
