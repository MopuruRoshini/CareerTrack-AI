import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { syncUserGmail } from './gmailSyncService.js';

let intervalHandle: NodeJS.Timeout | null = null;

export async function runScheduledGmailSyncBatch(): Promise<void> {
  const connectedAccounts = await prisma.gmailAccount.findMany({
    where: { status: 'CONNECTED' },
    select: { userId: true },
  });

  for (const account of connectedAccounts) {
    try {
      await syncUserGmail(account.userId, 'SCHEDULED');
    } catch (err) {
      console.warn(
        `Scheduled Gmail sync skipped/failed for user ${account.userId}:`,
        err instanceof Error ? err.message : err
      );
    }
  }
}

export function startGmailScheduler(): void {
  if (env.NODE_ENV === 'test' || intervalHandle) return;
  const intervalMs = Math.max(5, env.GMAIL_SYNC_INTERVAL_MINUTES) * 60 * 1000;
  intervalHandle = setInterval(() => {
    runScheduledGmailSyncBatch().catch((err) => {
      console.error('Gmail scheduler error:', err);
    });
  }, intervalMs);
  if (intervalHandle.unref) {
    intervalHandle.unref();
  }
}

export function stopGmailScheduler(): void {
  if (intervalHandle) {
    clearInterval(intervalHandle);
    intervalHandle = null;
  }
}
