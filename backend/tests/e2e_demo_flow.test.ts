import assert from 'node:assert/strict';
import test from 'node:test';
import { buildApp } from '../src/app.js';
import { AppEnv } from '../src/config/env.js';
import { MemoryStore } from '../src/db/store.js';
import { RealtimeHub } from '../src/realtime/socket.js';

const testEnv: AppEnv = {
  PORT: 0,
  NODE_ENV: 'test',
  DATABASE_URL: '',
  USE_MEMORY_DB: true,
  JWT_SECRET: 'e2e-demo-jwt-secret',
  MAGMA_BASE_URL: 'https://mock.local',
  MAGMA_APP_ID: '',
  MAGMA_SECRET_KEY: '',
  MAGMA_MAX_CALLS_PER_HOUR: 30,
  BMKG_BASE_URL: 'https://mock-bmkg.local',
  DEMO_MODE: true,
  FIREBASE_SERVICE_ACCOUNT_PATH: '',
};

function makeSpyHub() {
  const emitted: Array<{ event: string; payload: unknown }> = [];
  const hub: RealtimeHub = {
    emit(event, payload) {
      emitted.push({ event, payload });
    },
    async close() {},
  };
  return { hub, emitted };
}

test('Phase 7 E2E Demo Flow: Merapi Breach -> 1-Tap SOS -> Volunteer Triage -> Admin Custom Zone & Quake -> Reset', async () => {
  const store = new MemoryStore();
  const { hub, emitted } = makeSpyHub();
  const { app } = await buildApp({ env: testEnv, store, hub });

  try {
    // 1. Login BPBD_ADMIN and VOLUNTEER
    const adminLogin = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'admin@bpbd.demo', password: 'admin123' },
    });
    assert.equal(adminLogin.statusCode, 200);
    const adminToken = adminLogin.json().access_token;

    const volLogin = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'relawan@bpbd.demo', password: 'relawan123' },
    });
    assert.equal(volLogin.statusCode, 200);
    const volToken = volLogin.json().access_token;

    // 2. Apply MERAPI_AWAS demo scenario & citizen enters breach zone
    const merapiScenario = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/demo/scenario',
      headers: { Authorization: `Bearer ${adminToken}` },
      payload: { scenario: 'MERAPI_AWAS' },
    });
    assert.equal(merapiScenario.statusCode, 200);

    const breachRes = await app.inject({
      method: 'POST',
      url: '/api/v1/events/breach',
      payload: {
        device_id: '22222222-2222-4222-8222-222222222222',
        hazard_zone_id: 'volcano:MER',
        alert_tier: 'CRITICAL',
        lat: -7.569,
        lng: 110.4457,
        is_simulated: true,
        occurred_at: new Date().toISOString(),
      },
    });
    assert.equal(breachRes.statusCode, 201);

    // 3. Register citizen device token, send 1-Tap SOS -> Volunteer walks OPEN -> ACKNOWLEDGED -> DISPATCHED -> RESOLVED
    const regRes = await app.inject({
      method: 'POST',
      url: '/api/v1/devices/register',
      payload: {
        device_id: '22222222-2222-4222-8222-222222222222',
        fcm_token: 'mock-fcm-token-citizen',
        platform: 'android',
        locale: 'id',
      },
    });
    assert.equal(regRes.statusCode, 200);

    const sosRes = await app.inject({
      method: 'POST',
      url: '/api/v1/sos',
      payload: {
        device_id: '22222222-2222-4222-8222-222222222222',
        lat: -7.569,
        lng: 110.4457,
        battery_pct: 42,
        hazard_zone_id: 'volcano:MER',
        sos_profile: { name: 'Andi Wijaya', phone: '08123456789', blood_type: 'AB' },
        is_simulated: true,
        triggered_at: new Date().toISOString(),
      },
    });
    assert.equal(sosRes.statusCode, 201);
    const sosId = sosRes.json().incident_id;

    // Verify wrong device_id gets 403 on GET /api/v1/sos/:id
    const wrongDeviceRes = await app.inject({
      method: 'GET',
      url: `/api/v1/sos/${sosId}?device_id=99999999-9999-4999-8999-999999999999`,
    });
    assert.equal(wrongDeviceRes.statusCode, 403);

    for (const status of ['ACKNOWLEDGED', 'DISPATCHED', 'RESOLVED'] as const) {
      const patchRes = await app.inject({
        method: 'PATCH',
        url: `/api/v1/incidents/sos/${sosId}`,
        headers: { Authorization: `Bearer ${volToken}` },
        payload: { status, volunteer_notes: `Step ${status}` },
      });
      assert.equal(patchRes.statusCode, 200);
      assert.equal(patchRes.json().incident.status, status);

      const pollRes = await app.inject({
        method: 'GET',
        url: `/api/v1/sos/${sosId}?device_id=22222222-2222-4222-8222-222222222222`,
      });
      assert.equal(pollRes.statusCode, 200);
      assert.equal(pollRes.json().status, status);
      assert.equal(pollRes.json().volunteer_notes, `Step ${status}`);
      assert.ok(pollRes.json().assigned_to_name);
    }

    // 4. BPBD Admin overrides Merapi radius & creates custom polygon -> reflected in mobile snapshot
    const overrideRes = await app.inject({
      method: 'PATCH',
      url: '/api/v1/admin/zones/volcano:MER',
      headers: { Authorization: `Bearer ${adminToken}` },
      payload: { override_radius_m: 8500 },
    });
    assert.equal(overrideRes.statusCode, 200);

    const customPolyRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/zones',
      headers: { Authorization: `Bearer ${adminToken}` },
      payload: {
        name: 'Koridor Lahar Kali Gendol',
        alert_tier: 'CRITICAL',
        lat: -7.6,
        lng: 110.45,
        default_radius_m: 0,
        custom_polygon: {
          type: 'Polygon',
          coordinates: [
            [
              [110.44, -7.58],
              [110.46, -7.58],
              [110.46, -7.62],
              [110.44, -7.62],
              [110.44, -7.58],
            ],
          ],
        },
      },
    });
    assert.equal(customPolyRes.statusCode, 201);

    // 5. Trigger YOGYA_QUAKE_M62 -> check snapshot -> RESET
    const quakeRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/demo/scenario',
      headers: { Authorization: `Bearer ${adminToken}` },
      payload: { scenario: 'YOGYA_QUAKE_M62' },
    });
    assert.equal(quakeRes.statusCode, 200);

    const snap = await app.inject({ method: 'GET', url: '/api/v1/sync/snapshot' });
    const zones = snap.json().zones as Array<{ id: string; effective_radius_m: number; custom_polygon: unknown }>;
    assert.equal(zones.find((z) => z.id === 'volcano:MER')?.effective_radius_m, 8500);
    assert.ok(zones.some((z) => z.custom_polygon !== null));
    assert.equal(zones.find((z) => z.id === 'demo:quake:YOGYA62')?.effective_radius_m, 50000);

    const resetRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/demo/scenario',
      headers: { Authorization: `Bearer ${adminToken}` },
      payload: { scenario: 'RESET' },
    });
    assert.equal(resetRes.statusCode, 200);

    // 6. Manual emergency broadcast is delivered via public polling endpoint & realtime hub
    const broadcastPost = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/broadcasts',
      headers: { Authorization: `Bearer ${adminToken}` },
      payload: {
        title_id: 'PERINGATAN DINI BPBD',
        title_en: 'BPBD EARLY WARNING',
        body_id: 'Warga di lereng selatan segera evakuasi.',
        body_en: 'Residents near the southern slope evacuate immediately.',
        alert_tier: 'CRITICAL',
      },
    });
    assert.equal(broadcastPost.statusCode, 201);

    const broadcastGet = await app.inject({ method: 'GET', url: '/api/v1/broadcasts' });
    assert.equal(broadcastGet.statusCode, 200);
    const broadcasts = broadcastGet.json().broadcasts as Array<{
      title_id: string;
      body_id: string;
      alert_tier: string;
    }>;
    assert.equal(broadcasts.length, 1);
    assert.equal(broadcasts[0].title_id, 'PERINGATAN DINI BPBD');
    assert.equal(broadcasts[0].body_id, 'Warga di lereng selatan segera evakuasi.');
    assert.equal(broadcasts[0].alert_tier, 'CRITICAL');

    const eventNames = emitted.map((e) => e.event);
    assert.ok(eventNames.includes('breach:new'));
    assert.ok(eventNames.includes('sos:created'));
    assert.ok(eventNames.includes('sos:updated'));
    assert.ok(eventNames.includes('zone:updated'));
    assert.ok(eventNames.includes('broadcast:sent'));
  } finally {
    await app.close();
  }
});

