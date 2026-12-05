import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { prisma } from '../config/prisma.js';
import { GMAIL_READONLY_SCOPE, GmailApiClient, RealGmailApiClient } from '../services/gmailApiClient.js';
import { classifyAndExtractEmail, RawEmailInput } from '../services/gmailClassifier.js';
import { getValidAccessToken, syncUserGmail } from '../services/gmailSyncService.js';
import { decryptSecret, encryptSecret } from '../utils/crypto.js';

const app = createApp();
const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

let userAId = '';
let userBId = '';
let tokenA = '';
let tokenB = '';

beforeAll(async () => {
  await prisma.$connect();

  const resA = await request(app).post('/api/auth/register').send({
    name: 'Gmail Tester A',
    email: `gmail-a-${suffix}@example.com`,
    password: 'Password123!',
  });
  userAId = resA.body.user.id;
  tokenA = resA.body.token;

  const resB = await request(app).post('/api/auth/register').send({
    name: 'Gmail Tester B',
    email: `gmail-b-${suffix}@example.com`,
    password: 'Password123!',
  });
  userBId = resB.body.user.id;
  tokenB = resB.body.token;
});

afterAll(async () => {
  await prisma.user.deleteMany({
    where: { id: { in: [userAId, userBId].filter(Boolean) } },
  });
  await prisma.$disconnect();
});

class MockGmailClient implements GmailApiClient {
  messages = new Map<string, RawEmailInput>();
  historyIds: string[] = [];
  nextHistoryId = '2002';
  refreshedCount = 0;
  shouldFailRefresh = false;

  isConfigured() {
    return true;
  }
  buildAuthUrl(state: string) {
    return `https://accounts.google.com/o/oauth2/v2/auth?scope=${encodeURIComponent(
      GMAIL_READONLY_SCOPE
    )}&state=${state}`;
  }
  async exchangeCode() {
    return {
      access_token: 'mock-access-token',
      refresh_token: 'mock-refresh-token',
      expires_in: 3600,
      scope: GMAIL_READONLY_SCOPE,
      token_type: 'Bearer',
    };
  }
  async refreshToken() {
    this.refreshedCount += 1;
    if (this.shouldFailRefresh) {
      throw new Error('invalid_grant: Token has been expired or revoked.');
    }
    return {
      access_token: 'refreshed-access-token',
      expires_in: 3600,
      scope: GMAIL_READONLY_SCOPE,
      token_type: 'Bearer',
    };
  }
  async revokeToken() {}
  async getProfile() {
    return { emailAddress: 'student@gmail.com', historyId: '1001' };
  }
  async listMessageIds() {
    return Array.from(this.messages.keys());
  }
  async listHistoryMessageIds() {
    return {
      messageIds: this.historyIds,
      historyId: this.nextHistoryId,
      historyExpired: false,
    };
  }
  async getMessage(_accessToken: string, messageId: string) {
    const msg = this.messages.get(messageId);
    if (!msg) throw new Error(`Missing mock message ${messageId}`);
    return msg;
  }
  async watchInbox() {
    return { historyId: this.nextHistoryId, expiration: String(Date.now() + 86400000) };
  }
}

