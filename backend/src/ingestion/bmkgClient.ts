import { CreateZoneInput } from '../db/store.js';
import { RateLimitAndBreaker } from './rateLimiter.js';
import { FetchLike } from './magmaV2Client.js';

interface BmkgGempaItem {
  Tanggal?: string;
  Jam?: string;
  DateTime?: string;
  Coordinates?: string; // e.g. "-7.08,130.07"
  Magnitude?: string;
  Kedalaman?: string;
  Wilayah?: string;
  Potensi?: string;
}

export class BmkgClient {
  constructor(
    private readonly baseUrl: string,
    private readonly limiter: RateLimitAndBreaker,
    private readonly fetchImpl: FetchLike = fetch,
  ) {}

  async fetchRecentEarthquakes(): Promise<CreateZoneInput[]> {
    const guard = this.limiter.canCall('BMKG');
    if (!guard.allowed) {
      throw new Error(guard.reason ?? 'Rate limited');
    }

    this.limiter.recordCall();
    const res = await this.fetchImpl(`${this.baseUrl}/gempaterkini.json`, {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      if (res.status === 429 || res.status >= 500) {
        this.limiter.recordFailure('BMKG');
      }
      throw new Error(`BMKG TEWS failed: HTTP ${res.status}`);
    }
    this.limiter.recordSuccess('BMKG');
    const json = (await res.json()) as { Infogempa?: { gempa?: BmkgGempaItem[] | BmkgGempaItem } };
    const raw = json.Infogempa?.gempa;
    if (!raw) return [];
    const items = Array.isArray(raw) ? raw : [raw];

    const cutoffMs = Date.now() - 24 * 3_600_000;
    const zones: CreateZoneInput[] = [];

    for (const g of items) {
      const mag = Number(g.Magnitude ?? 0);
      if (!Number.isFinite(mag) || mag < 5.0) continue;

      const coords = (g.Coordinates ?? '').split(',').map((s) => Number(s.trim()));
      if (coords.length !== 2 || !Number.isFinite(coords[0]) || !Number.isFinite(coords[1])) continue;
      const [lat, lng] = coords;

      const occurredMs = g.DateTime ? Date.parse(g.DateTime) : Date.now();
      if (Number.isFinite(occurredMs) && occurredMs < cutoffMs) continue;

      const tsunami = Boolean(g.Potensi && /berpotensi tsunami/i.test(g.Potensi) && !/tidak berpotensi/i.test(g.Potensi));
      const radiusM = mag >= 6.5 || tsunami ? 75_000 : 50_000;
      const depthKm = Number(String(g.Kedalaman ?? '0').replace(/[^\d.]/g, '')) || null;
      const idSuffix = g.DateTime ? g.DateTime.replace(/[^0-9]/g, '').slice(0, 14) : `${lat}_${lng}`;

      zones.push({
        id: `bmkg:${idSuffix}`,
        source: 'BMKG',
        hazardType: 'EARTHQUAKE',
        name: `Gempa M ${mag.toFixed(1)} · ${g.Wilayah ?? 'Indonesia'}`,
        alertLevel: Math.round(mag * 10),
        alertTier: 'CRITICAL',
        lat,
        lng,
        defaultRadiusM: radiusM,
        magnitude: mag,
        depthKm,
        tsunamiPotential: tsunami,
        officialSummary: `${g.Wilayah ?? ''} · Kedalaman ${depthKm ?? '?'} km · ${g.Potensi ?? ''}`.trim(),
        rekomendasiId:
          'Waspada gempa susulan. Jauhi bangunan retak, tebing curam, dan ikuti arahan BPBD setempat.',
        rekomendasiEn:
          'Stay alert for aftershocks. Keep clear of cracked structures and steep slopes, and follow BPBD instructions.',
        isActive: true,
        eventOccurredAt: g.DateTime ?? new Date().toISOString(),
        expiresAt: new Date((Number.isFinite(occurredMs) ? occurredMs : Date.now()) + 24 * 3_600_000).toISOString(),
      });
    }

    return zones;
  }
}
