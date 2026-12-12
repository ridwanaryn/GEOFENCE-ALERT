import { CreateZoneInput } from '../db/store.js';
import { alertTierByVolcanoStatus, defaultRadiusByVolcanoStatus, extractRadiusMeters } from './radiusExtractor.js';
import { RateLimitAndBreaker } from './rateLimiter.js';

export type FetchLike = typeof fetch;

export interface MagmaTokenCache {
  token: string;
  expiresAtMs: number;
}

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

export class MagmaV2Client {
  private tokenCache: MagmaTokenCache | null = null;

  constructor(
    private readonly baseUrl: string,
    private readonly appId: string,
    private readonly secretKey: string,
    private readonly limiter: RateLimitAndBreaker,
    private readonly fetchImpl: FetchLike = fetch,
  ) {}

  hasCredentials(): boolean {
    return Boolean(this.appId && this.secretKey);
  }

  private async getToken(): Promise<string> {
    const now = Date.now();
    if (this.tokenCache && this.tokenCache.expiresAtMs - 86_400_000 > now) {
      return this.tokenCache.token;
    }
    const guard = this.limiter.canCall('MAGMA_V2', now);
    if (!guard.allowed) {
      throw new Error(guard.reason ?? 'Rate limited');
    }

    const url = `${this.baseUrl}/api/login/stakeholder?app_id=${encodeURIComponent(this.appId)}&secret_key=${encodeURIComponent(this.secretKey)}`;
    this.limiter.recordCall(now);
    const res = await this.fetchImpl(url, { method: 'POST' });
    if (!res.ok) {
      if (res.status === 429 || res.status >= 500) {
        this.limiter.recordFailure('MAGMA_V2');
      }
      throw new Error(`MAGMA stakeholder login failed: HTTP ${res.status}`);
    }
    const json = (await res.json()) as { token: string; expired_at?: string };
    const expMs = json.expired_at ? Date.parse(json.expired_at.replace(' ', 'T') + 'Z') : now + 30 * 86_400_000;
    this.tokenCache = { token: json.token, expiresAtMs: Number.isFinite(expMs) ? expMs : now + 30 * 86_400_000 };
    this.limiter.recordSuccess('MAGMA_V2');
    return this.tokenCache.token;
  }

  private async getJson<T>(path: string): Promise<T> {
    const token = await this.getToken();
    const guard = this.limiter.canCall('MAGMA_V2');
    if (!guard.allowed) {
      throw new Error(guard.reason ?? 'Rate limited');
    }
    this.limiter.recordCall();
    const res = await this.fetchImpl(`${this.baseUrl}${path}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
    });
    if (!res.ok) {
      if (res.status === 429 || res.status >= 500) {
        this.limiter.recordFailure('MAGMA_V2');
      }
      const err = new Error(`MAGMA v2 ${path} failed: HTTP ${res.status}`) as Error & { status?: number };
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
}
