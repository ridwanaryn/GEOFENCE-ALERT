/**
 * Socket.IO realtime gateway for BPBD & Volunteer Web Dashboard.
 * Events: breach:new, sos:created, sos:updated, zone:updated, broadcast:sent
 * TODO (EXECUTION.md Phase 2): Attach Socket.IO server to Fastify HTTP server.
 */
export function emitDashboardEvent(_event: string, _payload: unknown): void {}
