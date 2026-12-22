import type { Express } from 'express';
import { registerHealthRoutes } from './health.routes.js';
import { registerAuthRoutes } from './auth.routes.js';
import { registerCyclesRoutes } from './cycles.routes.js';
import { registerLogsRoutes } from './logs.routes.js';
import { registerBootcampRoutes } from './bootcamp.routes.js';
import { registerPaymentRoutes } from './payment.routes.js';
import { registerAdminRoutes } from './admin.routes.js';
import { registerEventsRoutes } from './events.routes.js';
import { registerReviewsRoutes } from './reviews.routes.js';
import { registerGoalsRoutes } from './goals.routes.js';
import { registerAccountRoutes } from './account.routes.js';
import { registerSyncRoutes } from './sync.routes.js';
import { registerPassRoutes } from './pass.routes.js';
import { registerCalendarRoutes } from './calendar.routes.js';

/**
 * Mount modular API route clusters onto the root Express app.
 *
 * Routes register directly on `app` (not nested Routers) so existing
 * `app._router.stack` contract tests and Vercel path matching stay intact.
 */
export function mountApiRoutes(app: Express): void {
  registerHealthRoutes(app);
  registerCalendarRoutes(app);
  registerAuthRoutes(app);
  registerEventsRoutes(app);
  registerReviewsRoutes(app);
  registerGoalsRoutes(app);
  registerAccountRoutes(app);
  registerSyncRoutes(app);
  registerCyclesRoutes(app);
  registerLogsRoutes(app);
  registerBootcampRoutes(app);
  registerPaymentRoutes(app);
  registerPassRoutes(app);
  registerAdminRoutes(app);
}
