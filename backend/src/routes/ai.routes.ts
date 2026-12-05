import { Router, Response } from 'express';
import { z } from 'zod';
import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { AuthRequest, requireAuth } from '../middleware/auth.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';

const router = Router();
router.use(requireAuth);

const SYSTEM_GUARDRAILS = `You are CareerTrack AI, an ethical career assistant.
STRICT RULES:
1. Base all analysis ONLY on the provided resume text, job description, and user details.
2. NEVER invent, fabricate, or exaggerate user qualifications, work history, degrees, certifications, metrics, or job application outcomes.
3. If information is missing from the resume or job description, explicitly mark it as "Not provided" or "Missing from input".
4. Return concise, practical, structured JSON when requested.`;

async function callGemini(prompt: string): Promise<string> {
  if (!env.GEMINI_API_KEY) {
    throw new AppError(
      'AI Career Assistant is not configured. Add GEMINI_API_KEY in backend/.env to enable AI features. All core tracking features remain fully operational.',
      503
    );
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    env.GEMINI_MODEL
  )}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM_GUARDRAILS }] },
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.3,
        maxOutputTokens: 2048,
      },
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new AppError(`Gemini API request failed (${response.status}): ${errText.slice(0, 200)}`, 502);
  }

  const payload = (await response.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = payload.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
  if (!text) {
    throw new AppError('Gemini API returned an empty response', 502);
  }
  return text;
}

function parseJsonOrFallback(raw: string): Record<string, unknown> {
  const cleaned = raw.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    return { summary: raw };
  }
}

async function resolveResumeText(userId: string, resumeId?: string, resumeText?: string): Promise<string> {
  if (resumeText && resumeText.trim()) return resumeText.trim();
  if (resumeId) {
    const resume = await prisma.resume.findFirst({
      where: { id: resumeId, userId },
      include: { document: { select: { extractedText: true } } },
    });
    if (!resume) throw new AppError('Resume not found', 404);
    const text = resume.extractedText || resume.summaryText || resume.document?.extractedText || '';
    if (text.trim()) return text.trim();
  }
  throw new AppError('Please provide resume text or select a resume with extracted content', 400);
}

router.get('/status', (_req, res: Response) => {
  res.json({
    configured: Boolean(env.GEMINI_API_KEY),
    model: env.GEMINI_MODEL,
    message: env.GEMINI_API_KEY
      ? 'Gemini AI Career Assistant is configured and ready.'
      : 'GEMINI_API_KEY is not set on the backend. Configure GEMINI_API_KEY in backend/.env to activate AI analysis.',
  });
});

router.post(
  '/analyze-resume',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { resumeId, resumeText, targetRole } = z
      .object({
        resumeId: z.string().optional(),
        resumeText: z.string().optional(),
        targetRole: z.string().optional(),
      })
      .parse(req.body);

    const text = await resolveResumeText(req.userId!, resumeId, resumeText);
    const prompt = `Analyze the following resume${targetRole ? ` for the target role "${targetRole}"` : ''}.
Return valid JSON with keys:
- "technicalSkills": string[] (ONLY skills explicitly present in the resume)
- "softSkills": string[]
- "missingOrWeakAreas": string[]
- "improvements": string[] (actionable suggestions without inventing experience)
- "summary": string

RESUME:
${text.slice(0, 12000)}`;

    const raw = await callGemini(prompt);
    res.json({ result: parseJsonOrFallback(raw) });
  })
);

router.post(
  '/analyze-jd',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { jobDescription, jobTitle, companyName } = z
      .object({
        jobDescription: z.string().min(20, 'Job description must be at least 20 characters'),
        jobTitle: z.string().optional(),
        companyName: z.string().optional(),
      })
      .parse(req.body);

    const prompt = `Analyze this job description${jobTitle ? ` for ${jobTitle}` : ''}${
      companyName ? ` at ${companyName}` : ''
    }.
Return valid JSON with keys:
- "requiredSkills": string[]
- "preferredSkills": string[]
- "experienceRequirements": string[]
- "importantKeywords": string[]
- "summary": string

JOB DESCRIPTION:
${jobDescription.slice(0, 12000)}`;

    const raw = await callGemini(prompt);
    res.json({ result: parseJsonOrFallback(raw) });
  })
);

