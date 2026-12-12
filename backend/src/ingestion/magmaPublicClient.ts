/**
 * MAGMA Public Geospatial & CAP 1.2 client (no-auth endpoints).
 * TODO (EXECUTION.md Phase 1): Implement /api/public/cap/feed XML & /api/public/geohazard/my-location fetchers.
 */
export async function fetchMagmaMyLocation(
  _lat: number,
  _lng: number,
): Promise<Record<string, unknown> | null> {
  return null;
}

export async function fetchMagmaCapFeed(): Promise<unknown[]> {
  return [];
}
