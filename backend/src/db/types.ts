export type UserRole = 'BPBD_ADMIN' | 'VOLUNTEER';

export interface UserRecord {
  id: string;
  email: string;
  passwordHash: string;
  fullName: string;
  role: UserRole;
  agencyName: string;
  createdAt: string;
}

export type HazardSource = 'MAGMA_V2' | 'MAGMA_CAP' | 'BMKG' | 'BPBD_CUSTOM' | 'DEMO_MOCK';
export type HazardType = 'VOLCANO' | 'VOLCANO_VEN' | 'EARTHQUAKE' | 'LANDSLIDE' | 'CUSTOM';
export type AlertTier = 'CRITICAL' | 'ADVISORY' | 'NONE';

export interface GeoJsonPolygon {
  type: 'Polygon';
  coordinates: number[][][];
}

export interface HazardZone {
  id: string;
  source: HazardSource;
  hazardType: HazardType;
  name: string;
  alertLevel: number;
  alertTier: AlertTier;
  lat: number;
  lng: number;
  defaultRadiusM: number;
  overrideRadiusM: number | null;
  effectiveRadiusM: number;
  customPolygon: GeoJsonPolygon | null;
  magnitude: number | null;
  depthKm: number | null;
  tsunamiPotential: boolean;
  officialSummary: string;
  rekomendasiId: string;
  rekomendasiEn: string;
  isActive: boolean;
  eventOccurredAt: string | null;
  expiresAt: string | null;
  updatedAt: string;
}

export interface GeohazardCell {
  geohash6: string;
  centerLat: number;
  centerLng: number;
  provinsi: string | null;
  kabKota: string | null;
  landslideLevel: string | null;
  earthquakeMmi: string | null;
  rawPayload: Record<string, unknown>;
  fetchedAt: string;
  expiresAt: string;
}

export interface SafetyGuideline {
  id: string;
  hazardType: 'VOLCANO' | 'EARTHQUAKE' | 'TSUNAMI' | 'LANDSLIDE' | 'CUSTOM';
  titleId: string;
  titleEn: string;
  dosId: string[];
  dontsId: string[];
  dosEn: string[];
  dontsEn: string[];
  sourceLabel: string;
  updatedAt: string;
}

export interface DeviceTokenRecord {
  deviceId: string;
  fcmToken: string;
  platform: 'android' | 'ios';
  lastProvince: string | null;
  locale: string;
  updatedAt: string;
}

export interface BreachEvent {
  id: string;
  deviceId: string;
  hazardZoneId: string;
  hazardName?: string;
  alertTier: 'CRITICAL' | 'ADVISORY';
  lat: number;
  lng: number;
  accuracyM: number | null;
  isSimulated: boolean;
  occurredAt: string;
  receivedAt: string;
}

export type SosStatus = 'OPEN' | 'ACKNOWLEDGED' | 'DISPATCHED' | 'RESOLVED';

export interface SosProfile {
  name?: string;
  phone?: string;
  blood_type?: string;
  medical_note?: string;
  emergency_contact?: string;
}

export interface SosIncident {
  id: string;
  deviceId: string;
  hazardZoneId: string | null;
  hazardName?: string | null;
  lat: number;
  lng: number;
  accuracyM: number | null;
  batteryPct: number | null;
  sosProfile: SosProfile | null;
  status: SosStatus;
  assignedTo: string | null;
  assignedToName?: string | null;
  volunteerNotes: string;
  isSimulated: boolean;
  triggeredAt: string;
  updatedAt: string;
}

export interface BroadcastAlert {
  id: string;
  createdBy: string;
  titleId: string;
  titleEn: string;
  bodyId: string;
  bodyEn: string;
  alertTier: 'CRITICAL' | 'ADVISORY';
  targetProvince: string | null;
  hazardZoneId: string | null;
  sentAt: string;
}

export type SyncStatus = 'SUCCESS' | 'RATE_LIMITED' | 'ERROR' | 'MOCK_FALLBACK';

export interface ApiSyncLog {
  id: number;
  provider: string;
  status: SyncStatus;
  httpCode: number | null;
  recordsSynced: number;
  errorMessage: string | null;
  syncedAt: string;
}
