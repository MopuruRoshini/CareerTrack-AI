import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { prisma } from '../config/prisma.js';
import { generateVoiceAssistantReply } from '../services/voiceAssistantService.js';

const app = createApp();
const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

const userA = {
  name: 'Elena Student',
  email: `elena-mod-${suffix}@example.com`,
  password: 'Password123!',
};
const userB = {
  name: 'Marcus Other',
  email: `marcus-mod-${suffix}@example.com`,
  password: 'Password123!',
};

let tokenA = '';
let tokenB = '';
let userAId = '';
let userBId = '';

beforeAll(async () => {
  await prisma.$connect();
  const resA = await request(app).post('/api/auth/register').send(userA);
  tokenA = resA.body.token;
  userAId = resA.body.user.id;

  const resB = await request(app).post('/api/auth/register').send(userB);
  tokenB = resB.body.token;
  userBId = resB.body.user.id;
});

afterAll(async () => {
  const ids = [userAId, userBId].filter(Boolean);
  if (ids.length) {
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
  }
  await prisma.$disconnect();
});

describe('CareerTrack AI — Eligibility & Voice Assistant End-to-End API & Isolation Tests', () => {
  it('enforces authentication on all new module routes', async () => {
    const r1 = await request(app).get('/api/eligibility/profile');
    const r3 = await request(app).get('/api/voice/status');
    expect(r1.status).toBe(401);
    expect(r3.status).toBe(401);
  });

  it('Module 1: separates mandatory gates from skills, handles missing info, prioritizes paid internships, adds to Applications, and isolates users', async () => {
    // 1. Save Student Profile (CGPA 6.8, B.Tech CSE 2026, strong skills)
    const profRes = await request(app)
      .put('/api/eligibility/profile')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        fullName: 'Elena Student',
        degree: 'B.Tech',
        branch: 'Computer Science',
        college: 'NIT Institute',
        graduationYear: 2026,
        cgpa: 6.8,
        activeBacklogs: 0,
        technicalSkills: ['TypeScript', 'React', 'Node.js', 'PostgreSQL'],
        paidInternshipOnly: true,
        minExpectedStipend: 20000,
      });
    expect(profRes.status).toBe(200);
    expect(profRes.body.profile.cgpa).toBe(6.8);

    // 2. Opportunity with 100% skills match BUT CGPA >= 7.5 cutoff -> MUST be NOT_ELIGIBLE
    const failCheckRes = await request(app)
      .post('/api/eligibility/check')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        useAi: false,
        rawDescription:
          'Company: Fintech Alpha\nRole: Frontend Intern\nEligibility: B.Tech Computer Science 2026 batch with minimum CGPA 7.5 and no backlogs.\nRequired Skills: TypeScript, React, Node.js\nStipend: INR 30000/month\nDuration: 6 months\nRemote',
      });
    expect(failCheckRes.status).toBe(201);
    expect(failCheckRes.body.check.verdict).toBe('NOT_ELIGIBLE');
    expect(failCheckRes.body.check.skillsMatchPercent).toBe(100);
    expect(failCheckRes.body.check.cgpaCompatible).toBe('MISMATCH');
    expect(failCheckRes.body.check.overallScore).toBeLessThanOrEqual(54);
    const paidOppId = failCheckRes.body.opportunity.id;

    // 3. Opportunity with missing essential academic criteria -> MUST be NEEDS_VERIFICATION
    const unknownRes = await request(app)
      .post('/api/eligibility/check')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        useAi: false,
        rawDescription:
          'Company: OpenWeb Studio\nRole: Developer Intern\nLooking for enthusiastic React developer. Unpaid internship for 2 months.',
      });
    expect(unknownRes.status).toBe(201);
    expect(unknownRes.body.check.verdict).toBe('NEEDS_VERIFICATION');
    expect(unknownRes.body.check.paidClassification).toBe('UNPAID');
    const unpaidOppId = unknownRes.body.opportunity.id;

    // 4. Eligible check: bump CGPA to 8.2 and check matching paid internship
    await request(app)
      .put('/api/eligibility/profile')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        fullName: 'Elena Student',
        degree: 'B.Tech',
        branch: 'Computer Science',
        graduationYear: 2026,
        cgpa: 8.2,
        activeBacklogs: 0,
        technicalSkills: ['TypeScript', 'React', 'Node.js', 'PostgreSQL'],
        paidInternshipOnly: true,
      });

    const eligibleRes = await request(app)
      .post('/api/eligibility/check')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ opportunityId: paidOppId, useAi: false });
    expect(eligibleRes.status).toBe(201);
    expect(eligibleRes.body.check.verdict).toBe('ELIGIBLE');
    expect(eligibleRes.body.check.overallScore).toBeGreaterThanOrEqual(80);
    const eligibleCheckId = eligibleRes.body.check.id;

    // 5. Paid filter prioritizes paid internships first
    const paidOnlyRes = await request(app)
      .get('/api/eligibility/opportunities?paidStatus=PAID')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(paidOnlyRes.status).toBe(200);
    expect(paidOnlyRes.body.opportunities.length).toBe(1);
    expect(paidOnlyRes.body.opportunities[0].company).toBe('Fintech Alpha');

    // 6. Compare multiple opportunities
    const cmpRes = await request(app)
      .post('/api/eligibility/compare')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ opportunityIds: [paidOppId, unpaidOppId] });
    expect(cmpRes.status).toBe(200);
    expect(cmpRes.body.comparison[0].opportunity.id).toBe(paidOppId);

    // 7. Add eligible opportunity to Applications & check duplicate prevention
    const addApp1 = await request(app)
      .post(`/api/eligibility/checks/${eligibleCheckId}/add-to-applications`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(addApp1.status).toBe(201);
    expect(addApp1.body.application.companyName).toBe('Fintech Alpha');

    const addAppDup = await request(app)
      .post(`/api/eligibility/checks/${eligibleCheckId}/add-to-applications`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(addAppDup.status).toBe(200);
    expect(addAppDup.body.alreadyExists).toBe(true);

    // 8. Export markdown report
    const exportRes = await request(app)
      .get(`/api/eligibility/checks/${eligibleCheckId}/export?format=md`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(exportRes.status).toBe(200);
    expect(exportRes.text).toContain('CareerTrack AI — Eligibility Report');

    // 9. Strict user isolation: User B cannot view User A's check
    const isoRes = await request(app)
      .get(`/api/eligibility/history/${eligibleCheckId}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(isoRes.status).toBe(404);
  });

  it('Module 3: grounds voice assistant responses in user DB, requires confirmation before saving drafts, and isolates transcripts', async () => {
    // 1. Test grounded service with fake Gemini response returning a CREATE_GOAL draft
    const mockGemini = vi.fn().mockResolvedValue({
      modelUsed: 'gemini-3.5-flash-lite',
      text: JSON.stringify({
        spokenReply: 'You currently have 1 application tracked for Fintech Alpha.',
        toolsUsed: ['applications_db', 'eligibility_engine'],
        suggestedAction: {
          type: 'CREATE_GOAL',
          label: 'Prepare SQL Revision Goal',
          summary: 'Add a career goal to review PostgreSQL indexing.',
          payload: {
            title: 'Review PostgreSQL Indexing',
            category: 'PREPARATION',
            targetValue: 5,
            unit: 'topics',
          },
        },
      }),
    });

    const serviceReply = await generateVoiceAssistantReply({
      userId: userAId,
      transcript: 'How many applications do I have?',
      geminiCaller: mockGemini,
    });
    expect(serviceReply.snapshotSummary.totalApplications).toBe(1);
    expect(serviceReply.suggestedAction?.requiresConfirmation).toBe(true);
    expect(serviceReply.suggestedAction?.status).toBe('PENDING_CONFIRMATION');

    // Verify prompt injected real DB data for userA
    const sentPrompt = mockGemini.mock.calls[0][0] as string;
    expect(sentPrompt).toContain('Fintech Alpha');

    // 2. Test explicit action confirmation endpoint requires user permission
    const conv = await prisma.voiceConversation.create({
      data: { userId: userAId, title: 'Confirmation Test' },
    });
    const msg = await prisma.voiceMessage.create({
      data: {
        conversationId: conv.id,
        userId: userAId,
        role: 'ASSISTANT',
        content: serviceReply.spokenReply,
        suggestedAction: serviceReply.suggestedAction as object,
      },
    });

    // User B cannot confirm User A's action
    const bConfirm = await request(app)
      .post('/api/voice/actions/confirm')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ messageId: msg.id, decision: 'CONFIRM' });
    expect(bConfirm.status).toBe(404);

    // User A confirms -> creates CareerGoal cleanly
    const aConfirm = await request(app)
      .post('/api/voice/actions/confirm')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ messageId: msg.id, decision: 'CONFIRM' });
    expect(aConfirm.status).toBe(200);
    expect(aConfirm.body.createdRecord.title).toBe('Review PostgreSQL Indexing');

    // User A conversation list & delete isolation
    const listA = await request(app)
      .get('/api/voice/conversations')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(listA.status).toBe(200);
    expect(listA.body.conversations.length).toBe(1);

    const bDelete = await request(app)
      .delete(`/api/voice/conversations/${conv.id}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(bDelete.status).toBe(404);
  });
});
