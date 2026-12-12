/**
 * MAGMA Open API v2 authenticated client.
 * TODO (EXECUTION.md Phase 1): Implement stakeholder token login & v2 volcano/VAR/VEN/quake/ground-movement fetchers.
 */
export interface MagmaToken {
  token: string;
  expiredAt: string;
}

export async function fetchMagmaVolcanoList(): Promise<unknown[]> {
  return [];
}
