export type UserRole = 'BPBD_ADMIN' | 'VOLUNTEER';
export type AlertTier = 'CRITICAL' | 'ADVISORY' | 'NONE';
export type SosStatus = 'OPEN' | 'ACKNOWLEDGED' | 'DISPATCHED' | 'RESOLVED';

export interface DashboardUser {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  agency_name: string;
}

export interface HazardZoneFeature {
  type: 'Feature';
  id: string;
  geometry:
    | { type: 'Point'; coordinates: [number, number] }
    | { type: 'Polygon'; coordinates: number[][][] };
  properties: {
    id: string;
    source: string;
    hazard_type: 'VOLCANO' | 'VOLCANO_VEN' | 'EARTHQUAKE' | 'LANDSLIDE' | 'CUSTOM';
    name: string;
    alert_level: number;
    alert_tier: AlertTier;
    lat: number;
    lng: number;
    default_radius_m: number;
    override_radius_m: number | null;
    effective_radius_m: number;
    magnitude: number | null;
    depth_km: number | null;
    tsunami_potential: boolean;
    official_summary: string;
    rekomendasi_id: string;
    rekomendasi_en: string;
    is_active: boolean;
    updated_at: string;
  };
}

export interface BreachItem {
  id: string;
  deviceId?: string;
  hazardZoneId?: string;
  hazard_zone_id?: string;
  hazardName?: string;
  hazard_name?: string;
  alertTier?: 'CRITICAL' | 'ADVISORY';
  alert_tier?: 'CRITICAL' | 'ADVISORY';
  lat: number;
  lng: number;
  isSimulated?: boolean;
  is_simulated?: boolean;
  occurredAt?: string;
  occurred_at?: string;
}

export interface SosProfile {
  name?: string;
  phone?: string;
  blood_type?: string;
  medical_note?: string;
  emergency_contact?: string;
}

export interface SosItem {
  id: string;
  deviceId?: string;
  device_id?: string;
  hazardZoneId?: string | null;
  hazard_zone_id?: string | null;
  hazardName?: string | null;
  hazard_name?: string | null;
  lat: number;
  lng: number;
  batteryPct?: number | null;
  battery_pct?: number | null;
  accuracyM?: number | null;
  sosProfile?: SosProfile | null;
  sos_profile?: SosProfile | null;
  status: SosStatus;
  assignedToName?: string | null;
  assigned_to_name?: string | null;
  volunteerNotes?: string;
  volunteer_notes?: string;
  isSimulated?: boolean;
  is_simulated?: boolean;
  triggeredAt?: string;
  triggered_at?: string;
}

export interface OverviewResponse {
  kpis: {
    active_volcanoes_waspada_plus: number;
    total_active_zones: number;
    recent_breaches: number;
    open_sos_count: number;
    active_sos_count: number;
  };
  quota_status: {
    callsLastHour: number;
    maxCallsPerHour: number;
    remainingCalls: number;
    openBreakers: string[];
  };
  sync_logs: Array<{
    id: number;
    provider: string;
    status: string;
    syncedAt: string;
  }>;
}
