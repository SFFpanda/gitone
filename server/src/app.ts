import type Database from 'better-sqlite3';
import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import { requireAuth, requireRole } from './auth';
import type { Role } from './db';
import { authRoutes } from './routes/auth';
import { experimentRoutes, shareRoutes } from './routes/experiments';
import { progressRoutes } from './routes/progress';

export function createApp(db: Database.Database) {
  const app = express();

  // On a laptop any origin is fine. On a public deployment set CORS_ORIGIN to
  // the site's address (comma-separated for more than one) so only that page
  // can call this API with a user's token.
  const origins = (process.env.CORS_ORIGIN ?? '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  app.use(cors(origins.length ? { origin: origins } : {}));
  // Saved experiments are small; a cap keeps a bad request from eating memory.
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => res.json({ ok: true }));

  app.use('/api/auth', authRoutes(db));
  app.use('/api/experiments', experimentRoutes(db));
  app.use('/api/share', shareRoutes(db));
  app.use('/api/progress', progressRoutes(db));

  // Instructor-only summary of the server, and the route that proves the role
  // check works end to end.
  app.get('/api/instructor/overview', requireAuth, requireRole('instructor', 'admin'), (req, res) => {
    const counts = db
      .prepare<[], { role: Role; n: number }>('SELECT role, COUNT(*) AS n FROM users GROUP BY role')
      .all();
    const experiments = db.prepare<[], { n: number }>('SELECT COUNT(*) AS n FROM experiments').get()!;
    return res.json({
      viewer: req.user!.email,
      users: Object.fromEntries(counts.map((c) => [c.role, c.n])),
      experiments: experiments.n,
    });
  });

  app.use((_req, res) => res.status(404).json({ error: 'No such endpoint' }));

  // Last resort: never leak a stack trace to the client.
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('Unhandled error:', err);
    if (res.headersSent) return;
    res.status(500).json({ error: 'Something went wrong on the server' });
  });

  return app;
}
