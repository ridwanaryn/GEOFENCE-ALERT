import fs from 'node:fs';
import path from 'node:path';
import { CreateZoneInput } from '../db/store.js';
import { alertTierByVolcanoStatus, defaultRadiusByVolcanoStatus, extractRadiusMeters } from './radiusExtractor.js';
import { parseRetryAfterMs, RateLimitAndBreaker } from './rateLimiter.js';

export type FetchLike = typeof fetch;

export interface MagmaTokenCache {
  token: string;
  expiresAtMs: number;
}

interface PersistedAuthState {
  token?: string;
  expiresAtMs?: number;
  lastLoginAttemptMs?: number;
  loginBlockedUntilMs?: number;
}

const LOGIN_COOLDOWN_MS = 3_600_000; // Strictly max 1 login attempt per hour per credential
const EXPIRY_MARGIN_MS = 5 * 60_000; // Reuse token until 5 minutes before actual expiry

interface MagmaVolcanoListItem {
  ga_code: string;
  ga_nama_gapi: string;
  ga_lat_gapi: number;
  ga_lon_gapi: number;
  ga_status: number;
  ga_prov_gapi?: string;
  ga_kab_gapi?: string;
}

interface MagmaVarItem {
  gunung_api: {
    code: string;
    nama: string;
    status: number;
    koordinat?: { latitude: number; longitude: number };
  };
  laporan_terakhir?: {
    rekomendasi?: string;
    visual?: { deskripsi?: string };
  };
}

interface MagmaVenLatestResponse {
  success?: boolean;
  data?: {
    id: string;
    code_ga: string;
    nama_gunung_api: string;
    latitude: number;
    longitude: number;
    iso_datetime?: string;
    tingkat_aktivitas?: string;
    rekomendasi?: string;
    deskripsi?: { visual?: string; instrumental?: string };
  };
}

interface MagmaEarthquakeLatestResponse {
  success?: boolean;
  data?: {
    id: string;
    judul?: string;
    deskripsi?: string;
    rekomendasi?: string;
    date?: string;
    magnitude?: number;
    kedalaman?: number;
    latitude?: number;
    longitude?: number;
    kota_terdekat?: string;
    berpotensi_tsunami?: boolean;
  };
}

interface MagmaGroundMovementLatestResponse {
  success?: boolean;
  data?: {
    laporan?: {
      id: string;
      judul?: string;
      iso_datetime?: string;
      deskripsi?: string;
      rekomendasi?: string;
    };
  };
}

export function stripHtml(raw: string): string {
  return raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&ndash;/gi, '-')
    .replace(/&deg;/gi, '°')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseIndonesianCoords(text: string): { lat: number; lng: number } | null {
  const clean = stripHtml(text);
  const latMatch = clean.match(/(-?\d+(?:[.,]\d+)?)\s*°?\s*(LU|LS)/i);
  const lngMatch = clean.match(/(-?\d+(?:[.,]\d+)?)\s*°?\s*(BT|BB)/i);
  if (!latMatch || !lngMatch) return null;

  let lat = Number(latMatch[1].replace(',', '.'));
  let lng = Number(lngMatch[1].replace(',', '.'));
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  if (latMatch[2].toUpperCase() === 'LS' && lat > 0) lat = -lat;
  if (lngMatch[2].toUpperCase() === 'BB' && lng > 0) lng = -lng;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;

  return { lat, lng };
}

export class MagmaV2Client {
  private tokenCache: MagmaTokenCache | null = null;
  private inflightLogin: Promise<string> | null = null;
  private lastLoginAttemptMs = 0;
  private loginBlockedUntilMs = 0;
  private readonly tokenCachePath: string | null;

  constructor(
    private readonly baseUrl: string,
    private readonly appId: string,
    private readonly secretKey: string,
    private readonly limiter: RateLimitAndBreaker,
    private readonly fetchImpl: FetchLike = fetch,
    tokenCachePath: string | null = path.resolve(process.cwd(), '.magma-token-cache.json'),
  ) {
    this.tokenCachePath = tokenCachePath;
    this.loadPersistedState();
  }

