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

const companySchema = z.object({
  name: z.string().trim().min(1, 'Company name is required').max(150),
  industry: optionalString,
  website: optionalString,
  careersPage: optionalString,
  location: optionalString,
  recruiterName: optionalString,
  recruiterEmail: optionalString,
  recruiterPhone: optionalString,
  notes: optionalString,
});

router.get(
  '/',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.userId!;
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

    const companies = await prisma.company.findMany({
      where: {
        userId,
        ...(search
          ? {
              OR: [
                { name: { contains: search, mode: 'insensitive' } },
                { industry: { contains: search, mode: 'insensitive' } },
                { location: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: { name: 'asc' },
      include: {
        applications: {
          orderBy: { updatedAt: 'desc' },
          select: {
            id: true,
            jobTitle: true,
            status: true,
            jobType: true,
            applicationDate: true,
            deadline: true,
          },
        },
      },
    });

    res.json({ companies });
  })
);

router.post(
  '/',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.userId!;
    const data = companySchema.parse(req.body);

    const company = await prisma.company.create({
      data: {
        userId,
        ...data,
      },
      include: { applications: true },
    });

    res.status(201).json({ company });
  })
);

router.put(
  '/:id',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.userId!;
    const id = String(req.params.id);
    const existing = await prisma.company.findFirst({ where: { id, userId } });
    if (!existing) {
      throw new AppError('Company not found', 404);
    }

    const data = companySchema.parse(req.body);
    const company = await prisma.company.update({
      where: { id: existing.id },
      data,
      include: {
        applications: {
          orderBy: { updatedAt: 'desc' },
          select: {
            id: true,
            jobTitle: true,
            status: true,
            jobType: true,
            applicationDate: true,
            deadline: true,
          },
        },
      },
    });

    res.json({ company });
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.userId!;
    const id = String(req.params.id);
    const existing = await prisma.company.findFirst({ where: { id, userId } });
    if (!existing) {
      throw new AppError('Company not found', 404);
    }
    await prisma.company.delete({ where: { id: existing.id } });
    res.json({ message: 'Company deleted successfully' });
  })
);

export default router;