test('Phase 7 Load Burst: 50 concurrent Geohash-6 checks across 2 cells make <= 2 upstream calls', async () => {
  let upstreamCalls = 0;
  const store = new MemoryStore();
  const { hub } = makeSpyHub();

  const { app } = await buildApp({
    env: testEnv,
    store,
    hub,
    myLocationFetcher: async (lat) => {
      upstreamCalls++;
      await new Promise((r) => setTimeout(r, 20));
      return {
        success: true,
        data: {
          provinsi: lat < -7 ? 'DI YOGYAKARTA' : 'JAWA BARAT',
          ground_movement: { unsur: 'Tinggi' },
        },
      };
    },
  });

  try {
    const cellA = Array.from({ length: 25 }, () =>
      app.inject({ method: 'GET', url: '/api/v1/geohazard/check?lat=-6.8360&lng=108.2270' }),
    );
    const cellB = Array.from({ length: 25 }, () =>
      app.inject({ method: 'GET', url: '/api/v1/geohazard/check?lat=-7.5420&lng=110.4460' }),
    );
    const all = await Promise.all([...cellA, ...cellB]);
    assert.equal(all.length, 50);
    for (const r of all) assert.equal(r.statusCode, 200);
    assert.ok(upstreamCalls <= 2, `Expected <= 2 upstream calls, got ${upstreamCalls}`);
  } finally {
    await app.close();
  }
});
