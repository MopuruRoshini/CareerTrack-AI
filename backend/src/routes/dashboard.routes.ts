import { Router, Response } from 'express';
import { prisma } from '../config/prisma.js';
import { AuthRequest, requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';

const router = Router();
router.use(requireAuth);

router.get(
  '/stats',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.userId!;
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const next14Days = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);

    const [
      applications,
      upcomingInterviewsCount,
      pendingAssessmentsCount,
      upcomingDeadlinesCount,
      activeGoals,
    ] = await Promise.all([
      prisma.application.findMany({
        where: { userId },
        select: {
          id: true,
          status: true,
          jobType: true,
          applicationDate: true,
          createdAt: true,
        },
      }),
      prisma.interview.count({
        where: { userId, interviewDate: { gte: now }, result: 'PENDING' },
      }),
      prisma.assessment.count({
        where: { userId, status: { in: ['PENDING', 'IN_PROGRESS'] } },
      }),
      prisma.application.count({
        where: {
          userId,
          deadline: { gte: now, lte: next14Days },
          status: { in: ['WISHLIST', 'PREPARING', 'APPLIED', 'ASSESSMENT', 'SHORTLISTED'] },
        },
      }),
      prisma.careerGoal.findMany({
        where: { userId, status: 'ACTIVE' },
        orderBy: { createdAt: 'desc' },
        take: 4,
      }),
    ]);

    const totalApplications = applications.length;
    const submittedThisMonth = applications.filter((a) => {
      const refDate = a.applicationDate ?? a.createdAt;
      return refDate >= startOfMonth && a.status !== 'WISHLIST' && a.status !== 'PREPARING';
    }).length;

    const statusCounts: Record<string, number> = {
      WISHLIST: 0,
      PREPARING: 0,
      APPLIED: 0,
      ASSESSMENT: 0,
      SHORTLISTED: 0,
      INTERVIEW: 0,
      OFFER: 0,
      REJECTED: 0,
      WITHDRAWN: 0,
    };

    const jobTypeCounts: Record<string, number> = {};

    for (const app of applications) {
      statusCounts[app.status] = (statusCounts[app.status] || 0) + 1;
      jobTypeCounts[app.jobType] = (jobTypeCounts[app.jobType] || 0) + 1;
    }

    const pendingApplications =
      statusCounts.WISHLIST +
      statusCounts.PREPARING +
      statusCounts.APPLIED +
      statusCounts.ASSESSMENT;
    const shortlistedApplications = statusCounts.SHORTLISTED;
    const interviewsScheduled = upcomingInterviewsCount;
    const offersReceived = statusCounts.OFFER;
    const rejectedApplications = statusCounts.REJECTED;

    const submittedTotal = applications.filter(
      (a) => a.status !== 'WISHLIST' && a.status !== 'PREPARING'
    ).length;
    const reachedInterviewOrOffer =
      statusCounts.INTERVIEW + statusCounts.OFFER;

    const interviewConversionRate =
      submittedTotal > 0
        ? Number(((reachedInterviewOrOffer / submittedTotal) * 100).toFixed(1))
        : 0;
    const offerConversionRate =
      submittedTotal > 0 ? Number(((offersReceived / submittedTotal) * 100).toFixed(1)) : 0;

    res.json({
      stats: {
        totalApplications,
        submittedThisMonth,
        pendingApplications,
        shortlistedApplications,
        interviewsScheduled,
        pendingAssessments: pendingAssessmentsCount,
        offersReceived,
        rejectedApplications,
        upcomingDeadlines: upcomingDeadlinesCount,
        interviewConversionRate,
        offerConversionRate,
      },
      byStatus: Object.entries(statusCounts).map(([status, count]) => ({ status, count })),
      byJobType: Object.entries(jobTypeCounts).map(([jobType, count]) => ({ jobType, count })),
      weeklyGoals: activeGoals,
    });
  })
);

router.get(
  '/activity',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.userId!;
    const now = new Date();
    const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1);

    const [applications, recentApplications] = await Promise.all([
      prisma.application.findMany({
        where: { userId, createdAt: { gte: sixMonthsAgo } },
        select: { applicationDate: true, createdAt: true, status: true },
        orderBy: { createdAt: 'asc' },
      }),
      prisma.application.findMany({
        where: { userId },
        orderBy: { updatedAt: 'desc' },
        take: 6,
        select: {
          id: true,
          companyName: true,
          jobTitle: true,
          status: true,
          jobType: true,
          workMode: true,
          applicationDate: true,
          deadline: true,
          updatedAt: true,
        },
      }),
    ]);

    const monthlyMap = new Map<string, { month: string; applications: number; interviews: number; offers: number }>();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleString('en-US', { month: 'short', year: '2-digit' });
      monthlyMap.set(key, { month: label, applications: 0, interviews: 0, offers: 0 });
    }

    for (const app of applications) {
      const ref = app.applicationDate ?? app.createdAt;
      const key = `${ref.getFullYear()}-${String(ref.getMonth() + 1).padStart(2, '0')}`;
      const bucket = monthlyMap.get(key);
      if (bucket) {
        bucket.applications += 1;
        if (app.status === 'INTERVIEW') bucket.interviews += 1;
        if (app.status === 'OFFER') bucket.offers += 1;
      }
    }

    // Daily trend for last 14 days
    const dailyMap = new Map<string, { date: string; count: number }>();
    for (let i = 13; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
      const key = d.toISOString().slice(0, 10);
      dailyMap.set(key, { date: key.slice(5), count: 0 });
    }
    for (const app of applications) {
      const ref = (app.applicationDate ?? app.createdAt).toISOString().slice(0, 10);
      const bucket = dailyMap.get(ref);
      if (bucket) bucket.count += 1;
    }

    res.json({
      monthlyActivity: Array.from(monthlyMap.values()),
      applicationsOverTime: Array.from(dailyMap.values()),
      recentApplications,
    });
  })
);

router.get(
  '/upcoming',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.userId!;
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    const [
      upcomingInterviews,
      pendingAssessments,
      todaysTasks,
      upcomingDeadlines,
      recentNotifications,
    ] = await Promise.all([
      prisma.interview.findMany({
        where: { userId, interviewDate: { gte: startOfToday }, result: 'PENDING' },
        orderBy: { interviewDate: 'asc' },
        take: 5,
        include: { application: { select: { id: true, companyName: true, jobTitle: true } } },
      }),
      prisma.assessment.findMany({
        where: { userId, status: { in: ['PENDING', 'IN_PROGRESS'] } },
        orderBy: { dueDate: 'asc' },
        take: 5,
        include: { application: { select: { id: true, companyName: true, jobTitle: true } } },
      }),
      prisma.careerTask.findMany({
        where: {
          userId,
          completed: false,
          OR: [{ dueDate: null }, { dueDate: { lte: endOfToday } }],
        },
        orderBy: [{ priority: 'desc' }, { dueDate: 'asc' }],
        take: 6,
      }),
      prisma.application.findMany({
        where: {
          userId,
          deadline: { gte: startOfToday },
          status: { in: ['WISHLIST', 'PREPARING', 'APPLIED', 'ASSESSMENT', 'SHORTLISTED'] },
        },
        orderBy: { deadline: 'asc' },
        take: 5,
        select: { id: true, companyName: true, jobTitle: true, deadline: true, status: true },
      }),
      prisma.notification.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 5,
      }),
    ]);

    res.json({
      upcomingInterviews,
      pendingAssessments,
      todaysTasks,
      upcomingDeadlines,
      recentNotifications,
    });
  })
);

export default router;
