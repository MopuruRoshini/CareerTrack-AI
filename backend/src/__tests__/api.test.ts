import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { prisma } from '../config/prisma.js';

const app = createApp();

const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const userA = {
  name: 'Alice Applicant',
  email: `alice-${suffix}@example.com`,
  password: 'Password123!',
};
const userB = {
  name: 'Bob Competitor',
  email: `bob-${suffix}@example.com`,
  password: 'Password123!',
};

let tokenA = '';
let tokenB = '';
let userAId = '';
let userBId = '';
let applicationId = '';
let interviewId = '';
let documentId = '';
let goalId = '';

beforeAll(async () => {
  await prisma.$connect();
});

afterAll(async () => {
  if (userAId) {
    await prisma.user.deleteMany({ where: { id: { in: [userAId, userBId].filter(Boolean) } } });
  }
  await prisma.$disconnect();
});

describe('CareerTrack AI Backend API & Integration Tests', () => {
  it('GET /api/health returns ok', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  it('rejects unauthenticated requests to protected routes', async () => {
    const res = await request(app).get('/api/applications');
    expect(res.status).toBe(401);
  });

  it('registers User A and User B and prevents duplicate emails', async () => {
    const resA = await request(app).post('/api/auth/register').send(userA);
    expect(resA.status).toBe(201);
    expect(resA.body.token).toBeTruthy();
    expect(resA.body.user.passwordHash).toBeUndefined();
    tokenA = resA.body.token;
    userAId = resA.body.user.id;

    const dup = await request(app).post('/api/auth/register').send(userA);
    expect(dup.status).toBe(409);

    const resB = await request(app).post('/api/auth/register').send(userB);
    expect(resB.status).toBe(201);
    tokenB = resB.body.token;
    userBId = resB.body.user.id;
  });

  it('logs in User A and rejects bad credentials', async () => {
    const bad = await request(app)
      .post('/api/auth/login')
      .send({ email: userA.email, password: 'wrong' });
    expect(bad.status).toBe(401);

    const good = await request(app)
      .post('/api/auth/login')
      .send({ email: userA.email, password: userA.password });
    expect(good.status).toBe(200);
    expect(good.body.token).toBeTruthy();
  });

  it('supports forgot-password and reset-password flow', async () => {
    const forgot = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: userB.email });
    expect(forgot.status).toBe(200);
    expect(forgot.body.devResetToken).toBeTruthy();

    const newPassword = 'NewPassword456!';
    const reset = await request(app)
      .post('/api/auth/reset-password')
      .send({ token: forgot.body.devResetToken, password: newPassword });
    expect(reset.status).toBe(200);

    const loginNew = await request(app)
      .post('/api/auth/login')
      .send({ email: userB.email, password: newPassword });
    expect(loginNew.status).toBe(200);
    tokenB = loginNew.body.token;
  });

  it('creates, edits, exports, and updates Kanban status for an application', async () => {
    const createRes = await request(app)
      .post('/api/applications')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        companyName: 'Stripe',
        jobTitle: 'Software Engineer Intern',
        jobType: 'INTERNSHIP',
        workMode: 'HYBRID',
        jobLocation: 'San Francisco, CA',
        applicationSource: 'LinkedIn',
        status: 'APPLIED',
        priority: 'HIGH',
        applicationDate: '2026-12-01',
        tags: ['fintech', 'backend'],
      });

    expect(createRes.status).toBe(201);
    applicationId = createRes.body.application.id;
    expect(createRes.body.application.companyName).toBe('Stripe');
    expect(createRes.body.application.tags).toHaveLength(2);

    // Kanban / status patch
    const patchRes = await request(app)
      .patch(`/api/applications/${applicationId}/status`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ status: 'INTERVIEW', note: 'Passed coding screen' });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.application.status).toBe('INTERVIEW');
    expect(patchRes.body.application.statusHistory.length).toBeGreaterThanOrEqual(2);

    // Edit application
    const putRes = await request(app)
      .put(`/api/applications/${applicationId}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        companyName: 'Stripe',
        jobTitle: 'Backend Software Engineer Intern',
        jobType: 'INTERNSHIP',
        workMode: 'REMOTE',
        status: 'INTERVIEW',
        priority: 'URGENT',
        tags: ['fintech'],
      });
    expect(putRes.status).toBe(200);
    expect(putRes.body.application.jobTitle).toBe('Backend Software Engineer Intern');

    // CSV export
    const exportRes = await request(app)
      .get('/api/applications/export?format=csv')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(exportRes.status).toBe(200);
    expect(exportRes.text).toContain('Stripe');
  });

  it('schedules an interview and automatically syncs a calendar event', async () => {
    const ivRes = await request(app)
      .post('/api/interviews')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        applicationId,
        round: 'TECHNICAL',
        interviewDate: '2026-12-15T10:00:00.000Z',
        interviewTime: '10:00',
        mode: 'ONLINE',
        interviewer: 'Staff Engineer',
      });

    expect(ivRes.status).toBe(201);
    interviewId = ivRes.body.interview.id;

    const calRes = await request(app)
      .get('/api/calendar/events')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(calRes.status).toBe(200);
    expect(calRes.body.interviews).toHaveLength(1);
    expect(calRes.body.events.some((e: { eventType: string }) => e.eventType === 'INTERVIEW')).toBe(
      true
    );
  });

  it('uploads a valid PDF document, rejects invalid formats, and downloads privately', async () => {
    const invalidRes = await request(app)
      .post('/api/documents')
      .set('Authorization', `Bearer ${tokenA}`)
      .attach('file', Buffer.from('bad executable'), 'malware.exe');
    expect(invalidRes.status).toBe(400);

    const minimalPdf = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF');
    const uploadRes = await request(app)
      .post('/api/documents')
      .set('Authorization', `Bearer ${tokenA}`)
      .field('title', 'SWE Resume 2026')
      .field('category', 'RESUME')
      .field('version', 'v2.0')
      .attach('file', minimalPdf, 'resume.pdf');

    expect(uploadRes.status).toBe(201);
    documentId = uploadRes.body.document.id;

    const downloadRes = await request(app)
      .get(`/api/documents/${documentId}/download`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(downloadRes.status).toBe(200);
  });

  it('calculates real analytics and dashboard stats from PostgreSQL records', async () => {
    const [dashRes, analyticsRes] = await Promise.all([
      request(app).get('/api/dashboard/stats').set('Authorization', `Bearer ${tokenA}`),
      request(app).get('/api/analytics/overview').set('Authorization', `Bearer ${tokenA}`),
    ]);

    expect(dashRes.status).toBe(200);
    expect(dashRes.body.stats.totalApplications).toBe(1);
    expect(dashRes.body.stats.interviewsScheduled).toBe(1);

    expect(analyticsRes.status).toBe(200);
    expect(analyticsRes.body.overview.totalApplications).toBe(1);
    expect(analyticsRes.body.overview.appToInterviewConversion).toBe(100);
  });

  it('enforces notification permission and goal completion notifications', async () => {
    const gRes = await request(app)
      .post('/api/goals')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ title: 'Apply to 1 job', targetValue: 1, currentValue: 0, unit: 'job' });
    expect(gRes.status).toBe(201);
    goalId = gRes.body.goal.id;

    // Notifications disabled by default: completing goal should NOT create notification
    await request(app)
      .patch(`/api/goals/${goalId}/progress`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ currentValue: 1 });

    const notifDisabled = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(notifDisabled.body.notifications).toHaveLength(0);
    expect(notifDisabled.body.notificationsEnabled).toBe(false);
  });

  it('strictly isolates User A data from User B', async () => {
    const appAccess = await request(app)
      .get(`/api/applications/${applicationId}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(appAccess.status).toBe(404);

    const docAccess = await request(app)
      .get(`/api/documents/${documentId}/download`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(docAccess.status).toBe(404);

    const ivDelete = await request(app)
      .delete(`/api/interviews/${interviewId}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(ivDelete.status).toBe(404);

    const listB = await request(app)
      .get('/api/applications')
      .set('Authorization', `Bearer ${tokenB}`);
    expect(listB.body.items).toHaveLength(0);
  });

  it('reports AI configuration status cleanly without breaking non-AI routes', async () => {
    const statusRes = await request(app)
      .get('/api/ai/status')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(statusRes.status).toBe(200);
    expect(typeof statusRes.body.configured).toBe('boolean');

    if (!statusRes.body.configured) {
      const aiRes = await request(app)
        .post('/api/ai/analyze-resume')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ resumeText: 'TypeScript, React, Node.js, PostgreSQL' });
      expect(aiRes.status).toBe(503);
      expect(aiRes.body.error).toContain('GEMINI_API_KEY');
    }
  });

  it('cleans up uploaded document and application via DELETE endpoints', async () => {
    const delDoc = await request(app)
      .delete(`/api/documents/${documentId}`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(delDoc.status).toBe(200);

    const delApp = await request(app)
      .delete(`/api/applications/${applicationId}`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(delApp.status).toBe(200);
  });
});
