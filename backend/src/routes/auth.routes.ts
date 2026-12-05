import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { Router, Response } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { AuthRequest, requireAuth } from '../middleware/auth.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';

const router = Router();

const userSelect = {
  id: true,
  email: true,
  name: true,
  headline: true,
  bio: true,
  location: true,
  targetRole: true,
  targetSalary: true,
  portfolioUrl: true,
  linkedinUrl: true,
  githubUrl: true,
  themePreference: true,
  notificationsEnabled: true,
  emailRemindersEnabled: true,
  deadlineReminderDays: true,
  createdAt: true,
  updatedAt: true,
};

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  email: z.string().trim().email('Valid email address is required').toLowerCase(),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  targetRole: z.string().trim().max(120).optional(),
});

const loginSchema = z.object({
  email: z.string().trim().email('Valid email address is required').toLowerCase(),
  password: z.string().min(1, 'Password is required'),
});

const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Valid email address is required').toLowerCase(),
});

const resetPasswordSchema = z.object({
  token: z.string().min(10, 'Invalid reset token'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(8, 'New password must be at least 8 characters').max(128),
});

function signToken(userId: string, email: string): string {
  return jwt.sign({ sub: userId, email }, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
}

router.post(
  '/register',
  asyncHandler(async (req, res: Response) => {
    const parsed = registerSchema.parse(req.body);

    const existing = await prisma.user.findUnique({ where: { email: parsed.email } });
    if (existing) {
      throw new AppError('An account with this email already exists', 409);
    }

    const passwordHash = await bcrypt.hash(parsed.password, 12);
    const user = await prisma.user.create({
      data: {
        name: parsed.name,
        email: parsed.email,
        passwordHash,
        targetRole: parsed.targetRole || null,
      },
      select: userSelect,
    });

    const token = signToken(user.id, user.email);
    res.status(201).json({ user, token });
  })
);

router.post(
  '/login',
  asyncHandler(async (req, res: Response) => {
    const parsed = loginSchema.parse(req.body);

    const userRecord = await prisma.user.findUnique({
      where: { email: parsed.email },
    });

    if (!userRecord) {
      throw new AppError('Invalid email or password', 401);
    }

    const isValid = await bcrypt.compare(parsed.password, userRecord.passwordHash);
    if (!isValid) {
      throw new AppError('Invalid email or password', 401);
    }

    const user = await prisma.user.findUnique({
      where: { id: userRecord.id },
      select: userSelect,
    });

    const token = signToken(userRecord.id, userRecord.email);
    res.json({ user, token });
  })
);

router.post('/logout', (_req, res: Response) => {
  res.json({ message: 'Logged out successfully' });
});

router.get(
  '/me',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const user = await prisma.user.findUnique({
      where: { id: req.userId },
      select: userSelect,
    });
    if (!user) {
      throw new AppError('User not found', 404);
    }
    res.json({ user });
  })
);

router.post(
  '/forgot-password',
  asyncHandler(async (req, res: Response) => {
    const { email } = forgotPasswordSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { email } });

    let devResetToken: string | undefined;
    if (user) {
      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

      await prisma.user.update({
        where: { id: user.id },
        data: {
          resetTokenHash: tokenHash,
          resetTokenExpiresAt: expiresAt,
        },
      });

      if (env.NODE_ENV !== 'production') {
        devResetToken = rawToken;
      }
    }

    res.json({
      message: 'If an account exists for that email, password reset instructions have been generated.',
      ...(devResetToken ? { devResetToken } : {}),
    });
  })
);

router.post(
  '/reset-password',
  asyncHandler(async (req, res: Response) => {
    const { token, password } = resetPasswordSchema.parse(req.body);
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');

    const user = await prisma.user.findFirst({
      where: {
        resetTokenHash: tokenHash,
        resetTokenExpiresAt: { gt: new Date() },
      },
    });

    if (!user) {
      throw new AppError('Reset token is invalid or has expired', 400);
    }

    const passwordHash = await bcrypt.hash(password, 12);
    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        resetTokenHash: null,
        resetTokenExpiresAt: null,
      },
    });

    res.json({ message: 'Password has been reset successfully. You can now log in.' });
  })
);

router.post(
  '/change-password',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { currentPassword, newPassword } = changePasswordSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!user) {
      throw new AppError('User not found', 404);
    }

    const isMatch = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!isMatch) {
      throw new AppError('Current password is incorrect', 400);
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash },
    });

    res.json({ message: 'Password updated successfully' });
  })
);

export default router;
