import type { Express } from 'express';
import { registerHealthRoutes } from './health.routes.js';
import { registerAuthRoutes } from './auth.routes.js';
import { registerCyclesRoutes } from './cycles.routes.js';
import { registerLogsRoutes } from './logs.routes.js';

/**
 * Mount modular API route clusters onto the root Express app.
 *
 * Routes register directly on `app` (not nested Routers) so existing
 * `app._router.stack` contract tests and Vercel path matching stay intact.
 *
 * Extension seam (cycle-journey CJ3+): register product-event batch routes here, e.g.
 *   import { registerEventsRoutes } from './events.routes.js';
 *   registerEventsRoutes(app);
 * Keep event ingestion out of domain route files so analytics stays independently mergeable.
 */
export function mountApiRoutes(app: Express): void {
  registerHealthRoutes(app);
  registerAuthRoutes(app);
  registerCyclesRoutes(app);
  registerLogsRoutes(app);
}
