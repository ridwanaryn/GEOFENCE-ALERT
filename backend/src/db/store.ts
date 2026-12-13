import { randomUUID } from 'node:crypto';
import pg from 'pg';
import {
  ApiSyncLog,
  BreachEvent,
  BroadcastAlert,
  DeviceTokenRecord,
  GeoJsonPolygon,
  GeohazardCell,
  HazardZone,
  SafetyGuideline,
  SosIncident,
  SosProfile,
  SosStatus,
  SyncStatus,
  UserRecord,
} from './types.js';
import { buildSeedGuidelines, buildSeedHazardZones, buildSeedUsers } from './seeds/seedData.js';

export interface CreateZoneInput {
  id?: string;
  source: HazardZone['source'];
  hazardType: HazardZone['hazardType'];
  name: string;
  alertLevel: number;
  alertTier: HazardZone['alertTier'];
  lat: number;
  lng: number;
  defaultRadiusM: number;
  overrideRadiusM?: number | null;
  customPolygon?: GeoJsonPolygon | null;
  magnitude?: number | null;
  depthKm?: number | null;
  tsunamiPotential?: boolean;
  officialSummary?: string;
  rekomendasiId?: string;
  rekomendasiEn?: string;
  isActive?: boolean;
  eventOccurredAt?: string | null;
  expiresAt?: string | null;
}

export interface PatchZoneInput {
  overrideRadiusM?: number | null;
  alertTier?: HazardZone['alertTier'];
  alertLevel?: number;
  isActive?: boolean;
  rekomendasiId?: string;
  rekomendasiEn?: string;
  officialSummary?: string;
}

export interface CreateBreachInput {
  deviceId: string;
  hazardZoneId: string;
  alertTier: 'CRITICAL' | 'ADVISORY';
  lat: number;
  lng: number;
  accuracyM?: number | null;
  isSimulated?: boolean;
  occurredAt: string;
}

export interface CreateSosInput {
  deviceId: string;
  hazardZoneId?: string | null;
  lat: number;
  lng: number;
  accuracyM?: number | null;
  batteryPct?: number | null;
  sosProfile?: SosProfile | null;
  isSimulated?: boolean;
  triggeredAt: string;
}

export interface DataStore {
  findUserByEmail(email: string): Promise<UserRecord | null>;
  findUserById(id: string): Promise<UserRecord | null>;
  listHazardZones(activeOnly?: boolean): Promise<HazardZone[]>;
  getHazardZoneById(id: string): Promise<HazardZone | null>;
  upsertHazardZone(input: CreateZoneInput): Promise<HazardZone>;
  patchHazardZone(id: string, patch: PatchZoneInput): Promise<HazardZone | null>;
  deactivateHazardZone(id: string): Promise<boolean>;
  deleteDemoMockZones(): Promise<void>;
  listGuidelines(): Promise<SafetyGuideline[]>;
  getGeohazardCell(geohash6: string): Promise<GeohazardCell | null>;
  upsertGeohazardCell(cell: GeohazardCell): Promise<void>;
  upsertDeviceToken(record: Omit<DeviceTokenRecord, 'updatedAt'>): Promise<DeviceTokenRecord>;
  listDeviceTokens(): Promise<DeviceTokenRecord[]>;
  insertBreaches(items: CreateBreachInput[]): Promise<BreachEvent[]>;
  listBreaches(limit?: number, tier?: string): Promise<BreachEvent[]>;
  createSosIncident(input: CreateSosInput): Promise<SosIncident>;
  getSosIncidentById(id: string): Promise<SosIncident | null>;
  listSosIncidents(statuses?: SosStatus[]): Promise<SosIncident[]>;
  updateSosIncident(
    id: string,
    patch: { status?: SosStatus; assignedTo?: string | null; volunteerNotes?: string },
  ): Promise<SosIncident | null>;
  createBroadcastAlert(input: Omit<BroadcastAlert, 'id' | 'sentAt'>): Promise<BroadcastAlert>;
  listBroadcastAlerts(since?: string, limit?: number): Promise<BroadcastAlert[]>;
  logApiSync(input: {
    provider: string;
    status: SyncStatus;
    httpCode?: number | null;
    recordsSynced?: number;
    errorMessage?: string | null;
  }): Promise<ApiSyncLog>;
  listRecentSyncLogs(limit?: number): Promise<ApiSyncLog[]>;
  close(): Promise<void>;
}

export class MemoryStore implements DataStore {
  private users: UserRecord[];
  private zones = new Map<string, HazardZone>();
  private guidelines: SafetyGuideline[];
  private cells = new Map<string, GeohazardCell>();
  private devices = new Map<string, DeviceTokenRecord>();
  private breaches: BreachEvent[] = [];
  private sosList: SosIncident[] = [];
  private broadcasts: BroadcastAlert[] = [];
  private syncLogs: ApiSyncLog[] = [];
  private syncSeq = 1;

