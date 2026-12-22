import express from 'express';
import path from 'path';
import dotenv from 'dotenv';
import {
  initializeDatabase,
  closeDatabase
} from './server/db/index.js';
import {
  isProduction,
  requiresDurableDatabase
} from './server/config/security.js';
import {
  apiRateLimiter,
  credentialAttemptRateLimiter,
  setSecurityHeaders,
  requestIdMiddleware,
  errorHandler,
  JSON_BODY_LIMIT
} from './server/middleware/security.js';
import { mountApiRoutes } from './server/routes/index.js';
import { REMINDER_ICS_PATH } from './shared/calendar/eveningReminder.js';

dotenv.config();

const app = express();
const isStatelessApiPath = (requestPath: string) => requestPath === REMINDER_ICS_PATH;
const PORT = 3000;

// Trust proxy required for Cloud Run / reverse proxies and IP-based rate limiting
app.set('trust proxy', 1);

// Request ID Middleware (Generates server-authoritative X-Request-ID for every request)
app.use(requestIdMiddleware);

// Vercel Serverless Gateway & Route Path Normalization
// Preserves full /api/... path structure if serverless gateway passes forwarded URI
app.use((req, res, next) => {
  try {
    const forwardedUri = (req.headers['x-forwarded-uri'] as string) || (req.headers['x-matched-path'] as string);
    if (forwardedUri && forwardedUri.startsWith('/api')) {
      req.url = forwardedUri;
    } else if (req.query && (req.query.path || req.query['path[]'])) {
      const rawPath = req.query.path || req.query['path[]'];
      const pathSegments = Array.isArray(rawPath) ? rawPath.join('/') : String(rawPath);
      if (pathSegments && !req.url.startsWith(`/api/${pathSegments}`)) {
        const queryIndex = req.url.indexOf('?');
        const search = queryIndex >= 0 ? req.url.slice(queryIndex) : '';
        req.url = `/api/${pathSegments}${search}`;
      }
    }
  } catch (e) {
    // Fail-safe pass-through
  }
  next();
});

// Apply Security Headers (CSP, HSTS, No-Sniff, etc.)
app.use(setSecurityHeaders);

// JSON Body Parser — capped to reduce JSON bomb / oversized payload risk
app.use(express.json({ limit: JSON_BODY_LIMIT }));

// Lazy Database Initialization
let isDbInitialized = false;
let dbInitPromise: Promise<void> | null = null;
let lastDbInitAttempt = 0;
const DB_INIT_RETRY_COOLDOWN_MS = 5000;

app.use(async (req, res, next) => {
  // Static assets, front-end bundles and database-free routes do not block on DB connectivity
  if (!req.path.startsWith('/api') || isStatelessApiPath(req.path)) {
    return next();
  }

  if (!isDbInitialized) {
    const now = Date.now();
    if (!dbInitPromise && now - lastDbInitAttempt >= DB_INIT_RETRY_COOLDOWN_MS) {
      lastDbInitAttempt = now;
      dbInitPromise = initializeDatabase()
        .then(() => {
          isDbInitialized = true;
        })
        .catch((err) => {
          console.error('[Database Init Error]:', err?.message || err);
          if (requiresDurableDatabase()) {
            isDbInitialized = false;
            // Cooldown before allowing next re-init attempt to prevent request-flood thread starvation
            setTimeout(() => {
              dbInitPromise = null;
            }, DB_INIT_RETRY_COOLDOWN_MS);
          } else {
            isDbInitialized = true; // Non-production environments allow fallback
          }
        });
    }
    if (dbInitPromise) {
      await dbInitPromise;
    }
  }
  next();
});

/* =========================================================================
 * RATE LIMITING LAYER (Brute-Force & Anti-Spam Protection)
 * ========================================================================= */

// General API Limiter applied to all /api routes
app.use('/api', apiRateLimiter);

// Strict Authentication Limiter applied to credential attempts only (not /me, not logout)
app.use('/api/auth', credentialAttemptRateLimiter);

// Modular API route clusters via server/routes (health, auth, cycles, logs, ai, bootcamp, payment, admin)
mountApiRoutes(app);

// Fallback JSON 404 for unmatched /api routes (after all domain routers)
app.all('/api/*', (req, res) => {
  res.status(404).json({
    error: 'NOT_FOUND',
    messageFa: 'مسیر API مورد نظر یافت نشد.',
    path: req.originalUrl || req.url,
    timestamp: new Date().toISOString()
  });
});

/* =========================================================================
 * SERVER BOOT & STATIC SERVING
 * ========================================================================= */

// حل مشکل پیدا نکردن index.html در محیط ورسل
const distPath = process.env.VERCEL
  ? path.join(process.cwd()) // در ورسل محتوای پوشه dist در همان مسیر اصلی قرار می‌گیرد
  : path.join(process.cwd(), 'dist'); // در سیستم شخصی و سایر محیط‌ها

async function startServer() {
  await initializeDatabase();

  if (!isProduction() && !process.env.VERCEL) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath, {
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('sw.js') || filePath.endsWith('index.html')) {
          res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          res.setHeader('Pragma', 'no-cache');
          res.setHeader('Expires', '0');
        } else if (filePath.includes('/assets/')) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        }
      }
    }));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) {
        return next();
      }
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
      res.sendFile(path.join(distPath, 'index.html'), (err) => {
        if (err) {
          console.error('[Static] index.html missing or unreadable:', err.message);
          res.status(404).send('UI build not found (dist/index.html). Check Vercel build logs for vite build.');
        }
      });
    });
  }

  // خطاهای API
  app.use(errorHandler);

  if (!process.env.VERCEL) {
    const server = app.listen(PORT, '0.0.0.0', () => {
      console.log(`[Server] Bushido Discipline OS on port ${PORT}`);
    });

    const shutdown = async (signal: string) => {
      console.log(`[Server] ${signal} — shutting down...`);
      server.close(async () => {
        await closeDatabase();
        process.exit(0);
      });
      setTimeout(() => process.exit(1), 10000);
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
  }
}

if (process.env.VERCEL) {
  initializeDatabase().catch(console.error);
  app.use(express.static(distPath, {
    setHeaders: (res, filePath) => {
      if (filePath.endsWith('sw.js') || filePath.endsWith('index.html')) {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
      } else if (filePath.includes('/assets/')) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      }
    }
  }));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) {
      return next();
    }
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.sendFile(path.join(distPath, 'index.html'));
  });
  app.use(errorHandler);
} else if (process.env.NODE_ENV !== 'test' && !process.env.JEST_WORKER_ID && !process.env.NODE_TEST_CONTEXT && !process.execArgv.includes('--test') && !process.argv.includes('--test')) {
  startServer();
}

export { app };
export default app;

