import Fastify from 'fastify';
import cors from '@fastify/cors';
import { env } from './config/env.js';

const app = Fastify({ logger: true });

await app.register(cors, { origin: true });

app.get('/health', async () => {
  return {
    status: 'ok',
    service: 'geofence-alert-backend',
    demoMode: env.DEMO_MODE,
    timestamp: new Date().toISOString(),
  };
});

// TODO (EXECUTION.md Phase 1-2): Register publicMobile, auth, admin routes, Socket.IO, and ingestion scheduler.

const start = async () => {
  try {
    await app.listen({ port: env.PORT, host: '0.0.0.0' });
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
};

start();
