import { JobType, Prisma } from '@prisma/client';
import { Router, Response } from 'express';
import { prisma } from '../config/prisma.js';
import { AuthRequest, requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';

const router = Router();
router.use(requireAuth);

function buildWhere(userId: string, query: Record<string, unknown>): Prisma.ApplicationWhereInput {
  const jobType = typeof query.jobType === 'string' && query.jobType !== 'ALL' ? query.jobType : '';
  const startDate = typeof query.startDate === 'string' && query.startDate ? new Date(query.startDate) : null;
  const endDate = typeof query.endDate === 'string' && query.endDate ? new Date(query.endDate) : null;

  const dateFilter: Prisma.DateTimeFilter = {};
  if (startDate && !Number.isNaN(startDate.getTime())) dateFilter.gte = startDate;
  if (endDate && !Number.isNaN(endDate.getTime())) {
    const end = new Date(endDate);
    end.setHours(23, 59, 59, 999);
    dateFilter.lte = end;
  }

  return {
    userId,
    ...(jobType ? { jobType: jobType as JobType } : {}),
    ...(Object.keys(dateFilter).length > 0 ? { createdAt: dateFilter } : {}),
  };
}

function getIsoWeekLabel(date: Date): string {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

router.get(
  '/overview',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.userId!;
    const where = buildWhere(userId, req.query as Record<string, unknown>);

    const apps = await prisma.application.findMany({
      where,
      include: {
        _count: { select: { interviews: true } },
      },
    });

    const totalApplications = apps.length;
    const submittedApps = apps.filter(
      (a) => a.status !== 'WISHLIST' && a.status !== 'PREPARING'
    );
    const submittedCount = submittedApps.length;

    const reachedInterview = apps.filter(
      (a) => a.status === 'INTERVIEW' || a.status === 'OFFER' || a._count.interviews > 0
    );
    const offers = apps.filter((a) => a.status === 'OFFER');
    const rejected = apps.filter((a) => a.status === 'REJECTED');

    const appToInterviewConversion =
      submittedCount > 0
        ? Number(((reachedInterview.length / submittedCount) * 100).toFixed(1))
        : 0;

    const interviewToOfferConversion =
      reachedInterview.length > 0
        ? Number(((offers.length / reachedInterview.length) * 100).toFixed(1))
        : 0;

    const rejectionPercentage =
      submittedCount > 0 ? Number(((rejected.length / submittedCount) * 100).toFixed(1)) : 0;

    // Average response time in days
    const responseDurations: number[] = [];
    for (const app of apps) {
      if (app.firstResponseAt) {
        const start = app.applicationDate ?? app.createdAt;
        const diffDays = Math.max(
          0,
          (app.firstResponseAt.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)
        );
        responseDurations.push(diffDays);
      }
    }
    const averageResponseDays =
      responseDurations.length > 0
        ? Number(
            (
              responseDurations.reduce((sum, val) => sum + val, 0) / responseDurations.length
            ).toFixed(1)
          )
        : null;

    // Most applied roles
    const roleMap = new Map<string, number>();
    const companyMap = new Map<string, number>();
    const sourceMap = new Map<
      string,
      { source: string; total: number; interviews: number; offers: number; rejected: number }
    >();

    for (const app of apps) {
      const role = app.jobTitle.trim();
      roleMap.set(role, (roleMap.get(role) || 0) + 1);

      const comp = app.companyName.trim();
      companyMap.set(comp, (companyMap.get(comp) || 0) + 1);

      const src = (app.applicationSource || 'Direct / Unspecified').trim();
      const entry = sourceMap.get(src) || {
        source: src,
        total: 0,
        interviews: 0,
        offers: 0,
        rejected: 0,
      };
      entry.total += 1;
      if (app.status === 'INTERVIEW' || app.status === 'OFFER' || app._count.interviews > 0) {
        entry.interviews += 1;
      }
      if (app.status === 'OFFER') entry.offers += 1;
      if (app.status === 'REJECTED') entry.rejected += 1;
      sourceMap.set(src, entry);
    }

    const mostAppliedRoles = Array.from(roleMap.entries())
      .map(([role, count]) => ({ role, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

    const mostTargetedCompanies = Array.from(companyMap.entries())
      .map(([company, count]) => ({ company, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

    const sourcePerformance = Array.from(sourceMap.values())
      .map((s) => ({
        ...s,
        interviewRate: s.total > 0 ? Number(((s.interviews / s.total) * 100).toFixed(1)) : 0,
        offerRate: s.total > 0 ? Number(((s.offers / s.total) * 100).toFixed(1)) : 0,
      }))
      .sort((a, b) => b.total - a.total);

    res.json({
      overview: {
        totalApplications,
        submittedCount,
        interviewCount: reachedInterview.length,
        offerCount: offers.length,
        rejectedCount: rejected.length,
        appToInterviewConversion,
        interviewToOfferConversion,
        rejectionPercentage,
        averageResponseDays,
      },
      mostAppliedRoles,
      mostTargetedCompanies,
      sourcePerformance,
    });
  })
);

router.get(
  '/applications',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.userId!;
    const where = buildWhere(userId, req.query as Record<string, unknown>);

    const apps = await prisma.application.findMany({
      where,
      orderBy: { createdAt: 'asc' },
      select: {
        applicationDate: true,
        createdAt: true,
        status: true,
        jobType: true,
        workMode: true,
      },
    });

    const weeklyMap = new Map<string, number>();
    const monthlyMap = new Map<string, number>();
    const statusMap = new Map<string, number>();
    const workModeMap = new Map<string, number>();

    for (const app of apps) {
      const ref = app.applicationDate ?? app.createdAt;
      const week = getIsoWeekLabel(ref);
      weeklyMap.set(week, (weeklyMap.get(week) || 0) + 1);

      const month = `${ref.getFullYear()}-${String(ref.getMonth() + 1).padStart(2, '0')}`;
      monthlyMap.set(month, (monthlyMap.get(month) || 0) + 1);

      statusMap.set(app.status, (statusMap.get(app.status) || 0) + 1);
      workModeMap.set(app.workMode, (workModeMap.get(app.workMode) || 0) + 1);
    }

    res.json({
      applicationsPerWeek: Array.from(weeklyMap.entries()).map(([week, count]) => ({
        week,
        count,
      })),
      applicationsPerMonth: Array.from(monthlyMap.entries()).map(([month, count]) => ({
        month,
        count,
      })),
      byStatus: Array.from(statusMap.entries()).map(([status, count]) => ({ status, count })),
      byWorkMode: Array.from(workModeMap.entries()).map(([workMode, count]) => ({
        workMode,
        count,
      })),
    });
  })
);

router.get(
  '/conversion',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.userId!;
    const where = buildWhere(userId, req.query as Record<string, unknown>);

    const apps = await prisma.application.findMany({
      where,
      include: {
        statusHistory: { select: { toStatus: true } },
        _count: { select: { interviews: true, assessments: true } },
      },
    });

    const total = apps.length;
    const applied = apps.filter((a) => a.status !== 'WISHLIST' && a.status !== 'PREPARING').length;
    const assessment = apps.filter(
      (a) =>
        a._count.assessments > 0 ||
        a.status === 'ASSESSMENT' ||
        a.statusHistory.some((h) => h.toStatus === 'ASSESSMENT')
    ).length;
    const shortlisted = apps.filter(
      (a) =>
        a.status === 'SHORTLISTED' ||
        a.statusHistory.some((h) => h.toStatus === 'SHORTLISTED')
    ).length;
    const interview = apps.filter(
      (a) =>
        a._count.interviews > 0 ||
        a.status === 'INTERVIEW' ||
        a.status === 'OFFER' ||
        a.statusHistory.some((h) => h.toStatus === 'INTERVIEW')
    ).length;
    const offer = apps.filter((a) => a.status === 'OFFER').length;

    res.json({
      funnel: [
        { stage: 'Tracked', count: total },
        { stage: 'Applied', count: applied },
        { stage: 'Assessment', count: assessment },
        { stage: 'Shortlisted', count: shortlisted },
        { stage: 'Interview', count: interview },
        { stage: 'Offer', count: offer },
      ],
    });
  })
);

export default router;
