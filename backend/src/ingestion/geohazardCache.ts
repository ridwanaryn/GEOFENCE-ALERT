import ngeohash from 'ngeohash';
import { DataStore } from '../db/store.js';
import { GeohazardCell } from '../db/types.js';
import { MagmaMyLocationResponse } from './magmaPublicClient.js';

export interface GeohazardCheckResult {
  geohash6: string;
  cache_hit: boolean;
  provinsi: string | null;
  kab_kota: string | null;
  landslide_level: string | null;
  volcano_krb: { namobj?: string; remark?: string; indga?: number } | null;
  earthquake_mmi: string | null;
}

export type MyLocationFetcher = (lat: number, lng: number) => Promise<MagmaMyLocationResponse>;

export class GeohazardCacheService {
  private inflight = new Map<string, Promise<GeohazardCell>>();

  constructor(
    private readonly store: DataStore,
    private readonly fetcher: MyLocationFetcher,
  ) {}

  async checkLocation(lat: number, lng: number): Promise<GeohazardCheckResult> {
    const geohash6 = ngeohash.encode(lat, lng, 6);

    const cached = await this.store.getGeohazardCell(geohash6);
    if (cached) {
      return this.formatResult(cached, true);
    }

    let pending = this.inflight.get(geohash6);
    if (!pending) {
      pending = (async () => {
        const box = ngeohash.decode(geohash6);
        const raw = await this.fetcher(box.latitude, box.longitude);
        const data = raw.data ?? {};
        const now = Date.now();
        const cell: GeohazardCell = {
          geohash6,
          centerLat: box.latitude,
          centerLng: box.longitude,
          provinsi: data.provinsi ?? null,
          kabKota: data.kab_kota ?? null,
          landslideLevel: data.ground_movement?.unsur ?? null,
          earthquakeMmi: data.earthquake?.namobj ?? null,
          rawPayload: raw as Record<string, unknown>,
          fetchedAt: new Date(now).toISOString(),
          expiresAt: new Date(now + 24 * 3_600_000).toISOString(),
        };
        await this.store.upsertGeohazardCell(cell);
        return cell;
      })().finally(() => {
        this.inflight.delete(geohash6);
      });
      this.inflight.set(geohash6, pending);
    }

    const resolved = await pending;
    return this.formatResult(resolved, false);
  }

  private formatResult(cell: GeohazardCell, cacheHit: boolean): GeohazardCheckResult {
    const rawData = (cell.rawPayload as MagmaMyLocationResponse)?.data;
    return {
      geohash6: cell.geohash6,
      cache_hit: cacheHit,
      provinsi: cell.provinsi,
      kab_kota: cell.kabKota,
      landslide_level: cell.landslideLevel,
      volcano_krb: rawData?.volcano ?? null,
      earthquake_mmi: cell.earthquakeMmi,
    };
  }
}