router.post(
  '/match',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { resumeId, resumeText, jobDescription } = z
      .object({
        resumeId: z.string().optional(),
        resumeText: z.string().optional(),
        jobDescription: z.string().min(20, 'Job description is required'),
      })
      .parse(req.body);

    const text = await resolveResumeText(req.userId!, resumeId, resumeText);
    const prompt = `Compare the RESUME against the JOB DESCRIPTION. Never invent skills not present in the resume.
Return valid JSON with keys:
- "compatibilityScore": number (0-100, transparent estimate based strictly on skill/requirement overlap)
- "scoreRationale": string
- "matchedSkills": string[]
- "missingSkills": string[]
- "tailoringTips": string[]

RESUME:
${text.slice(0, 8000)}

JOB DESCRIPTION:
${jobDescription.slice(0, 8000)}`;

    const raw = await callGemini(prompt);
    res.json({ result: parseJsonOrFallback(raw) });
  })
);

router.post(
  '/interview-prep',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { companyName, jobTitle, jobDescription, round } = z
      .object({
        companyName: z.string().min(1),
        jobTitle: z.string().min(1),
        jobDescription: z.string().optional(),
        round: z.string().optional(),
      })
      .parse(req.body);

    const prompt = `Generate interview preparation for ${jobTitle} at ${companyName}${
      round ? ` (${round} round)` : ''
    }.
Return valid JSON with keys:
- "technicalQuestions": string[] (5-7 targeted questions)
- "hrBehavioralQuestions": string[] (4-5 questions)
- "preparationTopics": string[]
- "companyTips": string[]

${jobDescription ? `JOB DESCRIPTION:\n${jobDescription.slice(0, 8000)}` : 'No job description provided; keep questions grounded in the stated role.'}`;

    const raw = await callGemini(prompt);
    res.json({ result: parseJsonOrFallback(raw) });
  })
);

router.post(
  '/cover-letter',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { resumeId, resumeText, companyName, jobTitle, jobDescription, tone } = z
      .object({
        resumeId: z.string().optional(),
        resumeText: z.string().optional(),
        companyName: z.string().min(1),
        jobTitle: z.string().min(1),
        jobDescription: z.string().optional(),
        tone: z.string().default('professional'),
      })
      .parse(req.body);

    const text = await resolveResumeText(req.userId!, resumeId, resumeText);
    const prompt = `Draft a customizable ${tone} cover letter for ${jobTitle} at ${companyName}.
STRICT: Use ONLY real skills, projects, and experiences present in the RESUME. Use placeholders like [Your Achievement] if a metric is missing.
Return valid JSON with keys:
- "coverLetter": string
- "highlightsUsed": string[]

RESUME:
${text.slice(0, 7000)}

${jobDescription ? `JOB DESCRIPTION:\n${jobDescription.slice(0, 5000)}` : ''}`;

    const raw = await callGemini(prompt);
    res.json({ result: parseJsonOrFallback(raw) });
  })
);

router.post(
  '/career-suggestions',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { targetRole, currentSkills, skillGaps } = z
      .object({
        targetRole: z.string().min(1),
        currentSkills: z.string().optional(),
        skillGaps: z.string().optional(),
      })
      .parse(req.body);

    const prompt = `Recommend structured learning topics and portfolio project ideas for someone targeting "${targetRole}".
Current skills: ${currentSkills || 'Not specified'}
Skill gaps: ${skillGaps || 'Not specified'}
Return valid JSON with keys:
- "learningTopics": Array<{ "topic": string, "priority": string, "reason": string }>
- "projectIdeas": string[]
- "nextSteps": string[]`;

    const raw = await callGemini(prompt);
    res.json({ result: parseJsonOrFallback(raw) });
  })
);

export default router;
