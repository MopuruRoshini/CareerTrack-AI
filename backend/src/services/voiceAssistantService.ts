import { prisma } from '../config/prisma.js';
import { callGemini } from './geminiService.js';

export type SafeActionType =
  | 'CREATE_REMINDER'
  | 'CREATE_GOAL'
  | 'PREPARE_APPLICATION';

export interface SuggestedVoiceAction {
  type: SafeActionType;
  label: string;
  summary: string;
  requiresConfirmation: true;
  status: 'PENDING_CONFIRMATION' | 'CONFIRMED' | 'DISMISSED';
  payload: Record<string, unknown>;
}

export async function gatherUserCareerContext(userId: string) {
  const now = new Date();

  const [
    user,
    studentProfile,
    applications,
    interviews,
    assessments,
    eligibilityChecks,
    goals,
    resumes,
  ] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { name: true, targetRole: true, targetSalary: true, location: true },
    }),
    prisma.studentProfile.findUnique({ where: { userId } }),
    prisma.application.findMany({
      where: { userId },
      orderBy: { updatedAt: 'desc' },
      take: 40,
      select: {
        id: true,
        companyName: true,
        jobTitle: true,
        jobType: true,
        status: true,
        applicationDate: true,
        deadline: true,
        workMode: true,
        stipend: true,
        salaryRange: true,
      },
    }),
    prisma.interview.findMany({
      where: { userId, result: { in: ['PENDING', 'PASSED'] } },
      orderBy: { interviewDate: 'asc' },
      take: 15,
      select: {
        id: true,
        companyName: true,
        position: true,
        round: true,
        interviewDate: true,
        interviewTime: true,
        mode: true,
        result: true,
      },
    }),
    prisma.assessment.findMany({
      where: { userId },
      orderBy: { dueDate: 'asc' },
      take: 15,
      select: {
        id: true,
        title: true,
        platform: true,
        assessmentType: true,
        dueDate: true,
        status: true,
      },
    }),
    prisma.eligibilityCheck.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 10,
      select: {
        id: true,
        company: true,
        role: true,
        overallScore: true,
        verdict: true,
        missingSkills: true,
        failedRequirements: true,
        createdAt: true,
      },
    }),
    prisma.careerGoal.findMany({
      where: { userId, status: 'ACTIVE' },
      take: 10,
      select: { id: true, title: true, currentValue: true, targetValue: true, unit: true, deadline: true },
    }),
    prisma.resume.findMany({
      where: { userId },
      orderBy: { isDefault: 'desc' },
      take: 3,
      select: { id: true, title: true, versionLabel: true, targetRole: true, summaryText: true, isDefault: true },
    }),
  ]);

  const statusBreakdown: Record<string, number> = {};
  for (const app of applications) {
    statusBreakdown[app.status] = (statusBreakdown[app.status] || 0) + 1;
  }

  const awaitingResponse = applications.filter((a) =>
    ['APPLIED', 'ASSESSMENT', 'SHORTLISTED', 'INTERVIEW'].includes(a.status)
  );
  const upcomingInterviews = interviews.filter((i) => i.interviewDate >= now);
  const pendingAssessments = assessments.filter(
    (a) => a.status === 'PENDING' || a.status === 'IN_PROGRESS'
  );

  return {
    snapshotSummary: {
      totalApplications: applications.length,
      awaitingResponseCount: awaitingResponse.length,
      upcomingInterviewsCount: upcomingInterviews.length,
      pendingAssessmentsCount: pendingAssessments.length,
      eligibilityChecksCount: eligibilityChecks.length,
    },
    dbPayload: {
      currentDate: now.toISOString(),
      user,
      studentProfile: studentProfile
        ? {
            fullName: studentProfile.fullName,
            degree: studentProfile.degree,
            branch: studentProfile.branch,
            graduationYear: studentProfile.graduationYear,
            cgpa: studentProfile.cgpa,
            activeBacklogs: studentProfile.activeBacklogs,
            technicalSkills: studentProfile.technicalSkills,
            preferredRoles: studentProfile.preferredRoles,
          }
        : null,
      applicationStats: {
        total: applications.length,
        byStatus: statusBreakdown,
        submittedCount: applications.filter((a) => a.status !== 'WISHLIST' && a.status !== 'PREPARING').length,
        awaitingResponse: awaitingResponse.slice(0, 12).map((a) => ({
          company: a.companyName,
          role: a.jobTitle,
          status: a.status,
          appliedDate: a.applicationDate?.toISOString().slice(0, 10) ?? null,
        })),
      },
      upcomingInterviews: upcomingInterviews.map((i) => ({
        company: i.companyName,
        role: i.position,
        round: i.round,
        date: i.interviewDate.toISOString(),
        time: i.interviewTime,
        mode: i.mode,
      })),
      pendingAssessments: pendingAssessments.map((a) => ({
        title: a.title,
        platform: a.platform,
        type: a.assessmentType,
        dueDate: a.dueDate.toISOString(),
        status: a.status,
      })),
      recentEligibilityChecks: eligibilityChecks,
      activeGoals: goals,
      resumes,
    },
  };
}

