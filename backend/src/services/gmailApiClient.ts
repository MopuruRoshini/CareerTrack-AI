import { env } from '../config/env.js';
import { RawEmailInput } from './gmailClassifier.js';

export const GMAIL_READONLY_SCOPE = 'https://www.googleapis.com/auth/gmail.readonly';

export interface GoogleTokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  scope: string;
  token_type: string;
}

export interface GmailProfile {
  emailAddress: string;
  historyId: string;
}

export interface GmailHistoryResult {
  messageIds: string[];
  historyId: string | null;
  historyExpired: boolean;
}

export interface GmailWatchResult {
  historyId: string;
  expiration: string;
}

export interface GmailApiClient {
  isConfigured(): boolean;
  buildAuthUrl(state: string): string;
  exchangeCode(code: string): Promise<GoogleTokenResponse>;
  refreshToken(refreshToken: string): Promise<GoogleTokenResponse>;
  revokeToken(token: string): Promise<void>;
  getProfile(accessToken: string): Promise<GmailProfile>;
  listMessageIds(accessToken: string, query: string, maxResults?: number): Promise<string[]>;
  listHistoryMessageIds(accessToken: string, startHistoryId: string): Promise<GmailHistoryResult>;
  getMessage(accessToken: string, messageId: string): Promise<RawEmailInput>;
  watchInbox(accessToken: string, topicName: string): Promise<GmailWatchResult>;
}

interface GmailMessagePart {
  mimeType?: string;
  body?: { data?: string };
  parts?: GmailMessagePart[];
}

interface GmailApiMessage {
  id: string;
  threadId?: string;
  snippet?: string;
  internalDate?: string;
  payload?: {
    mimeType?: string;
    headers?: Array<{ name: string; value: string }>;
    body?: { data?: string };
    parts?: GmailMessagePart[];
  };
}

function decodeBase64Url(encoded?: string): string {
  if (!encoded) return '';
  const normalized = encoded.replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(normalized, 'base64').toString('utf8');
}

