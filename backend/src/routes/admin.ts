import type { FastifyInstance } from 'fastify';

/**
 * Admin & Volunteer routes: /admin/zones, /admin/broadcasts, /incidents/sos, /admin/demo/scenario
 * TODO (EXECUTION.md Phase 2): Implement RBAC-protected handlers.
 */
export async function registerAdminRoutes(_app: FastifyInstance): Promise<void> {}
