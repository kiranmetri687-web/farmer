import express from 'express';
import dotenv from 'dotenv';
import { createSupabaseRouter } from './supabaseRoutes';

dotenv.config();

const DEFAULT_SUPABASE_URL = 'https://qpdueelgllwryucbbhdp.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY = 'sb_publishable_Cxyv5lTtyPVUDITSOaWBSg__WmA2tAh';

let appPromise: Promise<express.Express> | null = null;

async function buildApp(): Promise<express.Express> {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '10mb' }));

  const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || DEFAULT_SUPABASE_URL).trim();
  const supabaseAnonKey = (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || DEFAULT_SUPABASE_ANON_KEY).trim();
  const rawServiceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || '').trim();
  const hasValidServiceKey = Boolean(rawServiceKey && rawServiceKey !== supabaseAnonKey);

  const dbMode = hasValidServiceKey
    ? 'supabase'
    : process.env.VERCEL
      ? 'unconfigured'
      : 'sqlite';

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: dbMode !== 'unconfigured',
      database: dbMode,
      supabaseUrlConfigured: Boolean(supabaseUrl),
    });
  });

  if (hasValidServiceKey && supabaseUrl) {
    app.use(
      '/api',
      createSupabaseRouter({
        supabaseUrl,
        supabaseServiceKey: rawServiceKey,
        supabaseAnonKey,
      })
    );
  } else if (process.env.VERCEL) {
    app.use('/api', (_req, res) => {
      res.status(503).json({
        error:
          'Server database configuration missing. Please add SUPABASE_SERVICE_ROLE_KEY (and SUPABASE_URL) in Vercel Project Settings -> Environment Variables and redeploy.',
      });
    });
  } else {
    const { createSqliteRouter } = await import('./sqliteRoutes');
    app.use('/api', createSqliteRouter());
  }

  // Always return JSON for unmatched /api/* routes (never HTML)
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  // Global JSON error handler for /api routes
  app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (req.path.startsWith('/api')) {
      const status = Number(err?.statusCode || err?.status || 500);
      return res.status(status).json({ error: err?.message || 'Internal server error' });
    }
    return next(err);
  });

  return app;
}

export function getApp(): Promise<express.Express> {
  if (!appPromise) {
    appPromise = buildApp().catch((err) => {
      appPromise = null;
      throw err;
    });
  }
  return appPromise;
}
