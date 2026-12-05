import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { env } from './config/env.js';
import { errorHandler } from './middleware/errorHandler.js';
import aiRoutes from './routes/ai.routes.js';
import analyticsRoutes from './routes/analytics.routes.js';
import applicationsRoutes from './routes/applications.routes.js';
import assessmentsRoutes from './routes/assessments.routes.js';
import authRoutes from './routes/auth.routes.js';
import calendarRoutes from './routes/calendar.routes.js';
import companiesRoutes from './routes/companies.routes.js';
import dashboardRoutes from './routes/dashboard.routes.js';
import documentsRoutes from './routes/documents.routes.js';
import eligibilityRoutes from './routes/eligibility.routes.js';
import gmailRoutes from './routes/gmail.routes.js';
import goalsRoutes from './routes/goals.routes.js';
import interviewsRoutes from './routes/interviews.routes.js';
import notificationsRoutes from './routes/notifications.routes.js';
import profileRoutes from './routes/profile.routes.js';
import voiceRoutes from './routes/voice.routes.js';

export function createApp() {
  const app = express();

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  const allowedOrigins = env.CORS_ORIGIN.split(',').map((o) => o.trim());
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin) || env.NODE_ENV === 'test') {
          callback(null, true);
          return;
        }
        callback(new Error('Not allowed by CORS'));
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));

  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: env.NODE_ENV === 'test' ? 5000 : 400,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests, please try again later.' },
  });

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: env.NODE_ENV === 'test' ? 1000 : 50,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many authentication attempts, please try again shortly.' },
  });

  app.use('/api', apiLimiter);
  app.use('/api/auth', authLimiter);

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'CareerTrack AI API', timestamp: new Date().toISOString() });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/applications', applicationsRoutes);
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api/interviews', interviewsRoutes);
  app.use('/api/assessments', assessmentsRoutes);
  app.use('/api/companies', companiesRoutes);
  app.use('/api/documents', documentsRoutes);
  app.use('/api/calendar', calendarRoutes);
  app.use('/api/analytics', analyticsRoutes);
  app.use('/api/goals', goalsRoutes);
  app.use('/api/notifications', notificationsRoutes);
  app.use('/api/profile', profileRoutes);
  app.use('/api/ai', aiRoutes);
  app.use('/api/gmail', gmailRoutes);
  app.use('/api/eligibility', eligibilityRoutes);
  app.use('/api/voice', voiceRoutes);

  app.use('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API route not found' });
  });

  app.use(errorHandler);
  return app;
}
