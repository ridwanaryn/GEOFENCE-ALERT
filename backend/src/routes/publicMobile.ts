import type { FastifyInstance } from 'fastify';

/**
 * Public mobile routes: /sync/snapshot, /geohazard/check, /devices/register, /events/breach, /sos
 * TODO (EXECUTION.md Phase 1-2): Implement full handlers and Zod validation.
 */
export async function registerPublicMobileRoutes(_app: FastifyInstance): Promise<void> {}
