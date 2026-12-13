import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { DataStore } from '../db/store.js';
import { SosStatus } from '../db/types.js';
import { buildDemoScenarioZones, DemoScenarioName } from '../ingestion/mockAdapter.js';
import { RateLimitAndBreaker } from '../ingestion/rateLimiter.js';
import { RealtimeHub } from '../realtime/socket.js';
import { FcmDispatcher } from '../services/fcmService.js';
import { requireRole } from './auth.js';

const createZoneSchema = z.object({
  name: z.string().min(2),
  hazard_type: z.enum(['VOLCANO', 'VOLCANO_VEN', 'EARTHQUAKE', 'LANDSLIDE', 'CUSTOM']).default('CUSTOM'),
  alert_level: z.number().int().min(1).max(100).default(3),
  alert_tier: z.enum(['CRITICAL', 'ADVISORY']),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  default_radius_m: z.number().int().min(0).max(200000).default(5000),
  custom_polygon: z
    .object({
      type: z.literal('Polygon'),
      coordinates: z.array(z.array(z.array(z.number()))),
    })
    .nullable()
    .optional(),
  official_summary: z.string().optional(),
  rekomendasi_id: z.string().optional(),
  rekomendasi_en: z.string().optional(),
  expires_at: z.string().nullable().optional(),
});

const patchZoneSchema = z.object({
  override_radius_m: z.number().int().min(0).max(200000).nullable().optional(),
  alert_tier: z.enum(['CRITICAL', 'ADVISORY', 'NONE']).optional(),
  alert_level: z.number().int().min(1).max(100).optional(),
  is_active: z.boolean().optional(),
  rekomendasi_id: z.string().optional(),
  rekomendasi_en: z.string().optional(),
  official_summary: z.string().optional(),
});

const broadcastSchema = z.object({
  title_id: z.string().min(2),
  title_en: z.string().min(2),
  body_id: z.string().min(2),
  body_en: z.string().min(2),
  alert_tier: z.enum(['CRITICAL', 'ADVISORY']),
  target_province: z.string().nullable().optional(),
  hazard_zone_id: z.string().nullable().optional(),
});

const patchSosSchema = z.object({
  status: z.enum(['OPEN', 'ACKNOWLEDGED', 'DISPATCHED', 'RESOLVED']).optional(),
  volunteer_notes: z.string().optional(),
});

const demoScenarioSchema = z.object({
  scenario: z.enum(['MERAPI_AWAS', 'SEMERU_VEN', 'YOGYA_QUAKE_M62', 'RESET']),
});

