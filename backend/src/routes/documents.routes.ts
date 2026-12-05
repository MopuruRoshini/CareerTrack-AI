import fs from 'fs';
import path from 'path';
import { DocumentCategory } from '@prisma/client';
import { Router, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { AuthRequest, requireAuth } from '../middleware/auth.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';
import { uploadDocument } from '../middleware/upload.js';
import { extractDocumentText } from '../utils/extractText.js';

const router = Router();
router.use(requireAuth);

const resumeMetaSchema = z.object({
  title: z.string().trim().min(1, 'Resume title is required').max(150),
  versionLabel: z.string().trim().min(1).max(40).default('v1.0'),
  targetRole: z.string().trim().max(120).optional().nullable(),
  summaryText: z.string().trim().max(10000).optional().nullable(),
  extractedText: z.string().trim().max(30000).optional().nullable(),
  isDefault: z.boolean().optional(),
});

router.get(
  '/',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.userId!;
    const category = typeof req.query.category === 'string' ? req.query.category : '';

    const [documents, resumes] = await Promise.all([
      prisma.document.findMany({
        where: {
          userId,
          ...(category && category !== 'ALL' ? { category: category as DocumentCategory } : {}),
        },
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          title: true,
          category: true,
          originalName: true,
          mimeType: true,
          sizeBytes: true,
          version: true,
          extractedText: true,
          applicationId: true,
          createdAt: true,
          updatedAt: true,
          application: { select: { id: true, companyName: true, jobTitle: true } },
          resume: { select: { id: true, versionLabel: true, isDefault: true } },
        },
      }),
      prisma.resume.findMany({
        where: { userId },
        orderBy: [{ isDefault: 'desc' }, { updatedAt: 'desc' }],
        include: {
          document: {
            select: { id: true, originalName: true, mimeType: true, sizeBytes: true },
          },
          _count: { select: { applications: true } },
        },
      }),
    ]);

    res.json({ documents, resumes });
  })
);

router.post(
  '/',
  uploadDocument.single('file'),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.userId!;
    const file = req.file;
    if (!file) {
      throw new AppError('Please attach a PDF, DOC, or DOCX file', 400);
    }

    const categoryRaw = String(req.body.category || 'RESUME').toUpperCase();
    const category = Object.values(DocumentCategory).includes(categoryRaw as DocumentCategory)
      ? (categoryRaw as DocumentCategory)
      : 'OTHER';

    const title = String(req.body.title || path.parse(file.originalname).name).trim();
    const version = String(req.body.version || 'v1.0').trim();
    const targetRole = req.body.targetRole ? String(req.body.targetRole).trim() : null;
    const applicationId = req.body.applicationId ? String(req.body.applicationId).trim() : null;

    if (applicationId) {
      const app = await prisma.application.findFirst({ where: { id: applicationId, userId } });
      if (!app) {
        fs.unlinkSync(file.path);
        throw new AppError('Associated application not found', 404);
      }
    }

    const extractedText = await extractDocumentText(file.path, file.originalname);

    const doc = await prisma.$transaction(async (tx) => {
      const created = await tx.document.create({
        data: {
          userId,
          applicationId,
          title,
          category,
          originalName: file.originalname,
          storedName: file.filename,
          mimeType: file.mimetype,
          sizeBytes: file.size,
          storagePath: file.path,
          extractedText: extractedText || null,
          version,
        },
      });

      if (category === 'RESUME') {
        await tx.resume.create({
          data: {
            userId,
            documentId: created.id,
            title,
            versionLabel: version,
            targetRole,
            extractedText: extractedText || null,
          },
        });
      }

      return created;
    });

    res.status(201).json({
      document: {
        id: doc.id,
        title: doc.title,
        category: doc.category,
        originalName: doc.originalName,
        mimeType: doc.mimeType,
        sizeBytes: doc.sizeBytes,
        version: doc.version,
        extractedText: doc.extractedText,
        applicationId: doc.applicationId,
        createdAt: doc.createdAt,
      },
    });
  })
);

router.get(
  '/:id/download',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.userId!;
    const id = String(req.params.id);

    const doc = await prisma.document.findFirst({ where: { id, userId } });
    if (!doc) {
      throw new AppError('Document not found', 404);
    }

    if (!fs.existsSync(doc.storagePath)) {
      throw new AppError('File not found on storage', 404);
    }

    const inline = req.query.inline === 'true';
    res.setHeader('Content-Type', doc.mimeType || 'application/octet-stream');
    res.setHeader(
      'Content-Disposition',
      `${inline ? 'inline' : 'attachment'}; filename="${encodeURIComponent(doc.originalName)}"`
    );
    fs.createReadStream(doc.storagePath).pipe(res);
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.userId!;
    const id = String(req.params.id);

    const doc = await prisma.document.findFirst({ where: { id, userId } });
    if (!doc) {
      throw new AppError('Document not found', 404);
    }

    await prisma.document.delete({ where: { id: doc.id } });
    if (fs.existsSync(doc.storagePath)) {
      fs.unlink(doc.storagePath, () => {});
    }

    res.json({ message: 'Document deleted successfully' });
  })
);

// Resume version management (including text-only resume profiles or linked uploads)
router.post(
  '/resumes',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.userId!;
    const data = resumeMetaSchema.parse(req.body);

    const resume = await prisma.$transaction(async (tx) => {
      if (data.isDefault) {
        await tx.resume.updateMany({ where: { userId }, data: { isDefault: false } });
      }
      return tx.resume.create({
        data: {
          userId,
          title: data.title,
          versionLabel: data.versionLabel,
          targetRole: data.targetRole ?? null,
          summaryText: data.summaryText ?? null,
          extractedText: data.extractedText ?? data.summaryText ?? null,
          isDefault: Boolean(data.isDefault),
        },
      });
    });

    res.status(201).json({ resume });
  })
);

router.put(
  '/resumes/:id/default',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.userId!;
    const id = String(req.params.id);
    const existing = await prisma.resume.findFirst({ where: { id, userId } });
    if (!existing) {
      throw new AppError('Resume not found', 404);
    }

    await prisma.$transaction([
      prisma.resume.updateMany({ where: { userId }, data: { isDefault: false } }),
      prisma.resume.update({ where: { id: existing.id }, data: { isDefault: true } }),
    ]);

    res.json({ message: 'Default resume updated' });
  })
);

export default router;