  constructor() {
    this.users = buildSeedUsers();
    this.guidelines = buildSeedGuidelines();
    for (const z of buildSeedHazardZones()) {
      this.zones.set(z.id, z);
    }
  }

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    return this.users.find((u) => u.email.toLowerCase() === email.toLowerCase()) ?? null;
  }

  async findUserById(id: string): Promise<UserRecord | null> {
    return this.users.find((u) => u.id === id) ?? null;
  }

  async listHazardZones(activeOnly = false): Promise<HazardZone[]> {
    const all = Array.from(this.zones.values());
    const filtered = activeOnly ? all.filter((z) => z.isActive) : all;
    return filtered.sort((a, b) => b.alertLevel - a.alertLevel || a.name.localeCompare(b.name));
  }

  async getHazardZoneById(id: string): Promise<HazardZone | null> {
    return this.zones.get(id) ?? null;
  }

  async upsertHazardZone(input: CreateZoneInput): Promise<HazardZone> {
    const now = new Date().toISOString();
    const id = input.id ?? `custom:${randomUUID()}`;
    const existing = this.zones.get(id);
    const overrideRadiusM =
      input.overrideRadiusM !== undefined ? input.overrideRadiusM : existing?.overrideRadiusM ?? null;
    const defaultRadiusM = input.defaultRadiusM;
    const zone: HazardZone = {
      id,
      source: input.source,
      hazardType: input.hazardType,
      name: input.name,
      alertLevel: input.alertLevel,
      alertTier: input.alertTier,
      lat: input.lat,
      lng: input.lng,
      defaultRadiusM,
      overrideRadiusM,
      effectiveRadiusM: overrideRadiusM ?? defaultRadiusM,
      customPolygon: input.customPolygon ?? existing?.customPolygon ?? null,
      magnitude: input.magnitude ?? null,
      depthKm: input.depthKm ?? null,
      tsunamiPotential: input.tsunamiPotential ?? false,
      officialSummary: input.officialSummary ?? '',
      rekomendasiId: input.rekomendasiId ?? '',
      rekomendasiEn: input.rekomendasiEn ?? '',
      isActive: input.isActive ?? true,
      eventOccurredAt: input.eventOccurredAt ?? now,
      expiresAt: input.expiresAt ?? null,
      updatedAt: now,
    };
    this.zones.set(id, zone);
    return zone;
  }

  async patchHazardZone(id: string, patch: PatchZoneInput): Promise<HazardZone | null> {
    const existing = this.zones.get(id);
    if (!existing) return null;
    const overrideRadiusM =
      patch.overrideRadiusM !== undefined ? patch.overrideRadiusM : existing.overrideRadiusM;
    const updated: HazardZone = {
      ...existing,
      overrideRadiusM,
      effectiveRadiusM: overrideRadiusM ?? existing.defaultRadiusM,
      alertTier: patch.alertTier ?? existing.alertTier,
      alertLevel: patch.alertLevel ?? existing.alertLevel,
      isActive: patch.isActive ?? existing.isActive,
      rekomendasiId: patch.rekomendasiId ?? existing.rekomendasiId,
      rekomendasiEn: patch.rekomendasiEn ?? existing.rekomendasiEn,
      officialSummary: patch.officialSummary ?? existing.officialSummary,
      updatedAt: new Date().toISOString(),
    };
    this.zones.set(id, updated);
    return updated;
  }

  async deactivateHazardZone(id: string): Promise<boolean> {
    const existing = this.zones.get(id);
    if (!existing) return false;
    this.zones.set(id, { ...existing, isActive: false, updatedAt: new Date().toISOString() });
    return true;
  }

  async deleteDemoMockZones(): Promise<void> {
    for (const [id, zone] of this.zones.entries()) {
      if (zone.source === 'DEMO_MOCK' || id.startsWith('demo:')) {
        this.zones.delete(id);
      }
    }
    for (const z of buildSeedHazardZones()) {
      this.zones.set(z.id, z);
    }
  }

  async listGuidelines(): Promise<SafetyGuideline[]> {
    return this.guidelines;
  }

  async getGeohazardCell(geohash6: string): Promise<GeohazardCell | null> {
    const cell = this.cells.get(geohash6);
    if (!cell) return null;
    if (new Date(cell.expiresAt).getTime() <= Date.now()) {
      this.cells.delete(geohash6);
      return null;
    }
    return cell;
  }

  async upsertGeohazardCell(cell: GeohazardCell): Promise<void> {
    this.cells.set(cell.geohash6, cell);
  }

  async upsertDeviceToken(record: Omit<DeviceTokenRecord, 'updatedAt'>): Promise<DeviceTokenRecord> {
    const saved: DeviceTokenRecord = { ...record, updatedAt: new Date().toISOString() };
    this.devices.set(record.deviceId, saved);
    return saved;
  }

  async listDeviceTokens(): Promise<DeviceTokenRecord[]> {
    return Array.from(this.devices.values());
  }

  async insertBreaches(items: CreateBreachInput[]): Promise<BreachEvent[]> {
    const now = new Date().toISOString();
    const created: BreachEvent[] = items.map((item) => {
      const zone = this.zones.get(item.hazardZoneId);
      const evt: BreachEvent = {
        id: randomUUID(),
        deviceId: item.deviceId,
        hazardZoneId: item.hazardZoneId,
        hazardName: zone?.name,
        alertTier: item.alertTier,
        lat: item.lat,
        lng: item.lng,
        accuracyM: item.accuracyM ?? null,
        isSimulated: item.isSimulated ?? false,
        occurredAt: item.occurredAt,
        receivedAt: now,
      };
      this.breaches.unshift(evt);
      return evt;
    });
    return created;
  }

  async listBreaches(limit = 50, tier?: string): Promise<BreachEvent[]> {
    const filtered = tier ? this.breaches.filter((b) => b.alertTier === tier) : this.breaches;
    return filtered.slice(0, limit);
  }

  async createSosIncident(input: CreateSosInput): Promise<SosIncident> {
    const now = new Date().toISOString();
    const zone = input.hazardZoneId ? this.zones.get(input.hazardZoneId) : null;
    const sos: SosIncident = {
      id: randomUUID(),
      deviceId: input.deviceId,
      hazardZoneId: input.hazardZoneId ?? null,
      hazardName: zone?.name ?? null,
      lat: input.lat,
      lng: input.lng,
      accuracyM: input.accuracyM ?? null,
      batteryPct: input.batteryPct ?? null,
      sosProfile: input.sosProfile ?? null,
      status: 'OPEN',
      assignedTo: null,
      assignedToName: null,
      volunteerNotes: '',
      isSimulated: input.isSimulated ?? false,
      triggeredAt: input.triggeredAt,
      updatedAt: now,
    };
    this.sosList.unshift(sos);
    return sos;
  }

  async getSosIncidentById(id: string): Promise<SosIncident | null> {
    return this.sosList.find((s) => s.id === id) ?? null;
  }

  async listSosIncidents(statuses?: SosStatus[]): Promise<SosIncident[]> {
    const filtered =
      statuses && statuses.length > 0
        ? this.sosList.filter((s) => statuses.includes(s.status))
        : this.sosList;
    return [...filtered].sort((a, b) => {
      if (a.status === 'OPEN' && b.status !== 'OPEN') return -1;
      if (a.status !== 'OPEN' && b.status === 'OPEN') return 1;
      return new Date(b.triggeredAt).getTime() - new Date(a.triggeredAt).getTime();
    });
  }

  async updateSosIncident(
    id: string,
    patch: { status?: SosStatus; assignedTo?: string | null; volunteerNotes?: string },
  ): Promise<SosIncident | null> {
    const idx = this.sosList.findIndex((s) => s.id === id);
    if (idx === -1) return null;
    const curr = this.sosList[idx];
    const assignedUser = patch.assignedTo ? await this.findUserById(patch.assignedTo) : null;
    const updated: SosIncident = {
      ...curr,
      status: patch.status ?? curr.status,
      assignedTo: patch.assignedTo !== undefined ? patch.assignedTo : curr.assignedTo,
      assignedToName:
        patch.assignedTo !== undefined ? assignedUser?.fullName ?? null : curr.assignedToName,
      volunteerNotes: patch.volunteerNotes ?? curr.volunteerNotes,
      updatedAt: new Date().toISOString(),
    };
    this.sosList[idx] = updated;
    return updated;
  }

  async createBroadcastAlert(input: Omit<BroadcastAlert, 'id' | 'sentAt'>): Promise<BroadcastAlert> {
    const alert: BroadcastAlert = {
      ...input,
      id: randomUUID(),
      sentAt: new Date().toISOString(),
    };
    this.broadcasts.unshift(alert);
    return alert;
  }

  async listBroadcastAlerts(since?: string, limit = 20): Promise<BroadcastAlert[]> {
    const sinceMs = since ? Date.parse(since) : Number.NaN;
    const filtered = Number.isFinite(sinceMs)
      ? this.broadcasts.filter((b) => Date.parse(b.sentAt) > sinceMs)
      : this.broadcasts;
    return filtered.slice(0, limit);
  }

  async logApiSync(input: {
    provider: string;
    status: SyncStatus;
    httpCode?: number | null;
    recordsSynced?: number;
    errorMessage?: string | null;
  }): Promise<ApiSyncLog> {
    const log: ApiSyncLog = {
      id: this.syncSeq++,
      provider: input.provider,
      status: input.status,
      httpCode: input.httpCode ?? null,
      recordsSynced: input.recordsSynced ?? 0,
      errorMessage: input.errorMessage ?? null,
      syncedAt: new Date().toISOString(),
    };
    this.syncLogs.unshift(log);
    if (this.syncLogs.length > 200) this.syncLogs.length = 200;
    return log;
  }

  async listRecentSyncLogs(limit = 20): Promise<ApiSyncLog[]> {
    return this.syncLogs.slice(0, limit);
  }

  async close(): Promise<void> {}
}

