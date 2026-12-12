import { AlertTier } from '../db/types.js';

/**
 * Default exclusion radius (meters) by MAGMA ga_status (1-4).
 */
export function defaultRadiusByVolcanoStatus(status: number, isVen = false): number {
  if (isVen) return 10_000;
  switch (status) {
    case 4:
      return 7_000;
    case 3:
      return 5_000;
    case 2:
      return 3_000;
    default:
      return 0;
  }
}

export function alertTierByVolcanoStatus(status: number, isVen = false): AlertTier {
  if (isVen || status >= 3) return 'CRITICAL';
  if (status === 2) return 'ADVISORY';
  return 'NONE';
}

/**
 * Extracts explicit exclusion radii (in meters) from PVMBG VAR/VEN rekomendasi text.
 * Bounded to 3,000m - 20,000m for safety; BPBD admin overrides always take higher precedence.
 */
export function extractRadiusMeters(rekomendasi: string, fallbackMeters: number): number {
  if (!rekomendasi) return fallbackMeters;
  const match = rekomendasi.match(/(?:radius|sejauh)\s+(\d+(?:[.,]\d+)?)\s*km/i);
  if (!match) return fallbackMeters;
  const km = Number(match[1].replace(',', '.'));
  if (!Number.isFinite(km) || km < 3 || km > 20) return fallbackMeters;
  return Math.round(km * 1000);
}

export function resolveEffectiveRadius(
  overrideRadiusM: number | null | undefined,
  rekomendasi: string,
  defaultRadiusM: number,
): number {
  if (overrideRadiusM !== null && overrideRadiusM !== undefined) {
    return overrideRadiusM;
  }
  return extractRadiusMeters(rekomendasi, defaultRadiusM);
}