export async function generateVoiceAssistantReply(params: {
  userId: string;
  transcript: string;
  recentMessages?: Array<{ role: string; content: string }>;
  geminiCaller?: typeof callGemini;
}): Promise<{
  spokenReply: string;
  toolsUsed: string[];
  suggestedAction: SuggestedVoiceAction | null;
  modelUsed: string;
  snapshotSummary: Awaited<ReturnType<typeof gatherUserCareerContext>>['snapshotSummary'];
}> {
  const { snapshotSummary, dbPayload } = await gatherUserCareerContext(params.userId);
  const caller = params.geminiCaller ?? callGemini;

  const historyBlock =
    params.recentMessages && params.recentMessages.length > 0
      ? params.recentMessages
          .slice(-6)
          .map((m) => `${m.role}: ${m.content}`)
          .join('\n')
      : 'None';

  const prompt = `You are CareerTrack AI Voice Assistant, speaking directly with the authenticated user.
STRICT GROUNDING RULES:
1. Answer ONLY using facts from AUTHENTICATED_USER_RECORDS below or general verified interview/skill guidance.
2. NEVER invent applications, interviews, campus companies, CGPA cutoffs, deadlines, or resume claims.
3. Keep "spokenReply" clear, warm, natural for text-to-speech playback, and concise (2 to 6 sentences unless preparing detailed interview questions). Avoid markdown tables or raw symbols like ** or ## in "spokenReply".
4. SAFETY: If the user asks to create a reminder, set a career goal, or save an application draft, propose a "suggestedAction" with requiresConfirmation=true — NEVER claim you already applied to a job, sent an email, or modified existing records without permission.
5. Allowed "suggestedAction.type" values ONLY when clearly requested or helpful: "CREATE_REMINDER" | "CREATE_GOAL" | "PREPARE_APPLICATION" | null.

RECENT_CONVERSATION:
${historyBlock}

AUTHENTICATED_USER_RECORDS:
${JSON.stringify(dbPayload).slice(0, 14000)}

USER_QUESTION:
${params.transcript}

Return valid JSON ONLY:
{
  "spokenReply": string,
  "toolsUsed": string[],
  "suggestedAction": {
    "type": "CREATE_REMINDER" | "CREATE_GOAL" | "PREPARE_APPLICATION",
    "label": string,
    "summary": string,
    "payload": object
  } | null
}`;

  const { text: raw, modelUsed } = await caller(prompt);
  const cleaned = raw.replace(/```json\s*/gi, '').replace(/```/g, '').trim();

  let parsed: {
    spokenReply?: string;
    toolsUsed?: string[];
    suggestedAction?: {
      type?: string;
      label?: string;
      summary?: string;
      payload?: Record<string, unknown>;
    } | null;
  } = {};

  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  const jsonCandidate =
    firstBrace >= 0 && lastBrace > firstBrace
      ? cleaned.slice(firstBrace, lastBrace + 1)
      : cleaned;

  try {
    parsed = JSON.parse(jsonCandidate);
  } catch {
    // Recover spokenReply cleanly if the model returned partial/malformed JSON
    const spokenMatch = cleaned.match(/"spokenReply"\s*:\s*"((?:[^"\\]|\\.)*)"/);
    let recoveredSpeech = '';
    if (spokenMatch?.[1]) {
      try {
        recoveredSpeech = JSON.parse(`"${spokenMatch[1]}"`);
      } catch {
        recoveredSpeech = spokenMatch[1];
      }
    }
    parsed = {
      spokenReply: recoveredSpeech || cleaned.replace(/[*#`{}"]/g, '').trim(),
      toolsUsed: ['user_records_db'],
      suggestedAction: null,
    };
  }

  let suggestedAction: SuggestedVoiceAction | null = null;
  if (
    parsed.suggestedAction &&
    parsed.suggestedAction.type &&
    ['CREATE_REMINDER', 'CREATE_GOAL', 'PREPARE_APPLICATION'].includes(parsed.suggestedAction.type)
  ) {
    suggestedAction = {
      type: parsed.suggestedAction.type as SafeActionType,
      label: parsed.suggestedAction.label || 'Confirm Suggested Draft',
      summary: parsed.suggestedAction.summary || 'Save drafted item to CareerTrack AI',
      requiresConfirmation: true,
      status: 'PENDING_CONFIRMATION',
      payload: parsed.suggestedAction.payload || {},
    };
  }

  return {
    spokenReply:
      (parsed.spokenReply || '').trim() ||
      'I reviewed your CareerTrack records, but could not generate a complete answer. Please try rephrasing your question.',
    toolsUsed: Array.isArray(parsed.toolsUsed) && parsed.toolsUsed.length > 0
      ? parsed.toolsUsed
      : ['applications_db', 'interviews_db', 'eligibility_engine'],
    suggestedAction,
    modelUsed,
    snapshotSummary,
  };
}