export class PostgresStore implements DataStore {
  private pool: pg.Pool;

  constructor(databaseUrl: string) {
    this.pool = new pg.Pool({ connectionString: databaseUrl });
  }

  private mapZone(row: Record<string, unknown>): HazardZone {
    const defaultRadiusM = Number(row.default_radius_m ?? 0);
    const overrideRadiusM = row.override_radius_m !== null ? Number(row.override_radius_m) : null;
    return {
      id: String(row.id),
      source: row.source as HazardZone['source'],
      hazardType: row.hazard_type as HazardZone['hazardType'],
      name: String(row.name),
      alertLevel: Number(row.alert_level),
      alertTier: row.alert_tier as HazardZone['alertTier'],
      lat: Number(row.lat),
      lng: Number(row.lng),
      defaultRadiusM,
      overrideRadiusM,
      effectiveRadiusM: overrideRadiusM ?? defaultRadiusM,
      customPolygon: row.polygon_geojson ? (JSON.parse(String(row.polygon_geojson)) as GeoJsonPolygon) : null,
      magnitude: row.magnitude !== null ? Number(row.magnitude) : null,
      depthKm: row.depth_km !== null ? Number(row.depth_km) : null,
      tsunamiPotential: Boolean(row.tsunami_potential),
      officialSummary: String(row.official_summary ?? ''),
      rekomendasiId: String(row.rekomendasi_id ?? ''),
      rekomendasiEn: String(row.rekomendasi_en ?? ''),
      isActive: Boolean(row.is_active),
      eventOccurredAt: row.event_occurred_at ? new Date(String(row.event_occurred_at)).toISOString() : null,
      expiresAt: row.expires_at ? new Date(String(row.expires_at)).toISOString() : null,
      updatedAt: new Date(String(row.updated_at)).toISOString(),
    };
  }

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    const { rows } = await this.pool.query('SELECT * FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1', [email]);
    if (!rows[0]) return null;
    const r = rows[0];
    return {
      id: r.id,
      email: r.email,
      passwordHash: r.password_hash,
      fullName: r.full_name,
      role: r.role,
      agencyName: r.agency_name,
      createdAt: new Date(r.created_at).toISOString(),
    };
  }

  async findUserById(id: string): Promise<UserRecord | null> {
    const { rows } = await this.pool.query('SELECT * FROM users WHERE id = $1 LIMIT 1', [id]);
    if (!rows[0]) return null;
    const r = rows[0];
    return {
      id: r.id,
      email: r.email,
      passwordHash: r.password_hash,
      fullName: r.full_name,
      role: r.role,
      agencyName: r.agency_name,
      createdAt: new Date(r.created_at).toISOString(),
    };
  }

  async listHazardZones(activeOnly = false): Promise<HazardZone[]> {
    const where = activeOnly ? 'WHERE is_active = TRUE' : '';
    const { rows } = await this.pool.query(
      `SELECT *,
              ST_Y(center_point::geometry) AS lat,
              ST_X(center_point::geometry) AS lng,
              CASE WHEN custom_polygon IS NOT NULL THEN ST_AsGeoJSON(custom_polygon::geometry) ELSE NULL END AS polygon_geojson
       FROM hazard_zones ${where}
       ORDER BY alert_level DESC, name ASC`,
    );
    return rows.map((r) => this.mapZone(r));
  }

  async getHazardZoneById(id: string): Promise<HazardZone | null> {
    const { rows } = await this.pool.query(
      `SELECT *,
              ST_Y(center_point::geometry) AS lat,
              ST_X(center_point::geometry) AS lng,
              CASE WHEN custom_polygon IS NOT NULL THEN ST_AsGeoJSON(custom_polygon::geometry) ELSE NULL END AS polygon_geojson
       FROM hazard_zones WHERE id = $1 LIMIT 1`,
      [id],
    );
    return rows[0] ? this.mapZone(rows[0]) : null;
  }

  async upsertHazardZone(input: CreateZoneInput): Promise<HazardZone> {
    const id = input.id ?? `custom:${randomUUID()}`;
    const polygonJson = input.customPolygon ? JSON.stringify(input.customPolygon) : null;
    const { rows } = await this.pool.query(
      `INSERT INTO hazard_zones (
         id, source, hazard_type, name, alert_level, alert_tier,
         center_point, default_radius_m, override_radius_m, custom_polygon,
         magnitude, depth_km, tsunami_potential, official_summary,
         rekomendasi_id, rekomendasi_en, is_active, event_occurred_at, expires_at
       ) VALUES (
         $1, $2, $3, $4, $5, $6,
         ST_SetSRID(ST_MakePoint($7, $8), 4326)::geography,
         $9, $10,
         CASE WHEN $11::text IS NOT NULL THEN ST_SetSRID(ST_GeomFromGeoJSON($11), 4326)::geography ELSE NULL END,
         $12, $13, $14, $15, $16, $17, $18, $19, $20
       )
       ON CONFLICT (id) DO UPDATE SET
         name = EXCLUDED.name,
         alert_level = EXCLUDED.alert_level,
         alert_tier = EXCLUDED.alert_tier,
         center_point = EXCLUDED.center_point,
         default_radius_m = EXCLUDED.default_radius_m,
         custom_polygon = COALESCE(EXCLUDED.custom_polygon, hazard_zones.custom_polygon),
         magnitude = EXCLUDED.magnitude,
         depth_km = EXCLUDED.depth_km,
         tsunami_potential = EXCLUDED.tsunami_potential,
         official_summary = EXCLUDED.official_summary,
         rekomendasi_id = EXCLUDED.rekomendasi_id,
         rekomendasi_en = EXCLUDED.rekomendasi_en,
         is_active = EXCLUDED.is_active,
         event_occurred_at = EXCLUDED.event_occurred_at,
         expires_at = EXCLUDED.expires_at,
         updated_at = NOW()
       RETURNING *,
                 ST_Y(center_point::geometry) AS lat,
                 ST_X(center_point::geometry) AS lng,
                 CASE WHEN custom_polygon IS NOT NULL THEN ST_AsGeoJSON(custom_polygon::geometry) ELSE NULL END AS polygon_geojson`,
      [
        id,
        input.source,
        input.hazardType,
        input.name,
        input.alertLevel,
        input.alertTier,
        input.lng,
        input.lat,
        input.defaultRadiusM,
        input.overrideRadiusM ?? null,
        polygonJson,
        input.magnitude ?? null,
        input.depthKm ?? null,
        input.tsunamiPotential ?? false,
        input.officialSummary ?? '',
        input.rekomendasiId ?? '',
        input.rekomendasiEn ?? '',
        input.isActive ?? true,
        input.eventOccurredAt ?? new Date().toISOString(),
        input.expiresAt ?? null,
      ],
    );
    return this.mapZone(rows[0]);
  }

  async patchHazardZone(id: string, patch: PatchZoneInput): Promise<HazardZone | null> {
    const existing = await this.getHazardZoneById(id);
    if (!existing) return null;
    const { rows } = await this.pool.query(
      `UPDATE hazard_zones SET
         override_radius_m = $2,
         alert_tier = $3,
         alert_level = $4,
         is_active = $5,
         rekomendasi_id = $6,
         rekomendasi_en = $7,
         official_summary = $8,
         updated_at = NOW()
       WHERE id = $1
       RETURNING *,
                 ST_Y(center_point::geometry) AS lat,
                 ST_X(center_point::geometry) AS lng,
                 CASE WHEN custom_polygon IS NOT NULL THEN ST_AsGeoJSON(custom_polygon::geometry) ELSE NULL END AS polygon_geojson`,
      [
        id,
        patch.overrideRadiusM !== undefined ? patch.overrideRadiusM : existing.overrideRadiusM,
        patch.alertTier ?? existing.alertTier,
        patch.alertLevel ?? existing.alertLevel,
        patch.isActive ?? existing.isActive,
        patch.rekomendasiId ?? existing.rekomendasiId,
        patch.rekomendasiEn ?? existing.rekomendasiEn,
        patch.officialSummary ?? existing.officialSummary,
      ],
    );
    return rows[0] ? this.mapZone(rows[0]) : null;
  }

  async deactivateHazardZone(id: string): Promise<boolean> {
    const res = await this.pool.query(
      'UPDATE hazard_zones SET is_active = FALSE, updated_at = NOW() WHERE id = $1',
      [id],
    );
    return (res.rowCount ?? 0) > 0;
  }

  async deleteDemoMockZones(): Promise<void> {
    await this.pool.query("DELETE FROM hazard_zones WHERE source = 'DEMO_MOCK' OR id LIKE 'demo:%'");
    for (const z of buildSeedHazardZones()) {
      await this.upsertHazardZone(z);
    }
  }

  async listGuidelines(): Promise<SafetyGuideline[]> {
    const { rows } = await this.pool.query('SELECT * FROM safety_guidelines ORDER BY hazard_type ASC');
    return rows.map((r) => ({
      id: r.id,
      hazardType: r.hazard_type,
      titleId: r.title_id,
      titleEn: r.title_en,
      dosId: r.dos_id,
      dontsId: r.donts_id,
      dosEn: r.dos_en,
      dontsEn: r.donts_en,
      sourceLabel: r.source_label,
      updatedAt: new Date(r.updated_at).toISOString(),
    }));
  }

  async getGeohazardCell(geohash6: string): Promise<GeohazardCell | null> {
    const { rows } = await this.pool.query(
      'SELECT * FROM geohazard_cell_cache WHERE geohash6 = $1 AND expires_at > NOW() LIMIT 1',
      [geohash6],
    );
    if (!rows[0]) return null;
    const r = rows[0];
    return {
      geohash6: r.geohash6,
      centerLat: Number(r.center_lat),
      centerLng: Number(r.center_lng),
      provinsi: r.provinsi,
      kabKota: r.kab_kota,
      landslideLevel: r.landslide_level,
      earthquakeMmi: r.earthquake_mmi,
      rawPayload: r.raw_payload,
      fetchedAt: new Date(r.fetched_at).toISOString(),
      expiresAt: new Date(r.expires_at).toISOString(),
    };
  }

  async upsertGeohazardCell(cell: GeohazardCell): Promise<void> {
    await this.pool.query(
      `INSERT INTO geohazard_cell_cache (
         geohash6, center_lat, center_lng, provinsi, kab_kota, landslide_level, earthquake_mmi, raw_payload, fetched_at, expires_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $10)
       ON CONFLICT (geohash6) DO UPDATE SET
         provinsi = EXCLUDED.provinsi,
         kab_kota = EXCLUDED.kab_kota,
         landslide_level = EXCLUDED.landslide_level,
         earthquake_mmi = EXCLUDED.earthquake_mmi,
         raw_payload = EXCLUDED.raw_payload,
         fetched_at = EXCLUDED.fetched_at,
         expires_at = EXCLUDED.expires_at`,
      [
        cell.geohash6,
        cell.centerLat,
        cell.centerLng,
        cell.provinsi,
        cell.kabKota,
        cell.landslideLevel,
        cell.earthquakeMmi,
        JSON.stringify(cell.rawPayload),
        cell.fetchedAt,
        cell.expiresAt,
      ],
    );
  }

  async upsertDeviceToken(record: Omit<DeviceTokenRecord, 'updatedAt'>): Promise<DeviceTokenRecord> {
    const { rows } = await this.pool.query(
      `INSERT INTO device_tokens (device_id, fcm_token, platform, last_province, locale, updated_at)
       VALUES ($1, $2, $3, $4, $5, NOW())
       ON CONFLICT (device_id) DO UPDATE SET
         fcm_token = EXCLUDED.fcm_token,
         platform = EXCLUDED.platform,
         last_province = COALESCE(EXCLUDED.last_province, device_tokens.last_province),
         locale = EXCLUDED.locale,
         updated_at = NOW()
       RETURNING *`,
      [record.deviceId, record.fcmToken, record.platform, record.lastProvince, record.locale],
    );
    const r = rows[0];
    return {
      deviceId: r.device_id,
      fcmToken: r.fcm_token,
      platform: r.platform,
      lastProvince: r.last_province,
      locale: r.locale,
      updatedAt: new Date(r.updated_at).toISOString(),
    };
  }

  async listDeviceTokens(): Promise<DeviceTokenRecord[]> {
    const { rows } = await this.pool.query('SELECT * FROM device_tokens ORDER BY updated_at DESC');
    return rows.map((r) => ({
      deviceId: r.device_id,
      fcmToken: r.fcm_token,
      platform: r.platform,
      lastProvince: r.last_province,
      locale: r.locale,
      updatedAt: new Date(r.updated_at).toISOString(),
    }));
  }

  async insertBreaches(items: CreateBreachInput[]): Promise<BreachEvent[]> {
    const out: BreachEvent[] = [];
    for (const item of items) {
      const { rows } = await this.pool.query(
        `INSERT INTO breach_events (device_id, hazard_zone_id, alert_tier, location, accuracy_m, is_simulated, occurred_at)
         VALUES ($1, $2, $3, ST_SetSRID(ST_MakePoint($4, $5), 4326)::geography, $6, $7, $8)
         RETURNING *, ST_Y(location::geometry) AS lat, ST_X(location::geometry) AS lng`,
        [
          item.deviceId,
          item.hazardZoneId,
          item.alertTier,
          item.lng,
          item.lat,
          item.accuracyM ?? null,
          item.isSimulated ?? false,
          item.occurredAt,
        ],
      );
      const r = rows[0];
      const zone = await this.getHazardZoneById(r.hazard_zone_id);
      out.push({
        id: r.id,
        deviceId: r.device_id,
        hazardZoneId: r.hazard_zone_id,
        hazardName: zone?.name,
        alertTier: r.alert_tier,
        lat: Number(r.lat),
        lng: Number(r.lng),
        accuracyM: r.accuracy_m !== null ? Number(r.accuracy_m) : null,
        isSimulated: Boolean(r.is_simulated),
        occurredAt: new Date(r.occurred_at).toISOString(),
        receivedAt: new Date(r.received_at).toISOString(),
      });
    }
    return out;
  }

  async listBreaches(limit = 50, tier?: string): Promise<BreachEvent[]> {
    const params: unknown[] = [limit];
    const where = tier ? 'WHERE b.alert_tier = $2' : '';
    if (tier) params.push(tier);
    const { rows } = await this.pool.query(
      `SELECT b.*, hz.name AS hazard_name, ST_Y(b.location::geometry) AS lat, ST_X(b.location::geometry) AS lng
       FROM breach_events b
       LEFT JOIN hazard_zones hz ON hz.id = b.hazard_zone_id
       ${where}
       ORDER BY b.received_at DESC LIMIT $1`,
      params,
    );
    return rows.map((r) => ({
      id: r.id,
      deviceId: r.device_id,
      hazardZoneId: r.hazard_zone_id,
      hazardName: r.hazard_name ?? undefined,
      alertTier: r.alert_tier,
      lat: Number(r.lat),
      lng: Number(r.lng),
      accuracyM: r.accuracy_m !== null ? Number(r.accuracy_m) : null,
      isSimulated: Boolean(r.is_simulated),
      occurredAt: new Date(r.occurred_at).toISOString(),
      receivedAt: new Date(r.received_at).toISOString(),
    }));
  }

  async createSosIncident(input: CreateSosInput): Promise<SosIncident> {
    const { rows } = await this.pool.query(
      `INSERT INTO sos_incidents (
         device_id, hazard_zone_id, location, accuracy_m, battery_pct, sos_profile, is_simulated, triggered_at
       ) VALUES (
         $1, $2, ST_SetSRID(ST_MakePoint($3, $4), 4326)::geography, $5, $6, $7::jsonb, $8, $9
       )
       RETURNING *, ST_Y(location::geometry) AS lat, ST_X(location::geometry) AS lng`,
      [
        input.deviceId,
        input.hazardZoneId ?? null,
        input.lng,
        input.lat,
        input.accuracyM ?? null,
        input.batteryPct ?? null,
        input.sosProfile ? JSON.stringify(input.sosProfile) : null,
        input.isSimulated ?? false,
        input.triggeredAt,
      ],
    );
    const r = rows[0];
    const zone = r.hazard_zone_id ? await this.getHazardZoneById(r.hazard_zone_id) : null;
    return {
      id: r.id,
      deviceId: r.device_id,
      hazardZoneId: r.hazard_zone_id,
      hazardName: zone?.name ?? null,
      lat: Number(r.lat),
      lng: Number(r.lng),
      accuracyM: r.accuracy_m !== null ? Number(r.accuracy_m) : null,
      batteryPct: r.battery_pct !== null ? Number(r.battery_pct) : null,
      sosProfile: r.sos_profile ?? null,
      status: r.status,
      assignedTo: r.assigned_to,
      assignedToName: null,
      volunteerNotes: r.volunteer_notes,
      isSimulated: Boolean(r.is_simulated),
      triggeredAt: new Date(r.triggered_at).toISOString(),
      updatedAt: new Date(r.updated_at).toISOString(),
    };
  }

  async getSosIncidentById(id: string): Promise<SosIncident | null> {
    const { rows } = await this.pool.query(
      `SELECT s.*, hz.name AS hazard_name, u.full_name AS assigned_to_name,
              ST_Y(s.location::geometry) AS lat, ST_X(s.location::geometry) AS lng
       FROM sos_incidents s
       LEFT JOIN hazard_zones hz ON hz.id = s.hazard_zone_id
       LEFT JOIN users u ON u.id = s.assigned_to
       WHERE s.id = $1
       LIMIT 1`,
      [id],
    );
    const r = rows[0];
    if (!r) return null;
    return {
      id: r.id,
      deviceId: r.device_id,
      hazardZoneId: r.hazard_zone_id,
      hazardName: r.hazard_name ?? null,
      lat: Number(r.lat),
      lng: Number(r.lng),
      accuracyM: r.accuracy_m !== null ? Number(r.accuracy_m) : null,
      batteryPct: r.battery_pct !== null ? Number(r.battery_pct) : null,
      sosProfile: r.sos_profile ?? null,
      status: r.status,
      assignedTo: r.assigned_to,
      assignedToName: r.assigned_to_name ?? null,
      volunteerNotes: r.volunteer_notes,
      isSimulated: Boolean(r.is_simulated),
      triggeredAt: new Date(r.triggered_at).toISOString(),
      updatedAt: new Date(r.updated_at).toISOString(),
    };
  }

  async listSosIncidents(statuses?: SosStatus[]): Promise<SosIncident[]> {
    const params: unknown[] = [];
    const where = statuses && statuses.length > 0 ? 'WHERE s.status = ANY($1::text[])' : '';
    if (statuses && statuses.length > 0) params.push(statuses);
    const { rows } = await this.pool.query(
      `SELECT s.*, hz.name AS hazard_name, u.full_name AS assigned_to_name,
              ST_Y(s.location::geometry) AS lat, ST_X(s.location::geometry) AS lng
       FROM sos_incidents s
       LEFT JOIN hazard_zones hz ON hz.id = s.hazard_zone_id
       LEFT JOIN users u ON u.id = s.assigned_to
       ${where}
       ORDER BY (CASE WHEN s.status = 'OPEN' THEN 0 ELSE 1 END), s.triggered_at DESC`,
      params,
    );
    return rows.map((r) => ({
      id: r.id,
      deviceId: r.device_id,
      hazardZoneId: r.hazard_zone_id,
      hazardName: r.hazard_name ?? null,
      lat: Number(r.lat),
      lng: Number(r.lng),
      accuracyM: r.accuracy_m !== null ? Number(r.accuracy_m) : null,
      batteryPct: r.battery_pct !== null ? Number(r.battery_pct) : null,
      sosProfile: r.sos_profile ?? null,
      status: r.status,
      assignedTo: r.assigned_to,
      assignedToName: r.assigned_to_name ?? null,
      volunteerNotes: r.volunteer_notes,
      isSimulated: Boolean(r.is_simulated),
      triggeredAt: new Date(r.triggered_at).toISOString(),
      updatedAt: new Date(r.updated_at).toISOString(),
    }));
  }

  async updateSosIncident(
    id: string,
    patch: { status?: SosStatus; assignedTo?: string | null; volunteerNotes?: string },
  ): Promise<SosIncident | null> {
    const { rows: existing } = await this.pool.query('SELECT * FROM sos_incidents WHERE id = $1', [id]);
    if (!existing[0]) return null;
    const curr = existing[0];
    const { rows } = await this.pool.query(
      `UPDATE sos_incidents SET
         status = $2,
         assigned_to = $3,
         volunteer_notes = $4,
         updated_at = NOW()
       WHERE id = $1
       RETURNING *, ST_Y(location::geometry) AS lat, ST_X(location::geometry) AS lng`,
      [
        id,
        patch.status ?? curr.status,
        patch.assignedTo !== undefined ? patch.assignedTo : curr.assigned_to,
        patch.volunteerNotes ?? curr.volunteer_notes,
      ],
    );
    const r = rows[0];
    const assigned = r.assigned_to ? await this.findUserById(r.assigned_to) : null;
    const zone = r.hazard_zone_id ? await this.getHazardZoneById(r.hazard_zone_id) : null;
    return {
      id: r.id,
      deviceId: r.device_id,
      hazardZoneId: r.hazard_zone_id,
      hazardName: zone?.name ?? null,
      lat: Number(r.lat),
      lng: Number(r.lng),
      accuracyM: r.accuracy_m !== null ? Number(r.accuracy_m) : null,
      batteryPct: r.battery_pct !== null ? Number(r.battery_pct) : null,
      sosProfile: r.sos_profile ?? null,
      status: r.status,
      assignedTo: r.assigned_to,
      assignedToName: assigned?.fullName ?? null,
      volunteerNotes: r.volunteer_notes,
      isSimulated: Boolean(r.is_simulated),
      triggeredAt: new Date(r.triggered_at).toISOString(),
      updatedAt: new Date(r.updated_at).toISOString(),
    };
  }

  private mapBroadcastRow(r: Record<string, unknown>): BroadcastAlert {
    return {
      id: r.id as string,
      createdBy: (r.created_by as string | null) ?? '',
      titleId: r.title_id as string,
      titleEn: r.title_en as string,
      bodyId: r.body_id as string,
      bodyEn: r.body_en as string,
      alertTier: r.alert_tier as 'CRITICAL' | 'ADVISORY',
      targetProvince: (r.target_province as string | null) ?? null,
      hazardZoneId: (r.hazard_zone_id as string | null) ?? null,
      sentAt: new Date(r.sent_at as string | Date).toISOString(),
    };
  }

  async createBroadcastAlert(input: Omit<BroadcastAlert, 'id' | 'sentAt'>): Promise<BroadcastAlert> {
    const { rows } = await this.pool.query(
      `INSERT INTO broadcast_alerts (created_by, title_id, title_en, body_id, body_en, alert_tier, target_province, hazard_zone_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [
        input.createdBy,
        input.titleId,
        input.titleEn,
        input.bodyId,
        input.bodyEn,
        input.alertTier,
        input.targetProvince,
        input.hazardZoneId,
      ],
    );
    return this.mapBroadcastRow(rows[0]);
  }

  async listBroadcastAlerts(since?: string, limit = 20): Promise<BroadcastAlert[]> {
    const sinceMs = since ? Date.parse(since) : Number.NaN;
    const { rows } = Number.isFinite(sinceMs)
      ? await this.pool.query(
          `SELECT * FROM broadcast_alerts WHERE sent_at > $1 ORDER BY sent_at DESC LIMIT $2`,
          [new Date(sinceMs).toISOString(), limit],
        )
      : await this.pool.query(
          `SELECT * FROM broadcast_alerts ORDER BY sent_at DESC LIMIT $1`,
          [limit],
        );
    return rows.map((r) => this.mapBroadcastRow(r));
  }

  async logApiSync(input: {
    provider: string;
    status: SyncStatus;
    httpCode?: number | null;
    recordsSynced?: number;
    errorMessage?: string | null;
  }): Promise<ApiSyncLog> {
    const { rows } = await this.pool.query(
      `INSERT INTO api_sync_logs (provider, status, http_code, records_synced, error_message)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [input.provider, input.status, input.httpCode ?? null, input.recordsSynced ?? 0, input.errorMessage ?? null],
    );
    const r = rows[0];
    return {
      id: Number(r.id),
      provider: r.provider,
      status: r.status,
      httpCode: r.http_code !== null ? Number(r.http_code) : null,
      recordsSynced: Number(r.records_synced),
      errorMessage: r.error_message,
      syncedAt: new Date(r.synced_at).toISOString(),
    };
  }

  async listRecentSyncLogs(limit = 20): Promise<ApiSyncLog[]> {
    const { rows } = await this.pool.query('SELECT * FROM api_sync_logs ORDER BY synced_at DESC LIMIT $1', [limit]);
    return rows.map((r) => ({
      id: Number(r.id),
      provider: r.provider,
      status: r.status,
      httpCode: r.http_code !== null ? Number(r.http_code) : null,
      recordsSynced: Number(r.records_synced),
      errorMessage: r.error_message,
      syncedAt: new Date(r.synced_at).toISOString(),
    }));
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}
