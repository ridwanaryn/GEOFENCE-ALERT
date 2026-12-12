import assert from 'node:assert/strict';
import test from 'node:test';
import { buildApp } from '../src/app.js';
import { AppEnv } from '../src/config/env.js';
import { MemoryStore } from '../src/db/store.js';
import { extractRadiusMeters, resolveEffectiveRadius } from '../src/ingestion/radiusExtractor.js';
import { RateLimitAndBreaker } from '../src/ingestion/rateLimiter.js';
import { runIngestionCycle } from '../src/ingestion/scheduler.js';
import { RealtimeHub } from '../src/realtime/socket.js';

const createSpyHub = (): {
  hub: RealtimeHub;
  events: Array<{ event: string; payload: unknown }>;
} => {
  const events: Array<{ event: string; payload: unknown }> = [];
  return {
    events,
    hub: {
      emit(event, payload) {
        events.push({ event, payload });
      },
      async close() {},
    },
  };
};

const testEnv: AppEnv = {
  PORT: 0,
  NODE_ENV: 'test',
  DATABASE_URL: '',
  USE_MEMORY_DB: true,
  JWT_SECRET: 'test-jwt-secret',
  MAGMA_BASE_URL: 'https://mock.local',
  MAGMA_APP_ID: 'mock-app',
  MAGMA_SECRET_KEY: 'mock-secret',
  MAGMA_MAX_CALLS_PER_HOUR: 30,
  BMKG_BASE_URL: 'https://mock-bmkg.local',
  DEMO_MODE: true,
  FIREBASE_SERVICE_ACCOUNT_PATH: '',
};

test('radiusExtractor parses valid radii, clamps bounds, and respects BPBD override', () => {
  assert.equal(extractRadiusMeters('Tidak beraktivitas dalam radius 5 km dari kawah', 3000), 5000);
  assert.equal(extractRadiusMeters('sejauh 13 km di sektor tenggara', 5000), 13000);
  assert.equal(extractRadiusMeters('radius 100 km luar biasa', 5000), 5000);
  assert.equal(extractRadiusMeters('tidak ada angka', 7000), 7000);
  assert.equal(resolveEffectiveRadius(9000, 'radius 5 km', 7000), 9000);
});

test('RateLimitAndBreaker enforces hourly quota and circuit breaker backoff', () => {
  const limiter = new RateLimitAndBreaker(2);
  assert.equal(limiter.canCall('MAGMA_V2', 1000).allowed, true);
  limiter.recordCall(1000);
  limiter.recordCall(2000);
  assert.equal(limiter.canCall('MAGMA_V2', 3000).allowed, false);
  // After 1 hour + 1ms, window clears
  assert.equal(limiter.canCall('MAGMA_V2', 3_601_001).allowed, true);

  limiter.recordFailure('BMKG', 10_000);
  assert.equal(limiter.canCall('BMKG', 20_000).allowed, false);
  limiter.recordSuccess('BMKG');
  assert.equal(limiter.canCall('BMKG', 20_000).allowed, true);
});

test('Geohash-6 single-flight cache triggers <= 1 upstream call for 20 concurrent requests', async () => {
  let upstreamCalls = 0;
  const store = new MemoryStore();

  const { hub } = createSpyHub();
  const { app } = await buildApp({
    env: testEnv,
    store,
    hub,
    myLocationFetcher: async () => {
      upstreamCalls++;
      await new Promise((r) => setTimeout(r, 30));
      return {
        success: true,
        data: {
          provinsi: 'JAWA BARAT',
          kab_kota: 'MAJALENGKA',
          ground_movement: { unsur: 'Tinggi', keterangan: 'Kerentanan tinggi' },
          earthquake: { namobj: 'VI MMI' },
        },
      };
    },
  });

  try {
    const responses = await Promise.all(
      Array.from({ length: 20 }, () =>
        app.inject({ method: 'GET', url: '/api/v1/geohazard/check?lat=-6.836&lng=108.227' }),
      ),
    );

    assert.equal(upstreamCalls, 1);
    for (const res of responses) {
      assert.equal(res.statusCode, 200);
      const body = res.json();
      assert.equal(body.landslide_level, 'Tinggi');
      assert.equal(body.geohash6.length, 6);
    }

    const second = await app.inject({
      method: 'GET',
      url: '/api/v1/geohazard/check?lat=-6.836&lng=108.227',
    });
    assert.equal(second.json().cache_hit, true);
    assert.equal(upstreamCalls, 1);
  } finally {
    await app.close();
  }
});