function stripHtml(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractBodyFromPayload(payload?: GmailApiMessage['payload']): string {
  if (!payload) return '';

  const plainParts: string[] = [];
  const htmlParts: string[] = [];

  const walk = (part: GmailMessagePart) => {
    if (part.mimeType === 'text/plain' && part.body?.data) {
      plainParts.push(decodeBase64Url(part.body.data));
    } else if (part.mimeType === 'text/html' && part.body?.data) {
      htmlParts.push(stripHtml(decodeBase64Url(part.body.data)));
    }
    if (part.parts) {
      for (const child of part.parts) walk(child);
    }
  };

  walk(payload);
  if (plainParts.length > 0) return plainParts.join('\n').trim();
  if (htmlParts.length > 0) return htmlParts.join('\n').trim();
  return decodeBase64Url(payload.body?.data);
}

export class RealGmailApiClient implements GmailApiClient {
  isConfigured(): boolean {
    return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
  }

  buildAuthUrl(state: string): string {
    const params = new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID,
      redirect_uri: env.GOOGLE_REDIRECT_URI,
      response_type: 'code',
      scope: GMAIL_READONLY_SCOPE,
      access_type: 'offline',
      prompt: 'consent',
      include_granted_scopes: 'true',
      state,
    });
    return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  }

  async exchangeCode(code: string): Promise<GoogleTokenResponse> {
    const res = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        redirect_uri: env.GOOGLE_REDIRECT_URI,
        grant_type: 'authorization_code',
      }),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`Google OAuth token exchange failed (${res.status}): ${text.slice(0, 200)}`);
    }
    return (await res.json()) as GoogleTokenResponse;
  }

  async refreshToken(refreshToken: string): Promise<GoogleTokenResponse> {
    const res = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        refresh_token: refreshToken,
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        grant_type: 'refresh_token',
      }),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`Google OAuth refresh failed (${res.status}): ${text.slice(0, 200)}`);
    }
    return (await res.json()) as GoogleTokenResponse;
  }

  async revokeToken(token: string): Promise<void> {
    await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(token)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    }).catch(() => {});
  }

  async getProfile(accessToken: string): Promise<GmailProfile> {
    const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/profile', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) {
      throw new Error(`Failed to fetch Gmail profile (${res.status})`);
    }
    return (await res.json()) as GmailProfile;
  }

  async listMessageIds(accessToken: string, query: string, maxResults = 50): Promise<string[]> {
    const ids: string[] = [];
    let pageToken: string | undefined;

    do {
      const params = new URLSearchParams({
        q: query,
        maxResults: String(Math.min(50, maxResults - ids.length)),
        ...(pageToken ? { pageToken } : {}),
      });
      const res = await fetch(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages?${params.toString()}`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        throw new Error(`Gmail messages.list failed (${res.status}): ${text.slice(0, 200)}`);
      }
      const data = (await res.json()) as {
        messages?: Array<{ id: string }>;
        nextPageToken?: string;
      };
      for (const m of data.messages || []) {
        ids.push(m.id);
      }
      pageToken = data.nextPageToken;
    } while (pageToken && ids.length < maxResults);

    return ids;
  }

  async listHistoryMessageIds(
    accessToken: string,
    startHistoryId: string
  ): Promise<GmailHistoryResult> {
    const messageIdSet = new Set<string>();
    let pageToken: string | undefined;
    let latestHistoryId: string | null = null;

    do {
      const params = new URLSearchParams({
        startHistoryId,
        historyTypes: 'messageAdded',
        ...(pageToken ? { pageToken } : {}),
      });
      const res = await fetch(
        `https://gmail.googleapis.com/gmail/v1/users/me/history?${params.toString()}`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );

      if (res.status === 404) {
        return { messageIds: [], historyId: null, historyExpired: true };
      }

      if (!res.ok) {
        const text = await res.text().catch(() => '');
        throw new Error(`Gmail history.list failed (${res.status}): ${text.slice(0, 200)}`);
      }

      const data = (await res.json()) as {
        historyId?: string;
        nextPageToken?: string;
        history?: Array<{ messagesAdded?: Array<{ message?: { id?: string } }> }>;
      };

      if (data.historyId) latestHistoryId = data.historyId;
      for (const h of data.history || []) {
        for (const added of h.messagesAdded || []) {
          if (added.message?.id) {
            messageIdSet.add(added.message.id);
          }
        }
      }
      pageToken = data.nextPageToken;
    } while (pageToken);

    return {
      messageIds: Array.from(messageIdSet),
      historyId: latestHistoryId,
      historyExpired: false,
    };
  }

  async getMessage(accessToken: string, messageId: string): Promise<RawEmailInput> {
    const res = await fetch(
      `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(
        messageId
      )}?format=full`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    if (!res.ok) {
      throw new Error(`Gmail messages.get failed (${res.status}) for ${messageId}`);
    }

    const msg = (await res.json()) as GmailApiMessage;
    const headers = msg.payload?.headers || [];
    const getHeader = (name: string) =>
      headers.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value || '';

    const internalMs = msg.internalDate ? Number(msg.internalDate) : NaN;
    const headerDate = getHeader('Date');
    const receivedAt = !Number.isNaN(internalMs)
      ? new Date(internalMs)
      : headerDate
      ? new Date(headerDate)
      : new Date();

    return {
      gmailMessageId: msg.id,
      threadId: msg.threadId || null,
      from: getHeader('From'),
      subject: getHeader('Subject') || '(No Subject)',
      bodyText: extractBodyFromPayload(msg.payload) || msg.snippet || '',
      snippet: msg.snippet || null,
      receivedAt: Number.isNaN(receivedAt.getTime()) ? new Date() : receivedAt,
      listUnsubscribe: getHeader('List-Unsubscribe') || null,
    };
  }

  async watchInbox(accessToken: string, topicName: string): Promise<GmailWatchResult> {
    const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/watch', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        topicName,
        labelIds: ['INBOX'],
      }),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`Gmail users.watch failed (${res.status}): ${text.slice(0, 200)}`);
    }
    return (await res.json()) as GmailWatchResult;
  }
}

export const defaultGmailClient = new RealGmailApiClient();
