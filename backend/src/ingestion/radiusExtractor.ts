/**
 * Extracts explicit exclusion radii (in meters) from PVMBG VAR/VEN rekomendasi text.
 * TODO (EXECUTION.md Phase 1): Implement regex extraction bounded to 3,000m - 20,000m with BPBD override precedence.
 */
export function extractRadiusMeters(rekomendasi: string, fallbackMeters: number): number {
  const match = rekomendasi.match(/radius\s+(\d+(?:[.,]\d+)?)\s*km/i);
  if (!match) return fallbackMeters;
  const km = Number(match[1].replace(',', '.'));
  if (!Number.isFinite(km) || km < 3 || km > 20) return fallbackMeters;
  return Math.round(km * 1000);
}
