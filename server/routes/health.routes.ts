import express from 'express';
import {
  isPrismaAvailable,
  isDatabaseReady
} from '../db/index.js';
import {
  adminMiddleware,
  AuthenticatedRequest
} from '../auth.js';
import {
  isProduction,
  getSecurityCapabilities
} from '../config/security.js';

export function registerHealthRoutes(app: express.Express): void {
  // Root API endpoint (prevents "Cannot GET /api" when root /api is requested)
  app.get(['/api', '/api/'], (req, res) => {
    const ready = isDatabaseReady();
    res.status(200).json({
      status: 'ok',
      service: 'Bushido Discipline OS API',
      ready,
      health: '/api/health',
      timestamp: new Date().toISOString()
    });
  });

  // Minimal public health check endpoint (Container & PaaS Liveness/Health Probe - never exposes sensitive diagnostics)
  app.get('/api/health', (req, res) => {
    const ready = isDatabaseReady();
    const isProd = isProduction();
    const statusCode = ready ? 200 : (isProd ? 503 : 200);

    res.status(statusCode).json({
      status: ready ? 'ok' : 'degraded',
      ready,
      timestamp: new Date().toISOString()
    });
  });

  // Public readiness probe - truthfully reports database persistence availability without diagnostic leakage
  const handleReadiness = (req: express.Request, res: express.Response) => {
    const ready = isDatabaseReady();
    if (ready) {
      return res.status(200).json({
        status: 'ready',
        ready: true,
        timestamp: new Date().toISOString()
      });
    }
    return res.status(503).json({
      status: 'unavailable',
      ready: false,
      code: 'SERVICE_UNAVAILABLE',
      messageFa: 'سرویس پایگاه داده در دسترس نیست.',
      timestamp: new Date().toISOString()
    });
  };

  app.get('/api/ready', handleReadiness);
  app.get('/api/readiness', handleReadiness);
  app.get('/api/health/ready', handleReadiness);

  // Detailed system diagnostics for administrators (Strictly protected by adminMiddleware)
  app.get('/api/admin/diagnostics', adminMiddleware, (req: AuthenticatedRequest, res) => {
    const memory = process.memoryUsage();
    res.json({
      status: 'ok',
      engine: 'Bushido Discipline OS',
      capabilities: getSecurityCapabilities(),
      nodeVersion: process.version,
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
      memoryRssMb: Math.round(memory.rss / 1024 / 1024),
      database: {
        driver: isPrismaAvailable ? 'postgresql_prisma' : 'local_file_fallback',
        isPrismaAvailable: Boolean(isPrismaAvailable),
        isReady: isDatabaseReady(),
        isServerlessVercel: Boolean(process.env.VERCEL)
      }
    });
  });

}
