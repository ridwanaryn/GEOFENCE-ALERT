import { XMLParser } from 'fast-xml-parser';
import { CreateZoneInput } from '../db/store.js';
import { RateLimitAndBreaker } from './rateLimiter.js';
import { FetchLike } from './magmaV2Client.js';

export interface MagmaMyLocationResponse {
  success?: boolean;
  data?: {
    provinsi?: string;
    kab_kota?: string;
    volcano?: { namobj?: string; remark?: string; indga?: number } | null;
    ground_movement?: { unsur?: string; keterangan?: string; zona?: string } | null;
    earthquake?: { kelas?: string; namobj?: string } | null;
    tsunami?: unknown;
  };
}

export class MagmaPublicClient {
  private xmlParser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@_' });

  constructor(
    private readonly baseUrl: string,
    private readonly limiter: RateLimitAndBreaker,
    private readonly fetchImpl: FetchLike = fetch,
  ) {}

  async fetchMyLocation(lat: number, lng: number): Promise<MagmaMyLocationResponse> {
    const guard = this.limiter.canCall('MAGMA_MYLOC');
    if (!guard.allowed) {
      throw new Error(guard.reason ?? 'Rate limited');
    }

    this.limiter.recordCall();
    const url = `${this.baseUrl}/api/public/geohazard/my-location?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`;
    const res = await this.fetchImpl(url, { headers: { Accept: 'application/json' } });
    if (!res.ok) {
      if (res.status === 429 || res.status >= 500) {
        this.limiter.recordFailure('MAGMA_MYLOC');
      }
      const err = new Error(`MAGMA my-location failed: HTTP ${res.status}`) as Error & { status?: number };
      err.status = res.status;
      throw err;
    }
    this.limiter.recordSuccess('MAGMA_MYLOC');
    return (await res.json()) as MagmaMyLocationResponse;
  }

  async fetchCapFeedEntries(): Promise<
    Array<{ id: string; title: string; summary: string; updated: string; capUrl: string | null }>
  > {
    const guard = this.limiter.canCall('MAGMA_CAP');
    if (!guard.allowed) {
      throw new Error(guard.reason ?? 'Rate limited');
    }

    this.limiter.recordCall();
    const res = await this.fetchImpl(`${this.baseUrl}/api/public/cap/feed`);
    if (!res.ok) {
      if (res.status === 429 || res.status >= 500) {
        this.limiter.recordFailure('MAGMA_CAP');
      }
      throw new Error(`MAGMA CAP feed failed: HTTP ${res.status}`);
    }
    this.limiter.recordSuccess('MAGMA_CAP');
    const xml = await res.text();
    const parsed = this.xmlParser.parse(xml) as {
      feed?: {
        entry?:
          | Array<{
              id?: string;
              title?: string;
              summary?: string;
              updated?: string;
              link?: { '@_href'?: string } | Array<{ '@_href'?: string }>;
            }>
          | {
              id?: string;
              title?: string;
              summary?: string;
              updated?: string;
              link?: { '@_href'?: string } | Array<{ '@_href'?: string }>;
            };
      };
    };
    const rawEntries = parsed.feed?.entry;
    if (!rawEntries) return [];
    const list = Array.isArray(rawEntries) ? rawEntries : [rawEntries];
    return list.map((e) => {
      const linkHref = Array.isArray(e.link) ? e.link[0]?.['@_href'] : e.link?.['@_href'];
      return {
        id: String(e.id ?? ''),
        title: String(e.title ?? ''),
        summary: String(e.summary ?? ''),
        updated: String(e.updated ?? new Date().toISOString()),
        capUrl: linkHref ? String(linkHref) : null,
      };
    });
  }

  async fetchCapVenZone(capUrl: string): Promise<CreateZoneInput | null> {
    const guard = this.limiter.canCall('MAGMA_CAP');
    if (!guard.allowed) {
      throw new Error(guard.reason ?? 'Rate limited');
    }

    this.limiter.recordCall();
    const res = await this.fetchImpl(capUrl);
    if (!res.ok) {
      if (res.status === 429 || res.status >= 500) {
        this.limiter.recordFailure('MAGMA_CAP');
      }
      throw new Error(`MAGMA CAP detail failed: HTTP ${res.status}`);
    }
    this.limiter.recordSuccess('MAGMA_CAP');
    const xml = await res.text();
    const parsed = this.xmlParser.parse(xml) as {
      alert?: {
        identifier?: string;
        sent?: string;
        info?:
          | {
              headline?: string;
              event?: string;
              description?: string;
              instruction?: string;
              area?: { circle?: string; polygon?: string };
            }
          | Array<{
              headline?: string;
              event?: string;
              description?: string;
              instruction?: string;
              area?: { circle?: string; polygon?: string };
            }>;
      };
    };

    const alert = parsed.alert;
    if (!alert) return null;
    const info = Array.isArray(alert.info) ? alert.info[0] : alert.info;
    if (!info) return null;

    let lat: number | null = null;
    let lng: number | null = null;
    let radiusM = 10_000;

    if (info.area?.circle) {
      // CAP 1.2 circle format: "lat,lng radiusKm"
      const parts = String(info.area.circle).trim().split(/\s+/);
      const coords = parts[0]?.split(',').map(Number) ?? [];
      if (coords.length === 2 && Number.isFinite(coords[0]) && Number.isFinite(coords[1])) {
        lat = coords[0];
        lng = coords[1];
      }
      const km = Number(parts[1]);
      if (Number.isFinite(km) && km > 0) {
        radiusM = Math.round(km * 1000);
      }
    }

    if (lat === null || lng === null) return null;

    const sentMs = alert.sent ? Date.parse(alert.sent) : Date.now();
    const sixHoursMs = 6 * 3_600_000;
    const isRecent = Number.isFinite(sentMs) && Date.now() - sentMs <= sixHoursMs;
    if (!isRecent) return null;

    const instruction = String(info.instruction ?? info.description ?? '').trim();
    return {
      id: `cap:${alert.identifier ?? `${lat}_${lng}`}`,
      source: 'MAGMA_CAP',
      hazardType: 'VOLCANO_VEN',
      name: String(info.headline ?? info.event ?? 'MAGMA CAP Alert'),
      alertLevel: 4,
      alertTier: 'CRITICAL',
      lat,
      lng,
      defaultRadiusM: radiusM,
      officialSummary: String(info.description ?? ''),
      rekomendasiId: instruction,
      rekomendasiEn: instruction,
      isActive: true,
      eventOccurredAt: alert.sent ?? new Date().toISOString(),
      expiresAt: new Date(sentMs + sixHoursMs).toISOString(),
    };
  }
}
