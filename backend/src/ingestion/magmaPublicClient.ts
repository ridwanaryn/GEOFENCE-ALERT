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

  async fetchCapFeedEntries(): Promise<Array<{ id: string; title: string; summary: string; updated: string }>> {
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
      feed?: { entry?: Array<{ id?: string; title?: string; summary?: string; updated?: string }> | { id?: string; title?: string; summary?: string; updated?: string } };
    };
    const rawEntries = parsed.feed?.entry;
    if (!rawEntries) return [];
    const list = Array.isArray(rawEntries) ? rawEntries : [rawEntries];
    return list.map((e) => ({
      id: String(e.id ?? ''),
      title: String(e.title ?? ''),
      summary: String(e.summary ?? ''),
      updated: String(e.updated ?? new Date().toISOString()),
    }));
  }

  toMockZoneFromCapEntry(entry: { id: string; title: string; summary: string; updated: string }): CreateZoneInput | null {
    if (!entry.id) return null;
    // CAP feed provides text summary without lat/lng in Atom entry unless linked CAP XML is fetched.
    // Used primarily as an audit/advisory trigger or matched against known volcano names.
    return null;
  }
}
