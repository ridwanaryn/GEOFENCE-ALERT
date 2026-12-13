import assert from 'node:assert/strict';
import test from 'node:test';
import { buildApp } from '../src/app.js';
import { AppEnv } from '../src/config/env.js';
import { MemoryStore } from '../src/db/store.js';
import { MagmaPublicClient } from '../src/ingestion/magmaPublicClient.js';
import { MagmaV2Client, parseIndonesianCoords } from '../src/ingestion/magmaV2Client.js';
import { extractRadiusMeters, resolveEffectiveRadius } from '../src/ingestion/radiusExtractor.js';
import { parseRetryAfterMs, RateLimitAndBreaker } from '../src/ingestion/rateLimiter.js';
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

    // 4. Demo scenarios & DELETE /api/v1/admin/zones/:id
    const demoRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/demo/scenario',
      headers: { Authorization: `Bearer ${adminToken}` },
      payload: { scenario: 'YOGYA_QUAKE_M62' },
    });
    assert.equal(demoRes.statusCode, 200);
    assert.equal(demoRes.json().zones[0].id, 'demo:quake:YOGYA62');

    const delRes = await app.inject({
      method: 'DELETE',
      url: '/api/v1/admin/zones/demo:quake:YOGYA62',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(delRes.statusCode, 200);

    const resetRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/demo/scenario',
      headers: { Authorization: `Bearer ${adminToken}` },
      payload: { scenario: 'RESET' },
    });
    assert.equal(resetRes.statusCode, 200);
  } finally {
    await app.close();
  }
});

test('parseIndonesianCoords, ground-movement 7-day escalation, and CAP 1.2 XML parsing', async () => {
  const north = parseIndonesianCoords('koordinat 0,347016° LU dan 99,196242° BT');
  assert.deepEqual(north, { lat: 0.347016, lng: 99.196242 });

  const south = parseIndonesianCoords('posisi 7,542° LS dan 110,446° BT');
  assert.deepEqual(south, { lat: -7.542, lng: 110.446 });

  const limiter = new RateLimitAndBreaker(30);
  const recentIso = new Date(Date.now() - 2 * 86_400_000).toISOString();
  const oldIso = new Date(Date.now() - 10 * 86_400_000).toISOString();

  const magmaRecent = new MagmaV2Client('https://mock.local', 'id', 'sec', limiter, async (url) => {
    if (String(url).includes('login')) {
      return new Response(JSON.stringify({ token: 'tok', expired_at: '2028-01-01 00:00:00' }), { status: 200 });
    }
    return new Response(
      JSON.stringify({
        success: true,
        data: {
          laporan: {
            id: 'gm-1',
            judul: 'Gerakan Tanah Majalengka',
            iso_datetime: recentIso,
            deskripsi: '<p>Terletak pada koordinat 6,836° LS dan 108,227° BT.</p>',
            rekomendasi: '<p>Jauhi tebing curam.</p>',
          },
        },
      }),
      { status: 200 },
    );
  });

  const escalated = await magmaRecent.fetchLatestGroundMovement();
  assert.ok(escalated);
  assert.equal(escalated.alertTier, 'CRITICAL');
  assert.equal(escalated.defaultRadiusM, 5000);
  assert.equal(escalated.lat, -6.836);

  const magmaOld = new MagmaV2Client('https://mock.local', 'id', 'sec', limiter, async (url) => {
    if (String(url).includes('login')) {
      return new Response(JSON.stringify({ token: 'tok', expired_at: '2028-01-01 00:00:00' }), { status: 200 });
    }
    return new Response(
      JSON.stringify({
        success: true,
        data: {
          laporan: {
            id: 'gm-old',
            judul: 'Laporan Lama',
            iso_datetime: oldIso,
            deskripsi: '6,836 LS dan 108,227 BT',
          },
        },
      }),
      { status: 200 },
    );
  });
  assert.equal(await magmaOld.fetchLatestGroundMovement(), null);

  const recentSent = new Date(Date.now() - 30 * 60_000).toISOString();
  const capXml = `<?xml version="1.0" encoding="UTF-8"?>
<alert xmlns="urn:oasis:names:tc:emergency:cap:1.2">
  <identifier>2026SMR999</identifier>
  <sent>${recentSent}</sent>
  <info>
    <headline>Semeru — Volcanic Eruption</headline>
    <description>Kolom abu teramati</description>
    <instruction>Jauhi radius 10 km</instruction>
    <area><circle>-8.108,112.92 10</circle></area>
  </info>
</alert>`;

  const pubClient = new MagmaPublicClient('https://mock.local', limiter, async () => {
    return new Response(capXml, { status: 200 });
  });
  const capZone = await pubClient.fetchCapVenZone('https://mock.local/api/public/cap/ven/1');
  assert.ok(capZone);
  assert.equal(capZone.source, 'MAGMA_CAP');
  assert.equal(capZone.defaultRadiusM, 10_000);
  assert.equal(capZone.lat, -8.108);
});

test('MAGMA login single-flight lock, <24h token reuse, 1h cooldown, and Retry-After enforcement', async () => {
  assert.equal(parseRetryAfterMs('1800', 1000), 1_800_000);
  const futureDate = new Date(Date.now() + 120_000).toUTCString();
  const parsedDateMs = parseRetryAfterMs(futureDate);
  assert.ok(parsedDateMs !== null && parsedDateMs > 100_000 && parsedDateMs <= 125_000);
  assert.equal(parseRetryAfterMs('invalid'), null);

  // 1. Cold-start Promise.all + short-lived token (6h remaining) triggers strictly 1 login
  let loginCalls = 0;
  const sixHoursLater = new Date(Date.now() + 6 * 3_600_000).toISOString().replace('T', ' ').slice(0, 19);
  const limiter = new RateLimitAndBreaker(30);
  const client = new MagmaV2Client(
    'https://mock.local',
    'app',
    'sec',
    limiter,
    async (url) => {
      const u = String(url);
      if (u.includes('/api/login/stakeholder')) {
        loginCalls++;
        await new Promise((r) => setTimeout(r, 20));
        return new Response(JSON.stringify({ token: 'tok-6h', expired_at: sixHoursLater }), { status: 200 });
      }
      if (u.includes('/api/v2/volcano/list')) {
        return new Response(JSON.stringify([]), { status: 200 });
      }
      if (u.includes('/api/v2/volcano/var')) {
        return new Response(JSON.stringify([]), { status: 200 });
      }
      return new Response(JSON.stringify({ data: null }), { status: 200 });
    },
    null,
  );

  await client.fetchVolcanoZones(); // Promise.all of list + var
  await client.fetchLatestEruptionZone();
  assert.equal(loginCalls, 1, 'Expected strictly 1 login call across concurrent + short-lived token reuse');

  // 2. HTTP 429 with Retry-After blocks subsequent login attempts within cooldown
  let rateLimitedCalls = 0;
  const limiter2 = new RateLimitAndBreaker(30);
  const client429 = new MagmaV2Client(
    'https://mock.local',
    'app',
    'sec',
    limiter2,
    async () => {
      rateLimitedCalls++;
      return new Response('Too Many Requests', { status: 429, headers: { 'Retry-After': '1800' } });
    },
    null,
  );

  await assert.rejects(() => client429.fetchVolcanoZones(), /HTTP 429/);
  await assert.rejects(() => client429.fetchVolcanoZones(), /Retry-After/);
  assert.equal(rateLimitedCalls, 1, 'Retry-After should block repeated login attempts');
});
