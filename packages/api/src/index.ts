import 'dotenv/config';
import express, { Express } from 'express';
import cors from 'cors';
import path from 'path';
import { rateLimit } from 'express-rate-limit';

// Fail fast on missing critical env vars
if (!process.env.ANTHROPIC_API_KEY) {
  console.error('FATAL: ANTHROPIC_API_KEY is not set. Plant analysis will not work.');
  process.exit(1);
}

const app: Express = express();
app.set('trust proxy', 1);
const PORT = process.env.PORT || 3001;

// CORS_ORIGINS env var overrides defaults (comma-separated list)
const productionOrigins = process.env.CORS_ORIGINS
  ? process.env.CORS_ORIGINS.split(',').map(o => o.trim())
  : ['https://gina-haya.com', 'https://www.gina-haya.com', 'https://gina-haya.pages.dev'];

// Outside production the local Vite dev server is allowed as well, so a local
// API works whether NODE_ENV is "development" or unset.
const allowedOrigins = process.env.NODE_ENV === 'production'
  ? productionOrigins
  : [...productionOrigins, 'http://localhost:5173', 'http://127.0.0.1:5173'];

console.log(`[CORS] NODE_ENV=${process.env.NODE_ENV ?? 'unset'}, allowed origins:`, allowedOrigins);

// The Dodo Payments webhook needs the raw body for Standard Webhooks signature
// verification. This must be registered BEFORE express.json() so the body isn't consumed first.
app.use('/api/billing/dodo/webhook', express.raw({ type: () => true, limit: '1mb' }));

// 2 MB ceiling: post-compression images peak at ~600 KB base64; anything
// larger than 2 MB is suspicious and benefits from early rejection.
app.use(express.json({ limit: '2mb' }));
app.use(cors({
  origin: allowedOrigins,
  credentials: true,
}));

app.use(rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 500,
  standardHeaders: true,
  legacyHeaders: false,
}));

// Serve article images from the web package's public directory
app.use('/images', express.static(path.join(__dirname, '../public/images')));

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Unauthenticated liveness endpoint for scheduled jobs.
// Returns each job's last known finish time and a stale flag (>48h since last finish).
// No user data, no business metrics — suitable for an external uptime monitor.
app.get('/api/health/jobs', async (_req, res) => {
  try {
    const { data: jobs, error } = await db
      .from('job_runs')
      .select('job_name, last_finished_at, last_status');

    if (error) {
      res.status(500).json({ error: 'db_error', detail: error.message });
      return;
    }

    const staleThreshold = new Date(Date.now() - 48 * 60 * 60 * 1000);
    const result = (jobs ?? []).map((j: any) => ({
      job_name:        j.job_name,
      last_finished_at: j.last_finished_at ?? null,
      last_status:     j.last_status ?? null,
      stale:           !j.last_finished_at || new Date(j.last_finished_at) < staleThreshold,
    }));

    res.json({ jobs: result, timestamp: new Date().toISOString() });
  } catch (err: any) {
    res.status(500).json({ error: 'internal_error', detail: err?.message });
  }
});

import { db } from './db/client';
import { authRouter }    from './routes/auth';
import { gardenRouter }  from './routes/garden';
import { plantsRouter }  from './routes/plants';
import { calendarRouter } from './routes/calendar';
import { chupChuRouter } from './routes/chupchu';
import { billingRouter } from './routes/billing';
import { emailRouter }   from './routes/email';
import { trackersRouter }  from './routes/trackers';
import { usersRouter }   from './routes/users';
import { tasksRouter }    from './routes/tasks';
import { pushRouter }     from './routes/push';
import { articlesRouter } from './routes/articles';
import { journalRouter }  from './routes/journal';
import { shopRouter }       from './routes/shop';
import { templatesRouter }  from './routes/templates';
import { dashboardRouter }  from './routes/dashboard';
import knowledgeRouter      from './routes/knowledge';
import { weatherRouter }    from './routes/weather';
import { homeRouter }       from './routes/home';
import { waitlistRouter }      from './routes/waitlist';
import adminWaitlistRouter      from './routes/adminWaitlist';
import { recognitionsRouter }  from './routes/recognitions';
import { geoRouter }          from './routes/geo';
import { manualsRouter }      from './routes/manuals';
import { contentRouter }      from './routes/content';
import { startCronJobs } from './services/cronJobs';
import { startCatalogRefresh } from './services/dodo/catalog';

app.use('/api/auth',     authRouter);
app.use('/api/garden',   gardenRouter);
app.use('/api/plants',   plantsRouter);
app.use('/api/calendar', calendarRouter);
app.use('/api/chupchu', chupChuRouter);
app.use('/api/billing',  billingRouter);
app.use('/api/email',    emailRouter);
app.use('/api/trackers', trackersRouter);
app.use('/api/users',    usersRouter);
app.use('/api/tasks',    tasksRouter);
app.use('/api/push',     pushRouter);
app.use('/api/articles', articlesRouter);
app.use('/api/journal',  journalRouter);
app.use('/api/shop',             shopRouter);
app.use('/api/templates',        templatesRouter);
app.use('/api/dashboard',        dashboardRouter);
app.use('/api/admin/knowledge',  knowledgeRouter);
app.use('/api/weather',          weatherRouter);
app.use('/api/home',             homeRouter);
app.use('/api/waitlist',         waitlistRouter);
app.use('/api/admin/waitlist',   adminWaitlistRouter);
app.use('/api/recognitions',     recognitionsRouter);
app.use('/api/geo',              geoRouter);
app.use('/api/manuals',          manualsRouter);
app.use('/api/content',          contentRouter);

app.use((_req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// Fix F: global error handler — must be registered AFTER all routes and the 404 handler.
// Intercepts errors passed via next(err), primarily body-parser (express.json) failures
// that would otherwise reach Node's finalhandler and appear in Railway as raw stack traces.
// Route handlers manage their own errors internally (try/catch → res.status(5xx).json())
// and never call next(err), so this handler does not interfere with normal request flow.
// err.status is set by body-parser on JSON parse failure (400); default to 400 for
// other middleware errors since they typically indicate a bad request.
app.use((err: any, req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('[express error]', req.method, req.path, err.message);
  res.status(err.status ?? 400).json({ error: 'invalid_request' });
});

app.listen(PORT, () => {
  console.log(`Gina Haya API running on http://localhost:${PORT}`);
  startCronJobs();
  // Dodo product-name → product-id map (refreshed every 6 h). Failure only
  // disables Dodo checkout (503); the rest of the API is unaffected.
  startCatalogRefresh();
});

export default app;
