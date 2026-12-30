import express from 'express';
import cookieParser from 'cookie-parser';
import { authenticateSession } from './security/auth.ts';
import { scanRouter } from './routes/scanRoutes.ts';
import { authRouter } from './routes/authRoutes.ts';
import { healthRouter } from './routes/healthRoutes.ts';
import { workspaceRouter } from './routes/workspaceRoutes.ts';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('X-XSS-Protection', '1; mode=block');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
    next();
  });

  app.use(express.json({ limit: '2.5mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2.5mb' }));
  app.use(cookieParser());
  app.use(authenticateSession);

  app.use('/api/scan', scanRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/health', healthRouter);
  app.use('/api/workspace', workspaceRouter);

  app.use('/api', (err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('[PhishGuard API Error]:', err instanceof Error ? err.message : 'Unknown error');
    res.status(400).json({
      error: "We couldn't complete the security check right now. Please try again later.",
    });
  });

  return app;
}
