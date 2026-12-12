import cron from 'node-cron';
import { DataStore } from '../db/store.js';
import { BmkgClient } from './bmkgClient.js';
import { MagmaPublicClient } from './magmaPublicClient.js';
import { MagmaV2Client } from './magmaV2Client.js';
import { getMockHazardFixtures } from './mockAdapter.js';
import { RateLimitAndBreaker } from './rateLimiter.js';

export interface IngestionContext {
  store: DataStore;
  limiter: RateLimitAndBreaker;
  magmaV2: MagmaV2Client;
  magmaPublic: MagmaPublicClient;
  bmkg: BmkgClient;
  demoMode: boolean;
  onEscalation?: () => Promise<void>;
}

export async function runIngestionCycle(ctx: IngestionContext): Promise<{ synced: number; usedMockFallback: boolean }> {
  let synced = 0;
  let usedMockFallback = false;
  let hasEscalation = false;

  if (ctx.magmaV2.hasCredentials()) {
    try {
      const volcanoZones = await ctx.magmaV2.fetchVolcanoZones();
      for (const z of volcanoZones) {
        const prev = z.id ? await ctx.store.getHazardZoneById(z.id) : null;
        if (prev && z.alertLevel > prev.alertLevel && z.alertLevel >= 3) {
          hasEscalation = true;
        }
        await ctx.store.upsertHazardZone(z);
        synced++;
      }
      const ven = await ctx.magmaV2.fetchLatestEruptionZone();
      if (ven) {
        await ctx.store.upsertHazardZone(ven);
        hasEscalation = true;
        synced++;
      }
      const magmaQuake = await ctx.magmaV2.fetchLatestEarthquakeAnalysis().catch(() => null);
      if (magmaQuake) {
        await ctx.store.upsertHazardZone(magmaQuake);
        hasEscalation = true;
        synced++;
      }
      const landslide = await ctx.magmaV2.fetchLatestGroundMovement().catch(() => null);
      if (landslide) {
        await ctx.store.upsertHazardZone(landslide);
        hasEscalation = true;
        synced++;
      }
      await ctx.store.logApiSync({ provider: 'MAGMA_V2', status: 'SUCCESS', httpCode: 200, recordsSynced: synced });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const isRateLimited = message.includes('429') || message.includes('quota');
      await ctx.store.logApiSync({
        provider: 'MAGMA_V2',
        status: isRateLimited ? 'RATE_LIMITED' : 'ERROR',
        httpCode: isRateLimited ? 429 : null,
        errorMessage: message,
      });
      usedMockFallback = true;
    }
  } else {
    usedMockFallback = true;
  }

  if (usedMockFallback) {
    try {
      const entries = await ctx.magmaPublic.fetchCapFeedEntries();
      let capSynced = 0;
      for (const entry of entries.slice(0, 3)) {
        if (!entry.capUrl) continue;
        const capZone = await ctx.magmaPublic.fetchCapVenZone(entry.capUrl).catch(() => null);
        if (capZone) {
          await ctx.store.upsertHazardZone(capZone);
          hasEscalation = true;
          capSynced++;
          synced++;
        }
      }
      if (capSynced > 0) {
        await ctx.store.logApiSync({ provider: 'MAGMA_CAP', status: 'SUCCESS', httpCode: 200, recordsSynced: capSynced });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await ctx.store.logApiSync({ provider: 'MAGMA_CAP', status: 'ERROR', errorMessage: message });
    }
  }

  try {
    const quakes = await ctx.bmkg.fetchRecentEarthquakes();
    for (const q of quakes) {
      const existing = q.id ? await ctx.store.getHazardZoneById(q.id) : null;
      if (!existing) hasEscalation = true;
      await ctx.store.upsertHazardZone(q);
      synced++;
    }
    await ctx.store.logApiSync({ provider: 'BMKG', status: 'SUCCESS', httpCode: 200, recordsSynced: quakes.length });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await ctx.store.logApiSync({ provider: 'BMKG', status: 'ERROR', errorMessage: message });
  }

  if (usedMockFallback && ctx.demoMode) {
    const existingZones = await ctx.store.listHazardZones(false);
    if (existingZones.length === 0) {
      for (const z of getMockHazardFixtures()) {
        await ctx.store.upsertHazardZone(z);
        synced++;
      }
    }
    await ctx.store.logApiSync({ provider: 'MOCK_ADAPTER', status: 'MOCK_FALLBACK', recordsSynced: synced });
  }

  if (hasEscalation && ctx.onEscalation) {
    await ctx.onEscalation();
  }

  return { synced, usedMockFallback };
}

export function startIngestionScheduler(ctx: IngestionContext): cron.ScheduledTask[] {
  // Conservative polling schedule to respect hourly API call limits
  const mainTask = cron.schedule('*/15 * * * *', () => {
    void runIngestionCycle(ctx);
  });
  return [mainTask];
}