export async function registerAdminRoutes(
  app: FastifyInstance,
  deps: {
    store: DataStore;
    hub: RealtimeHub;
    fcm: FcmDispatcher;
    limiter: RateLimitAndBreaker;
  },
): Promise<void> {
  const bothRoles = { preHandler: [requireRole('BPBD_ADMIN', 'VOLUNTEER')] };
  const adminOnly = { preHandler: [requireRole('BPBD_ADMIN')] };

  app.get('/api/v1/admin/overview', bothRoles, async () => {
    const [zones, breaches, sosList, syncLogs] = await Promise.all([
      deps.store.listHazardZones(true),
      deps.store.listBreaches(200),
      deps.store.listSosIncidents(['OPEN', 'ACKNOWLEDGED', 'DISPATCHED']),
      deps.store.listRecentSyncLogs(10),
    ]);

    return {
      kpis: {
        active_volcanoes_waspada_plus: zones.filter(
          (z) => (z.hazardType === 'VOLCANO' || z.hazardType === 'VOLCANO_VEN') && z.alertLevel >= 2,
        ).length,
        total_active_zones: zones.length,
        recent_breaches: breaches.length,
        open_sos_count: sosList.filter((s) => s.status === 'OPEN').length,
        active_sos_count: sosList.length,
      },
      quota_status: deps.limiter.getQuotaStatus(),
      sync_logs: syncLogs,
    };
  });

  app.get('/api/v1/admin/zones', bothRoles, async () => {
    const zones = await deps.store.listHazardZones(false);
    return {
      type: 'FeatureCollection',
      features: zones.map((z) => ({
        type: 'Feature',
        id: z.id,
        geometry: z.customPolygon ?? { type: 'Point', coordinates: [z.lng, z.lat] },
        properties: {
          id: z.id,
          source: z.source,
          hazard_type: z.hazardType,
          name: z.name,
          alert_level: z.alertLevel,
          alert_tier: z.alertTier,
          lat: z.lat,
          lng: z.lng,
          default_radius_m: z.defaultRadiusM,
          override_radius_m: z.overrideRadiusM,
          effective_radius_m: z.effectiveRadiusM,
          magnitude: z.magnitude,
          depth_km: z.depthKm,
          tsunami_potential: z.tsunamiPotential,
          official_summary: z.officialSummary,
          rekomendasi_id: z.rekomendasiId,
          rekomendasi_en: z.rekomendasiEn,
          is_active: z.isActive,
          updated_at: z.updatedAt,
        },
      })),
    };
  });

  app.post('/api/v1/admin/zones', adminOnly, async (request, reply) => {
    const parsed = createZoneSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid zone payload', details: parsed.error.flatten() });
    }
    const created = await deps.store.upsertHazardZone({
      source: 'BPBD_CUSTOM',
      hazardType: parsed.data.hazard_type,
      name: parsed.data.name,
      alertLevel: parsed.data.alert_level,
      alertTier: parsed.data.alert_tier,
      lat: parsed.data.lat,
      lng: parsed.data.lng,
      defaultRadiusM: parsed.data.default_radius_m,
      customPolygon: parsed.data.custom_polygon ?? null,
      officialSummary: parsed.data.official_summary ?? '',
      rekomendasiId: parsed.data.rekomendasi_id ?? '',
      rekomendasiEn: parsed.data.rekomendasi_en ?? '',
      expiresAt: parsed.data.expires_at ?? null,
      isActive: true,
    });

    deps.hub.emit('zone:updated', { action: 'UPSERT', zone: created });
    void deps.fcm.sendZoneSync();
    return reply.code(201).send({ zone: created });
  });

  app.patch('/api/v1/admin/zones/:id', adminOnly, async (request, reply) => {
    const { id } = request.params as { id: string };
    const parsed = patchZoneSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid zone patch', details: parsed.error.flatten() });
    }

    const updated = await deps.store.patchHazardZone(id, {
      overrideRadiusM: parsed.data.override_radius_m,
      alertTier: parsed.data.alert_tier,
      alertLevel: parsed.data.alert_level,
      isActive: parsed.data.is_active,
      rekomendasiId: parsed.data.rekomendasi_id,
      rekomendasiEn: parsed.data.rekomendasi_en,
      officialSummary: parsed.data.official_summary,
    });

    if (!updated) {
      return reply.code(404).send({ error: 'Hazard zone not found' });
    }

    deps.hub.emit('zone:updated', { action: 'UPSERT', zone: updated });
    void deps.fcm.sendZoneSync();
    return { zone: updated };
  });

  app.delete('/api/v1/admin/zones/:id', adminOnly, async (request, reply) => {
    const { id } = request.params as { id: string };
    const ok = await deps.store.deactivateHazardZone(id);
    if (!ok) {
      return reply.code(404).send({ error: 'Hazard zone not found' });
    }
    deps.hub.emit('zone:updated', { action: 'DELETE', zone: { id } });
    void deps.fcm.sendZoneSync();
    return { status: 'deactivated', id };
  });

  app.post('/api/v1/admin/broadcasts', adminOnly, async (request, reply) => {
    const parsed = broadcastSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid broadcast payload', details: parsed.error.flatten() });
    }

    const broadcast = await deps.store.createBroadcastAlert({
      createdBy: request.user.sub,
      titleId: parsed.data.title_id,
      titleEn: parsed.data.title_en,
      bodyId: parsed.data.body_id,
      bodyEn: parsed.data.body_en,
      alertTier: parsed.data.alert_tier,
      targetProvince: parsed.data.target_province ?? null,
      hazardZoneId: parsed.data.hazard_zone_id ?? null,
    });

    deps.hub.emit('broadcast:sent', {
      id: broadcast.id,
      title_id: broadcast.titleId,
      title_en: broadcast.titleEn,
      body_id: broadcast.bodyId,
      body_en: broadcast.bodyEn,
      alert_tier: broadcast.alertTier,
      sent_at: broadcast.sentAt,
    });
    void deps.fcm.sendManualBroadcast(broadcast);

    return reply.code(201).send({ broadcast });
  });

  app.get('/api/v1/incidents/breaches', bothRoles, async (request) => {
    const query = request.query as { limit?: string; tier?: string };
    const limit = Math.min(200, Math.max(1, Number(query.limit ?? 50)));
    const breaches = await deps.store.listBreaches(limit, query.tier);
    return { breaches };
  });

  app.get('/api/v1/incidents/sos', bothRoles, async (request) => {
    const query = request.query as { status?: string };
    const statuses = query.status
      ? (query.status.split(',').map((s) => s.trim()) as SosStatus[])
      : undefined;
    const incidents = await deps.store.listSosIncidents(statuses);
    return { incidents };
  });

  app.patch('/api/v1/incidents/sos/:id', bothRoles, async (request, reply) => {
    const { id } = request.params as { id: string };
    const parsed = patchSosSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid SOS update', details: parsed.error.flatten() });
    }

    const updated = await deps.store.updateSosIncident(id, {
      status: parsed.data.status,
      assignedTo: request.user.sub,
      volunteerNotes: parsed.data.volunteer_notes,
    });
    if (!updated) {
      return reply.code(404).send({ error: 'SOS incident not found' });
    }

    deps.hub.emit('sos:updated', {
      id: updated.id,
      status: updated.status,
      assigned_to_name: updated.assignedToName,
      volunteer_notes: updated.volunteerNotes,
      updated_at: updated.updatedAt,
    });
    void deps.fcm.sendSosStatusUpdate({
      incidentId: updated.id,
      deviceId: updated.deviceId,
      status: updated.status,
      assignedToName: updated.assignedToName ?? null,
      volunteerNotes: updated.volunteerNotes,
    });
    return { incident: updated };
  });

  app.post('/api/v1/admin/demo/scenario', adminOnly, async (request, reply) => {
    const parsed = demoScenarioSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid demo scenario', details: parsed.error.flatten() });
    }
    const scenario = parsed.data.scenario as DemoScenarioName;

    if (scenario === 'RESET') {
      await deps.store.deleteDemoMockZones();
      const zones = await deps.store.listHazardZones(true);
      deps.hub.emit('zone:updated', { action: 'RESET', zones });
      void deps.fcm.sendZoneSync();
      return { status: 'reset', zones_count: zones.length };
    }

    const scenarioZones = buildDemoScenarioZones(scenario);
    const updatedZones = [];
    for (const z of scenarioZones) {
      const saved = await deps.store.upsertHazardZone(z);
      updatedZones.push(saved);
      deps.hub.emit('zone:updated', { action: 'UPSERT', zone: saved });
    }
    void deps.fcm.sendZoneSync();
    return { status: 'applied', scenario, zones: updatedZones };
  });
}