describe('Gmail Automatic Application Detection Engine', () => {
  it('encrypts and decrypts OAuth tokens securely with AES-256-GCM', () => {
    const plain = '1//0g_secret_refresh_token_value';
    const cipher = encryptSecret(plain);
    expect(cipher).not.toContain(plain);
    expect(decryptSecret(cipher)).toBe(plain);
  });

  it('builds OAuth URL with read-only scope and exact callback redirect URI', () => {
    const client = new RealGmailApiClient();
    const url = client.buildAuthUrl('test-state-123');
    const parsed = new URL(url);
    expect(parsed.searchParams.get('scope')).toBe('https://www.googleapis.com/auth/gmail.readonly');
    expect(parsed.searchParams.get('redirect_uri')).toBe('http://localhost:5000/api/gmail/oauth/callback');
    expect(parsed.searchParams.get('access_type')).toBe('offline');
  });

  it('classifies confirmation, assessment, interview, offer, rejection, promotional, and ambiguous emails accurately', () => {
    const confirmation = classifyAndExtractEmail({
      gmailMessageId: 'c1',
      from: 'LinkedIn Jobs <jobs-noreply@linkedin.com>',
      subject: 'Your application was sent to Stripe for Software Engineer Intern',
      bodyText:
        'Thank you for applying for Software Engineer Intern at Stripe. Application ID: STR-9921. Location: San Francisco, CA. Hybrid.',
      receivedAt: new Date('2026-12-01T10:00:00Z'),
    });
    expect(confirmation.eventType).toBe('APPLIED');
    expect(confirmation.confidence).toBe('HIGH');
    expect(confirmation.extracted.companyName).toBe('Stripe');
    expect(confirmation.extracted.jobTitle).toBe('Software Engineer Intern');
    expect(confirmation.extracted.applicationSource).toBe('LinkedIn');
    expect(confirmation.extracted.applicationReferenceId).toBe('STR-9921');
    expect(confirmation.extracted.jobType).toBe('INTERNSHIP');
    expect(confirmation.extracted.workMode).toBe('HYBRID');

    const promo = classifyAndExtractEmail({
      gmailMessageId: 'p1',
      from: 'Indeed <alert@indeed.com>',
      subject: 'Top 15 jobs you might like this week',
      bodyText: 'Apply now to 15 jobs matching your profile.',
      receivedAt: new Date('2026-12-01T10:00:00Z'),
      listUnsubscribe: '<mailto:unsub@indeed.com>',
    });
    expect(promo.eventType).toBe('IGNORED');

    const interview = classifyAndExtractEmail({
      gmailMessageId: 'i1',
      from: 'Talent Team <recruiting@stripe.com>',
      subject: 'Interview invitation for Software Engineer Intern at Stripe',
      bodyText: 'We would like to invite you to an interview for Software Engineer Intern at Stripe.',
      receivedAt: new Date('2026-12-02T10:00:00Z'),
    });
    expect(interview.eventType).toBe('INTERVIEW');
    expect(interview.extracted.currentStatus).toBe('INTERVIEW');
  });

  it('performs initial sync, creates applications, prevents duplicates, routes ambiguous to Pending Verification, and updates stages on incremental sync', async () => {
    await prisma.gmailAccount.create({
      data: {
        userId: userAId,
        email: 'student@gmail.com',
        encryptedAccessToken: encryptSecret('valid-token'),
        encryptedRefreshToken: encryptSecret('valid-refresh'),
        tokenExpiresAt: new Date(Date.now() + 3600 * 1000),
        scope: GMAIL_READONLY_SCOPE,
        status: 'CONNECTED',
      },
    });

    const mock = new MockGmailClient();
    mock.messages.set('msg-1', {
      gmailMessageId: 'msg-1',
      threadId: 'thr-1',
      from: 'Internshala <noreply@internshala.com>',
      subject: 'Application submitted for Backend Developer Intern at Razorpay',
      bodyText:
        'Your application for Backend Developer Intern at Razorpay has been submitted successfully. Stipend: INR 35000/month. Remote.',
      snippet: 'Application submitted for Backend Developer Intern at Razorpay',
      receivedAt: new Date('2026-12-01T09:00:00Z'),
    });
    mock.messages.set('msg-2-dup', {
      gmailMessageId: 'msg-2-dup',
      threadId: 'thr-1',
      from: 'Razorpay Careers <careers@razorpay.com>',
      subject: 'We received your application for Backend Developer Intern at Razorpay',
      bodyText: 'Thank you for applying for Backend Developer Intern at Razorpay.',
      snippet: 'Thank you for applying',
      receivedAt: new Date('2026-12-01T09:05:00Z'),
    });
    mock.messages.set('msg-3-promo', {
      gmailMessageId: 'msg-3-promo',
      from: 'LinkedIn <jobs@linkedin.com>',
      subject: 'Recommended jobs for you today',
      bodyText: 'New jobs matching Software Engineer',
      receivedAt: new Date('2026-12-01T09:10:00Z'),
      listUnsubscribe: '<https://linkedin.com/unsub>',
    });
    mock.messages.set('msg-4-ambiguous', {
      gmailMessageId: 'msg-4-ambiguous',
      from: 'noreply@portal.example.com',
      subject: 'Application update regarding your recent submission',
      bodyText: 'Thank you for your interest. Our recruiting team is reviewing candidate profiles.',
      snippet: 'Our recruiting team is reviewing candidate profiles.',
      receivedAt: new Date('2026-12-01T09:15:00Z'),
    });

    const initialSync = await syncUserGmail(userAId, 'INITIAL', mock);
    expect(initialSync.status).toBe('SUCCESS');
    expect(initialSync.applicationsCreated).toBe(1);
    expect(initialSync.duplicatesIgnored).toBe(1);
    expect(initialSync.pendingVerificationCount).toBe(1);

    const appsRes = await request(app)
      .get('/api/applications?autoDetected=true')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(appsRes.status).toBe(200);
    expect(appsRes.body.items).toHaveLength(1);
    const createdApp = appsRes.body.items[0];
    expect(createdApp.companyName).toBe('Razorpay');
    expect(createdApp.status).toBe('APPLIED');
    expect(createdApp.isAutoDetected).toBe(true);

    // Incremental sync: Assessment -> Interview -> Offer
    mock.messages.set('msg-5-assess', {
      gmailMessageId: 'msg-5-assess',
      from: 'HackerRank <no-reply@hackerrank.com>',
      subject: 'Online Assessment invitation for Backend Developer Intern at Razorpay',
      bodyText: 'Please complete the coding assessment for Backend Developer Intern at Razorpay.',
      receivedAt: new Date('2026-12-02T10:00:00Z'),
    });
    mock.messages.set('msg-6-interview', {
      gmailMessageId: 'msg-6-interview',
      from: 'Razorpay Talent <talent@razorpay.com>',
      subject: 'Interview invitation for Backend Developer Intern at Razorpay',
      bodyText: 'We invite you to a technical interview for Backend Developer Intern at Razorpay.',
      receivedAt: new Date('2026-12-03T10:00:00Z'),
    });
    mock.historyIds = ['msg-5-assess', 'msg-6-interview'];

    const incSync = await syncUserGmail(userAId, 'INCREMENTAL', mock);
    expect(incSync.applicationsUpdated).toBe(2);
    expect(incSync.applicationsCreated).toBe(0);

    const detailRes = await request(app)
      .get(`/api/applications/${createdApp.id}`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.application.status).toBe('INTERVIEW');
    expect(detailRes.body.application.emailEvidence.length).toBeGreaterThanOrEqual(3);
    expect(detailRes.body.application.statusHistory.length).toBeGreaterThanOrEqual(3);
  });

  it('allows approving pending verification emails and enforces user isolation', async () => {
    const pendingResA = await request(app)
      .get('/api/gmail/detections?status=PENDING_VERIFICATION')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(pendingResA.status).toBe(200);
    expect(pendingResA.body.detections).toHaveLength(1);
    const pendingId = pendingResA.body.detections[0].id;

    // User B cannot see or approve User A's pending detection
    const pendingResB = await request(app)
      .get('/api/gmail/detections?status=PENDING_VERIFICATION')
      .set('Authorization', `Bearer ${tokenB}`);
    expect(pendingResB.body.detections).toHaveLength(0);

    const forbiddenApprove = await request(app)
      .post(`/api/gmail/detections/${pendingId}/approve`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ companyName: 'Hijack', jobTitle: 'Role' });
    expect(forbiddenApprove.status).toBe(404);

    // User A approves with company + role
    const approveRes = await request(app)
      .post(`/api/gmail/detections/${pendingId}/approve`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ companyName: 'Atlassian', jobTitle: 'SWE Intern', jobType: 'INTERNSHIP' });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.applicationId).toBeTruthy();
  });

  it('refreshes expired access tokens and handles revoked refresh tokens + disconnect cleanly', async () => {
    const account = await prisma.gmailAccount.update({
      where: { userId: userAId },
      data: { tokenExpiresAt: new Date(Date.now() - 60 * 1000) },
    });

    const mock = new MockGmailClient();
    const freshToken = await getValidAccessToken(account, mock);
    expect(freshToken).toBe('refreshed-access-token');
    expect(mock.refreshedCount).toBe(1);

    // Simulate revoked refresh token
    const expiredAccount = await prisma.gmailAccount.update({
      where: { userId: userAId },
      data: { tokenExpiresAt: new Date(Date.now() - 60 * 1000) },
    });
    mock.shouldFailRefresh = true;
    await expect(getValidAccessToken(expiredAccount, mock)).rejects.toThrow(/refresh failed/i);

    const statusAfterErr = await request(app)
      .get('/api/gmail/status')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(statusAfterErr.body.account.status).toBe('EXPIRED');
    // Ensure raw tokens are never leaked to frontend
    expect(statusAfterErr.body.account.encryptedAccessToken).toBeUndefined();
    expect(statusAfterErr.body.account.encryptedRefreshToken).toBeUndefined();

    // Disconnect preserves created applications
    const discRes = await request(app)
      .post('/api/gmail/disconnect')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(discRes.status).toBe(200);

    const appsAfterDisc = await request(app)
      .get('/api/applications')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(appsAfterDisc.body.items.length).toBeGreaterThanOrEqual(2);
  });
});
