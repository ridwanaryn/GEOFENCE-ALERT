import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { DataStore } from '../db/store.js';
import { GeohazardCacheService } from '../ingestion/geohazardCache.js';
import { RealtimeHub } from '../realtime/socket.js';

const deviceSchema = z.object({
  device_id: z.string().uuid(),
  fcm_token: z.string().min(1),
  platform: z.enum(['android', 'ios']),
  locale: z.string().max(5).default('id'),
  last_province: z.string().nullable().optional(),
});

const singleBreachSchema = z.object({
  device_id: z.string().uuid(),
  hazard_zone_id: z.string().min(1),
  alert_tier: z.enum(['CRITICAL', 'ADVISORY']),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  accuracy_m: z.number().nullable().optional(),
  is_simulated: z.boolean().optional(),
  occurred_at: z.string().min(1),
});

const breachBodySchema = z.union([
  z.object({ events: z.array(singleBreachSchema).min(1) }),
  singleBreachSchema,
]);

const sosSchema = z.object({
  device_id: z.string().uuid(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  accuracy_m: z.number().nullable().optional(),
  battery_pct: z.number().int().min(0).max(100).nullable().optional(),
  hazard_zone_id: z.string().nullable().optional(),
  sos_profile: z
    .object({
      name: z.string().optional(),
      phone: z.string().optional(),
      blood_type: z.string().optional(),
      medical_note: z.string().optional(),
      emergency_contact: z.string().optional(),
    })
    .nullable()
    .optional(),
  is_simulated: z.boolean().optional(),
  triggered_at: z.string().min(1),
});

export async function registerPublicMobileRoutes(
  app: FastifyInstance,
  deps: { store: DataStore; geohazardCache: GeohazardCacheService; hub: RealtimeHub },
): Promise<void> {
  app.get('/api/v1/sync/snapshot', async (request) => {
    const query = request.query as { since?: string };
    const [zones, guidelines] = await Promise.all([
      deps.store.listHazardZones(true),
      deps.store.listGuidelines(),
    ]);

    const filteredZones = query.since
      ? zones.filter((z) => new Date(z.updatedAt).getTime() >= Date.parse(query.since!))
      : zones;

    return {
      version: 1,
      generated_at: new Date().toISOString(),
      zones: filteredZones.map((z) => ({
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
        custom_polygon: z.customPolygon,
        magnitude: z.magnitude,
        depth_km: z.depthKm,
        tsunami_potential: z.tsunamiPotential,
        official_summary: z.officialSummary,
        rekomendasi_id: z.rekomendasiId,
        rekomendasi_en: z.rekomendasiEn,
        event_occurred_at: z.eventOccurredAt,
        expires_at: z.expiresAt,
        updated_at: z.updatedAt,
      })),
      guidelines: guidelines.map((g) => ({
        id: g.id,
        hazard_type: g.hazardType,
        title_id: g.titleId,
        title_en: g.titleEn,
        dos_id: g.dosId,
        donts_id: g.dontsId,
        dos_en: g.dosEn,
        donts_en: g.dontsEn,
        source_label: g.sourceLabel,
        updated_at: g.updatedAt,
      })),
    };
  });

  app.get('/api/v1/geohazard/check', async (request, reply) => {
    const query = request.query as { lat?: string; lng?: string };
    const lat = Number(query.lat);
    const lng = Number(query.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      return reply.code(400).send({ error: 'Valid lat and lng query parameters are required' });
    }
    return deps.geohazardCache.checkLocation(lat, lng);
  });

  app.post('/api/v1/devices/register', async (request, reply) => {
    const parsed = deviceSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid device registration', details: parsed.error.flatten() });
    }
    const saved = await deps.store.upsertDeviceToken({
      deviceId: parsed.data.device_id,
      fcmToken: parsed.data.fcm_token,
      platform: parsed.data.platform,
      locale: parsed.data.locale,
      lastProvince: parsed.data.last_province ?? null,
    });
    return { status: 'registered', device_id: saved.deviceId, updated_at: saved.updatedAt };
  });

  app.post('/api/v1/events/breach', async (request, reply) => {
    const parsed = breachBodySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid breach event payload', details: parsed.error.flatten() });
    }
    const rawItems = 'events' in parsed.data ? parsed.data.events : [parsed.data];
    const created = await deps.store.insertBreaches(
      rawItems.map((e) => ({
        deviceId: e.device_id,
        hazardZoneId: e.hazard_zone_id,
        alertTier: e.alert_tier,
        lat: e.lat,
        lng: e.lng,
        accuracyM: e.accuracy_m ?? null,
        isSimulated: e.is_simulated ?? false,
        occurredAt: e.occurred_at,
      })),
    );

    for (const evt of created) {
      deps.hub.emit('breach:new', {
        id: evt.id,
        hazard_zone_id: evt.hazardZoneId,
        hazard_name: evt.hazardName ?? evt.hazardZoneId,
        alert_tier: evt.alertTier,
        lat: evt.lat,
        lng: evt.lng,
        is_simulated: evt.isSimulated,
        occurred_at: evt.occurredAt,
      });
    }

    return reply.code(201).send({ count: created.length, breaches: created });
  });

  app.post('/api/v1/sos', async (request, reply) => {
    const parsed = sosSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid SOS payload', details: parsed.error.flatten() });
    }
    const created = await deps.store.createSosIncident({
      deviceId: parsed.data.device_id,
      hazardZoneId: parsed.data.hazard_zone_id ?? null,
      lat: parsed.data.lat,
      lng: parsed.data.lng,
      accuracyM: parsed.data.accuracy_m ?? null,
      batteryPct: parsed.data.battery_pct ?? null,
      sosProfile: parsed.data.sos_profile ?? null,
      isSimulated: parsed.data.is_simulated ?? false,
      triggeredAt: parsed.data.triggered_at,
    });

    deps.hub.emit('sos:created', {
      id: created.id,
      device_id: created.deviceId,
      hazard_zone_id: created.hazardZoneId,
      hazard_name: created.hazardName,
      lat: created.lat,
      lng: created.lng,
      battery_pct: created.batteryPct,
      sos_profile: created.sosProfile,
      status: created.status,
      is_simulated: created.isSimulated,
      triggered_at: created.triggeredAt,
    });

    return reply.code(201).send({ incident_id: created.id, status: created.status, incident: created });
  });

  app.get('/api/v1/sos/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const { device_id: deviceId } = request.query as { device_id?: string };
    if (!deviceId) {
      return reply.code(400).send({ error: 'device_id query parameter is required' });
    }

    const incident = await deps.store.getSosIncidentById(id);
    if (!incident) {
      return reply.code(404).send({ error: 'SOS incident not found' });
    }
    if (incident.deviceId !== deviceId) {
      return reply.code(403).send({ error: 'Forbidden: device_id does not match incident owner' });
    }

    return {
      id: incident.id,
      status: incident.status,
      assigned_to_name: incident.assignedToName ?? null,
      volunteer_notes: incident.volunteerNotes,
      updated_at: incident.updatedAt,
    };
  });

  app.get('/api/v1/broadcasts', async (request) => {
    const query = request.query as { since?: string; limit?: string };
    const parsedLimit = Number(query.limit ?? 20);
    const limit = Number.isFinite(parsedLimit) ? Math.min(50, Math.max(1, Math.floor(parsedLimit))) : 20;
    const items = await deps.store.listBroadcastAlerts(query.since, limit);
    return {
      broadcasts: items.map((b) => ({
        id: b.id,
        title_id: b.titleId,
        title_en: b.titleEn,
        body_id: b.bodyId,
        body_en: b.bodyEn,
        alert_tier: b.alertTier,
        target_province: b.targetProvince,
        hazard_zone_id: b.hazardZoneId,
        sent_at: b.sentAt,
      })),
    };
  });
}
