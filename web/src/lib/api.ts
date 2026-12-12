import { BreachItem, DashboardUser, HazardZoneFeature, OverviewResponse, SosItem, SosStatus } from './types';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

const TOKEN_KEY = 'geofence_bpbd_token';
const USER_KEY = 'geofence_bpbd_user';

export function getStoredSession(): { token: string | null; user: DashboardUser | null } {
  if (typeof window === 'undefined') return { token: null, user: null };
  const token = localStorage.getItem(TOKEN_KEY);
  const rawUser = localStorage.getItem(USER_KEY);
  try {
    return { token, user: rawUser ? (JSON.parse(rawUser) as DashboardUser) : null };
  } catch {
    return { token: null, user: null };
  }
}

export function saveSession(token: string, user: DashboardUser): void {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearSession(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const { token } = getStoredSession();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(init.headers as Record<string, string> | undefined),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_URL}${path}`, { ...init, headers });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `HTTP ${res.status}`);
  }
  return (await res.json()) as T;
}

export async function loginRequest(email: string, password: string) {
  return apiFetch<{ access_token: string; user: DashboardUser }>('/api/v1/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}

export async function fetchOverview() {
  return apiFetch<OverviewResponse>('/api/v1/admin/overview');
}

export async function fetchZonesGeoJson() {
  return apiFetch<{ type: 'FeatureCollection'; features: HazardZoneFeature[] }>('/api/v1/admin/zones');
}

export async function fetchBreaches() {
  return apiFetch<{ breaches: BreachItem[] }>('/api/v1/incidents/breaches?limit=50');
}

export async function fetchSosIncidents() {
  return apiFetch<{ incidents: SosItem[] }>('/api/v1/incidents/sos');
}

export async function overrideZone(
  id: string,
  payload: { override_radius_m?: number | null; alert_tier?: 'CRITICAL' | 'ADVISORY' | 'NONE'; is_active?: boolean },
) {
  return apiFetch(`/api/v1/admin/zones/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function deleteZone(id: string) {
  return apiFetch<{ status: string; id: string }>(`/api/v1/admin/zones/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function createCustomZone(payload: {
  name: string;
  alert_tier: 'CRITICAL' | 'ADVISORY';
  lat: number;
  lng: number;
  default_radius_m: number;
  custom_polygon?: { type: 'Polygon'; coordinates: number[][][] } | null;
  rekomendasi_id?: string;
  rekomendasi_en?: string;
}) {
  return apiFetch('/api/v1/admin/zones', {
    method: 'POST',
    body: JSON.stringify({ ...payload, hazard_type: 'CUSTOM', alert_level: payload.alert_tier === 'CRITICAL' ? 4 : 2 }),
  });
}

export async function sendBroadcast(payload: {
  title_id: string;
  title_en: string;
  body_id: string;
  body_en: string;
  alert_tier: 'CRITICAL' | 'ADVISORY';
}) {
  return apiFetch('/api/v1/admin/broadcasts', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateSosStatus(id: string, payload: { status?: SosStatus; volunteer_notes?: string }) {
  return apiFetch<{ incident: SosItem }>(`/api/v1/incidents/sos/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function triggerDemoScenario(scenario: 'MERAPI_AWAS' | 'SEMERU_VEN' | 'YOGYA_QUAKE_M62' | 'RESET') {
  return apiFetch('/api/v1/admin/demo/scenario', {
    method: 'POST',
    body: JSON.stringify({ scenario }),
  });
}
