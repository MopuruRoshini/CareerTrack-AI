import { createApp } from './app.js';
import { env } from './config/env.js';
import { prisma } from './config/prisma.js';
import { startGmailScheduler } from './services/gmailScheduler.js';

const app = createApp();

async function start() {
  try {
    await prisma.$connect();
    startGmailScheduler();
    app.listen(env.PORT, () => {
      console.log(`CareerTrack AI API running on http://localhost:${env.PORT}`);
    });
  } catch (err) {
    console.error('Failed to start CareerTrack AI API:', err);
    process.exit(1);
  }
}

start();