  private loadPersistedState(): void {
    if (!this.tokenCachePath || !fs.existsSync(this.tokenCachePath)) return;
    try {
      const parsed = JSON.parse(fs.readFileSync(this.tokenCachePath, 'utf8')) as PersistedAuthState;
      if (parsed.token && parsed.expiresAtMs && parsed.expiresAtMs - EXPIRY_MARGIN_MS > Date.now()) {
        this.tokenCache = { token: parsed.token, expiresAtMs: parsed.expiresAtMs };
      }
      if (parsed.lastLoginAttemptMs) this.lastLoginAttemptMs = parsed.lastLoginAttemptMs;
      if (parsed.loginBlockedUntilMs) this.loginBlockedUntilMs = parsed.loginBlockedUntilMs;
    } catch {
      // Ignore corrupt cache file
    }
  }

  private savePersistedState(): void {
    if (!this.tokenCachePath) return;
    try {
      const state: PersistedAuthState = {
        token: this.tokenCache?.token,
        expiresAtMs: this.tokenCache?.expiresAtMs,
        lastLoginAttemptMs: this.lastLoginAttemptMs,
        loginBlockedUntilMs: this.loginBlockedUntilMs,
      };
      fs.writeFileSync(this.tokenCachePath, JSON.stringify(state, null, 2), 'utf8');
    } catch {
      // Non-fatal in read-only containers
    }
  }

  hasCredentials(): boolean {
    return Boolean(this.appId && this.secretKey);
  }

  private async getToken(): Promise<string> {
    const now = Date.now();
    if (this.tokenCache && this.tokenCache.expiresAtMs - EXPIRY_MARGIN_MS > now) {
      return this.tokenCache.token;
    }

    if (this.inflightLogin) {
      return this.inflightLogin;
    }

    if (this.loginBlockedUntilMs > now) {
      throw new Error(
        `MAGMA login blocked by Retry-After until ${new Date(this.loginBlockedUntilMs).toISOString()}`,
      );
    }

    if (this.lastLoginAttemptMs > 0 && now - this.lastLoginAttemptMs < LOGIN_COOLDOWN_MS) {
      const nextAllowed = new Date(this.lastLoginAttemptMs + LOGIN_COOLDOWN_MS).toISOString();
      throw new Error(`MAGMA login 1-hour cooldown active until ${nextAllowed}`);
    }

    const guard = this.limiter.canCall('MAGMA_V2', now);
    if (!guard.allowed) {
      throw new Error(guard.reason ?? 'Rate limited');
    }

    this.inflightLogin = (async () => {
      const attemptNow = Date.now();
      this.lastLoginAttemptMs = attemptNow;
      this.savePersistedState();

      const url = `${this.baseUrl}/api/login/stakeholder?app_id=${encodeURIComponent(this.appId)}&secret_key=${encodeURIComponent(this.secretKey)}`;
      this.limiter.recordCall(attemptNow);
      const res = await this.fetchImpl(url, { method: 'POST' });

      if (!res.ok) {
        const retryAfterMs = parseRetryAfterMs(res.headers.get('retry-after'), attemptNow);
        if (res.status === 429 || res.status >= 500) {
          const effectiveWait = retryAfterMs ?? LOGIN_COOLDOWN_MS;
          this.loginBlockedUntilMs = attemptNow + effectiveWait;
          this.limiter.recordFailure('MAGMA_V2', attemptNow, effectiveWait);
          this.savePersistedState();
        }
        throw new Error(`MAGMA stakeholder login failed: HTTP ${res.status}`);
      }

      const json = (await res.json()) as { token: string; expired_at?: string };
      const expMs = json.expired_at
        ? Date.parse(json.expired_at.replace(' ', 'T') + 'Z')
        : attemptNow + 30 * 86_400_000;
      this.tokenCache = {
        token: json.token,
        expiresAtMs: Number.isFinite(expMs) ? expMs : attemptNow + 30 * 86_400_000,
      };
      this.loginBlockedUntilMs = 0;
      this.savePersistedState();
      this.limiter.recordSuccess('MAGMA_V2');
      return this.tokenCache.token;
    })().finally(() => {
      this.inflightLogin = null;
    });

    return this.inflightLogin;
  }