test('Ingestion circuit breaker trips on HTTP 429 and falls back without crashing', async () => {
  const store = new MemoryStore();
  const { hub } = createSpyHub();
  const { app, ingestionCtx } = await buildApp({
    env: testEnv,
    store,
    hub,
    fetchImpl: async () => new Response('Rate limited', { status: 429 }),
  });

  try {
    const result = await runIngestionCycle(ingestionCtx);
    assert.equal(result.usedMockFallback, true);
    const logs = await store.listRecentSyncLogs(5);
    assert.ok(logs.some((l) => l.status === 'RATE_LIMITED' && l.httpCode === 429));

    const snap = await app.inject({ method: 'GET', url: '/api/v1/sync/snapshot' });
    assert.equal(snap.statusCode, 200);
    assert.ok(snap.json().zones.length >= 4);
  } finally {
    await app.close();
  }
});

test('RBAC, Radius Override, Snapshot Sync, SOS & RealtimeHub event emission flow', async () => {
  const store = new MemoryStore();
  const { hub, events: receivedEvents } = createSpyHub();
  const { app } = await buildApp({ env: testEnv, store, hub });

  try {
    // 1. Login as Volunteer and verify 403 on Admin-only endpoints
    const volLogin = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'relawan@bpbd.demo', password: 'relawan123' },
    });
    assert.equal(volLogin.statusCode, 200);
    const volToken = volLogin.json().access_token;

    const forbiddenPatch = await app.inject({
      method: 'PATCH',
      url: '/api/v1/admin/zones/volcano:MER',
      headers: { Authorization: `Bearer ${volToken}` },
      payload: { override_radius_m: 9000 },
    });
    assert.equal(forbiddenPatch.statusCode, 403);

    const forbiddenBroadcast = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/broadcasts',
      headers: { Authorization: `Bearer ${volToken}` },
      payload: {
        title_id: 'Tes',
        title_en: 'Test',
        body_id: 'Isi',
        body_en: 'Body',
        alert_tier: 'CRITICAL',
      },
    });
    assert.equal(forbiddenBroadcast.statusCode, 403);

    // 2. Login as BPBD_ADMIN and override Merapi radius to 9000m
    const adminLogin = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'admin@bpbd.demo', password: 'admin123' },
    });
    assert.equal(adminLogin.statusCode, 200);
    const adminToken = adminLogin.json().access_token;

    const overrideRes = await app.inject({
      method: 'PATCH',
      url: '/api/v1/admin/zones/volcano:MER',
      headers: { Authorization: `Bearer ${adminToken}` },
      payload: { override_radius_m: 9000 },
    });
    assert.equal(overrideRes.statusCode, 200);
    assert.equal(overrideRes.json().zone.effectiveRadiusM, 9000);

    const snap = await app.inject({ method: 'GET', url: '/api/v1/sync/snapshot' });
    const merapi = snap.json().zones.find((z: { id: string }) => z.id === 'volcano:MER');
    assert.equal(merapi.effective_radius_m, 9000);

    // 3. Submit SOS from Mobile -> emits sos:created -> Volunteer updates to DISPATCHED -> emits sos:updated
    const sosRes = await app.inject({
      method: 'POST',
      url: '/api/v1/sos',
      payload: {
        device_id: '11111111-1111-4111-8111-111111111111',
        lat: -7.568,
        lng: 110.445,
        battery_pct: 34,
        hazard_zone_id: 'volcano:MER',
        sos_profile: { name: 'Budi Santoso', blood_type: 'O' },
        is_simulated: true,
        triggered_at: new Date().toISOString(),
      },
    });
    assert.equal(sosRes.statusCode, 201);
    const incidentId = sosRes.json().incident_id;

    const dispatchRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/incidents/sos/${incidentId}`,
      headers: { Authorization: `Bearer ${volToken}` },
      payload: { status: 'DISPATCHED', volunteer_notes: 'Tim SAR menuju lokasi' },
    });
    assert.equal(dispatchRes.statusCode, 200);
    assert.equal(dispatchRes.json().incident.status, 'DISPATCHED');

    const names = receivedEvents.map((e) => e.event);
    assert.ok(names.includes('zone:updated'));
    assert.ok(names.includes('sos:created'));
    assert.ok(names.includes('sos:updated'));
  } finally {
    await app.close();
  }
});
