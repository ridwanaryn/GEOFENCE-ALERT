import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import rateLimit from '@fastify/rate-limit';
import Fastify, { FastifyInstance } from 'fastify';
import { AppEnv, env as defaultEnv } from './config/env.js';
import { DataStore, MemoryStore, PostgresStore } from './db/store.js';
import { BmkgClient } from './ingestion/bmkgClient.js';
import { GeohazardCacheService, MyLocationFetcher } from './ingestion/geohazardCache.js';
import { MagmaPublicClient } from './ingestion/magmaPublicClient.js';
import { FetchLike, MagmaV2Client } from './ingestion/magmaV2Client.js';
import { buildMockMyLocationPayload } from './ingestion/mockAdapter.js';
import { RateLimitAndBreaker } from './ingestion/rateLimiter.js';
import { IngestionContext, runIngestionCycle, startIngestionScheduler } from './ingestion/scheduler.js';
import { attachSocketHub, RealtimeHub } from './realtime/socket.js';
import { registerAdminRoutes } from './routes/admin.js';
import { registerAuthRoutes } from './routes/auth.js';
import { registerPublicMobileRoutes } from './routes/publicMobile.js';
import { createFcmDispatcher } from './services/fcmService.js';

export interface BuildAppOptions {
  env?: AppEnv;
  store?: DataStore;
  hub?: RealtimeHub;
  fetchImpl?: FetchLike;
  myLocationFetcher?: MyLocationFetcher;
  enableScheduler?: boolean;
}

export async function buildApp(options: BuildAppOptions = {}): Promise<{
  app: FastifyInstance;
  store: DataStore;
  hub: RealtimeHub;
  limiter: RateLimitAndBreaker;
  ingestionCtx: IngestionContext;
}> {
  const cfg = options.env ?? defaultEnv;
  const store: DataStore =
    options.store ??
    (cfg.USE_MEMORY_DB ? new MemoryStore() : new PostgresStore(cfg.DATABASE_URL));

  const app = Fastify({ logger: cfg.NODE_ENV !== 'test' });
  await app.register(cors, { origin: true });
  await app.register(rateLimit, { max: 300, timeWindow: '1 minute' });
  await app.register(jwt, { secret: cfg.JWT_SECRET });

  const hub = options.hub ?? attachSocketHub(app.server);
  const limiter = new RateLimitAndBreaker(cfg.MAGMA_MAX_CALLS_PER_HOUR);
  const fcm = createFcmDispatcher(store, cfg.FIREBASE_SERVICE_ACCOUNT_PATH);

  const magmaV2 = new MagmaV2Client(
    cfg.MAGMA_BASE_URL,
    cfg.MAGMA_APP_ID,
    cfg.MAGMA_SECRET_KEY,
    limiter,
    options.fetchImpl,
    cfg.NODE_ENV === 'test' ? null : undefined,
  );
  const magmaPublic = new MagmaPublicClient(cfg.MAGMA_BASE_URL, limiter, options.fetchImpl);
  const bmkg = new BmkgClient(cfg.BMKG_BASE_URL, limiter, options.fetchImpl);

  const myLocationFetcher: MyLocationFetcher =
    options.myLocationFetcher ??
    (async (lat, lng) => {
      try {
        return await magmaPublic.fetchMyLocation(lat, lng);
      } catch {
        return buildMockMyLocationPayload(lat, lng);
      }
    });

  const geohazardCache = new GeohazardCacheService(store, myLocationFetcher);

  const ingestionCtx: IngestionContext = {
    store,
    limiter,
    magmaV2,
    magmaPublic,
    bmkg,
    demoMode: cfg.DEMO_MODE,
    onEscalation: async () => {
      await fcm.sendZoneSync();
    },
  };

  app.get('/health', async () => ({
    status: 'ok',
    service: 'geofence-alert-backend',
    demoMode: cfg.DEMO_MODE,
    quota: limiter.getQuotaStatus(),
    timestamp: new Date().toISOString(),
  }));

  await registerAuthRoutes(app, store);
  await registerPublicMobileRoutes(app, { store, geohazardCache, hub });
  await registerAdminRoutes(app, { store, hub, fcm, limiter });

  let tasks: Array<{ stop: () => void }> = [];
  if (options.enableScheduler) {
    void runIngestionCycle(ingestionCtx);
    tasks = startIngestionScheduler(ingestionCtx);
  }

  app.addHook('onClose', async () => {
    for (const t of tasks) t.stop();
    await hub.close();
    await store.close();
  });

  return { app, store, hub, limiter, ingestionCtx };
}