  private async getJson<T>(pathStr: string): Promise<T> {
    const token = await this.getToken();
    const now = Date.now();
    const guard = this.limiter.canCall('MAGMA_V2', now);
    if (!guard.allowed) {
      throw new Error(guard.reason ?? 'Rate limited');
    }
    this.limiter.recordCall(now);
    const res = await this.fetchImpl(`${this.baseUrl}${pathStr}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
    });
    if (!res.ok) {
      if (res.status === 401) {
        this.tokenCache = null;
        this.savePersistedState();
      } else if (res.status === 429 || res.status >= 500) {
        const retryAfterMs = parseRetryAfterMs(res.headers.get('retry-after'), now);
        this.limiter.recordFailure('MAGMA_V2', now, retryAfterMs);
      }
      const err = new Error(`MAGMA v2 ${pathStr} failed: HTTP ${res.status}`) as Error & { status?: number };
      err.status = res.status;
      throw err;
    }
    this.limiter.recordSuccess('MAGMA_V2');
    return (await res.json()) as T;
  }

  async fetchVolcanoZones(): Promise<CreateZoneInput[]> {
    const [list, vars] = await Promise.all([
      this.getJson<MagmaVolcanoListItem[]>('/api/v2/volcano/list'),
      this.getJson<MagmaVarItem[]>('/api/v2/volcano/var').catch(() => [] as MagmaVarItem[]),
    ]);

    const varByCode = new Map<string, MagmaVarItem>();
    for (const v of vars) {
      if (v.gunung_api?.code) varByCode.set(v.gunung_api.code, v);
    }

    const zones: CreateZoneInput[] = [];
    for (const item of list) {
      const varInfo = varByCode.get(item.ga_code);
      const rekomendasi = varInfo?.laporan_terakhir?.rekomendasi ?? '';
      const baseRadius = defaultRadiusByVolcanoStatus(item.ga_status, false);
      const radiusM = item.ga_status >= 2 ? extractRadiusMeters(rekomendasi, baseRadius) : 0;
      const tier = alertTierByVolcanoStatus(item.ga_status, false);

      zones.push({
        id: `volcano:${item.ga_code}`,
        source: 'MAGMA_V2',
        hazardType: 'VOLCANO',
        name: `Gunung ${item.ga_nama_gapi}`,
        alertLevel: item.ga_status,
        alertTier: tier,
        lat: Number(item.ga_lat_gapi),
        lng: Number(item.ga_lon_gapi),
        defaultRadiusM: radiusM,
        officialSummary:
          varInfo?.laporan_terakhir?.visual?.deskripsi ??
          `${item.ga_kab_gapi ?? ''}, ${item.ga_prov_gapi ?? ''}`.trim(),
        rekomendasiId: rekomendasi,
        rekomendasiEn: rekomendasi,
        isActive: item.ga_status >= 2,
      });
    }
    return zones;
  }

  async fetchLatestEruptionZone(): Promise<CreateZoneInput | null> {
    const payload = await this.getJson<MagmaVenLatestResponse>('/api/v2/volcano/ven/latest');
    const ven = payload.data;
    if (!ven) return null;
    const occurredAt = ven.iso_datetime ? Date.parse(ven.iso_datetime) : Date.now();
    const sixHoursMs = 6 * 3_600_000;
    const isRecent = Number.isFinite(occurredAt) && Date.now() - occurredAt <= sixHoursMs;
    if (!isRecent) return null;

    const rekomendasi = ven.rekomendasi ?? '';
    return {
      id: `ven:${ven.code_ga}:${ven.id}`,
      source: 'MAGMA_V2',
      hazardType: 'VOLCANO_VEN',
      name: `Erupsi ${ven.nama_gunung_api}`,
      alertLevel: 4,
      alertTier: 'CRITICAL',
      lat: Number(ven.latitude),
      lng: Number(ven.longitude),
      defaultRadiusM: extractRadiusMeters(rekomendasi, 10_000),
      officialSummary: ven.deskripsi?.visual ?? ven.tingkat_aktivitas ?? 'Active Volcanic Eruption (VEN)',
      rekomendasiId: rekomendasi,
      rekomendasiEn: rekomendasi,
      isActive: true,
      eventOccurredAt: ven.iso_datetime ?? new Date().toISOString(),
      expiresAt: new Date(occurredAt + sixHoursMs).toISOString(),
    };
  }

  async fetchLatestEarthquakeAnalysis(nowMs = Date.now()): Promise<CreateZoneInput | null> {
    const payload = await this.getJson<MagmaEarthquakeLatestResponse>('/api/v2/earthquake-tsunami/latest');
    const q = payload.data;
    if (!q || q.latitude === undefined || q.longitude === undefined || !q.magnitude) return null;

    const occurredMs = q.date ? Date.parse(q.date.replace(' ', 'T') + '+07:00') : nowMs;
    const dayMs = 24 * 3_600_000;
    if (!Number.isFinite(occurredMs) || nowMs - occurredMs > dayMs || q.magnitude < 5.0) {
      return null;
    }

    const tsunami = Boolean(q.berpotensi_tsunami);
    const radiusM = q.magnitude >= 6.5 || tsunami ? 75_000 : 50_000;
    const rek = stripHtml(q.rekomendasi ?? '');

    return {
      id: `magma-quake:${q.id}`,
      source: 'MAGMA_V2',
      hazardType: 'EARTHQUAKE',
      name: q.judul ?? `Gempa M ${q.magnitude.toFixed(1)} · ${q.kota_terdekat ?? 'Indonesia'}`,
      alertLevel: Math.round(q.magnitude * 10),
      alertTier: 'CRITICAL',
      lat: Number(q.latitude),
      lng: Number(q.longitude),
      defaultRadiusM: radiusM,
      magnitude: q.magnitude,
      depthKm: q.kedalaman ?? null,
      tsunamiPotential: tsunami,
      officialSummary: stripHtml(q.deskripsi ?? ''),
      rekomendasiId: rek,
      rekomendasiEn: rek,
      isActive: true,
      eventOccurredAt: new Date(occurredMs).toISOString(),
      expiresAt: new Date(occurredMs + dayMs).toISOString(),
    };
  }

  async fetchLatestGroundMovement(nowMs = Date.now()): Promise<CreateZoneInput | null> {
    const payload = await this.getJson<MagmaGroundMovementLatestResponse>('/api/v2/ground-movement/latest');
    const report = payload.data?.laporan;
    if (!report) return null;

    const occurredMs = report.iso_datetime ? Date.parse(report.iso_datetime) : nowMs;
    const sevenDaysMs = 7 * 86_400_000;
    if (!Number.isFinite(occurredMs) || nowMs - occurredMs > sevenDaysMs) {
      return null;
    }

    const coords = parseIndonesianCoords(`${report.judul ?? ''} ${report.deskripsi ?? ''}`);
    if (!coords) return null;

    const rek = stripHtml(report.rekomendasi ?? '');
    return {
      id: `landslide:${report.id}`,
      source: 'MAGMA_V2',
      hazardType: 'LANDSLIDE',
      name: report.judul ? stripHtml(report.judul).slice(0, 90) : 'Gerakan Tanah Aktif (PVMBG)',
      alertLevel: 3,
      alertTier: 'CRITICAL',
      lat: coords.lat,
      lng: coords.lng,
      defaultRadiusM: 5_000,
      officialSummary: stripHtml(report.deskripsi ?? '').slice(0, 260),
      rekomendasiId:
        rek || 'Waspada gerakan tanah aktif. Menjauh dari lereng curam dan ikuti arahan BPBD.',
      rekomendasiEn:
        rek || 'Active ground-movement hazard reported nearby. Stay clear of steep slopes.',
      isActive: true,
      eventOccurredAt: new Date(occurredMs).toISOString(),
      expiresAt: new Date(occurredMs + sevenDaysMs).toISOString(),
    };
  }
}
