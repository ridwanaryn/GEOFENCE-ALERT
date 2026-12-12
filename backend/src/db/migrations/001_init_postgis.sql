CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Web Dashboard Users (BPBD Admins & Volunteers)
CREATE TABLE IF NOT EXISTS users (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email           TEXT UNIQUE NOT NULL,
    password_hash   TEXT NOT NULL,
    full_name       TEXT NOT NULL,
    role            TEXT NOT NULL CHECK (role IN ('BPBD_ADMIN', 'VOLUNTEER')),
    agency_name     TEXT NOT NULL DEFAULT 'BPBD',
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Unified Active & Cached Hazard Zones (Volcanoes, Quakes, Landslides, Custom BPBD)
CREATE TABLE IF NOT EXISTS hazard_zones (
    id                  TEXT PRIMARY KEY,
    source              TEXT NOT NULL CHECK (source IN ('MAGMA_V2', 'MAGMA_CAP', 'BMKG', 'BPBD_CUSTOM', 'DEMO_MOCK')),
    hazard_type         TEXT NOT NULL CHECK (hazard_type IN ('VOLCANO', 'VOLCANO_VEN', 'EARTHQUAKE', 'LANDSLIDE', 'CUSTOM')),
    name                TEXT NOT NULL,
    alert_level         INT NOT NULL DEFAULT 1,
    alert_tier          TEXT NOT NULL CHECK (alert_tier IN ('CRITICAL', 'ADVISORY', 'NONE')),
    center_point        GEOGRAPHY(POINT, 4326) NOT NULL,
    default_radius_m    INT NOT NULL DEFAULT 0,
    override_radius_m   INT NULL,
    custom_polygon      GEOGRAPHY(POLYGON, 4326) NULL,
    magnitude           NUMERIC(3,1) NULL,
    depth_km            NUMERIC(6,1) NULL,
    tsunami_potential   BOOLEAN NOT NULL DEFAULT FALSE,
    official_summary    TEXT NOT NULL DEFAULT '',
    rekomendasi_id      TEXT NOT NULL DEFAULT '',
    rekomendasi_en      TEXT NOT NULL DEFAULT '',
    is_active           BOOLEAN NOT NULL DEFAULT TRUE,
    event_occurred_at   TIMESTAMPTZ NULL,
    expires_at          TIMESTAMPTZ NULL,
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_hazard_zones_center ON hazard_zones USING GIST (center_point);
CREATE INDEX IF NOT EXISTS idx_hazard_zones_polygon ON hazard_zones USING GIST (custom_polygon);
CREATE INDEX IF NOT EXISTS idx_hazard_zones_active ON hazard_zones (is_active, alert_tier);

-- 3. Spatial Cache for MAGMA /api/public/geohazard/my-location (Rate-Limit Protection)
CREATE TABLE IF NOT EXISTS geohazard_cell_cache (
    geohash6        VARCHAR(6) PRIMARY KEY,
    center_lat      DOUBLE PRECISION NOT NULL,
    center_lng      DOUBLE PRECISION NOT NULL,
    provinsi        TEXT,
    kab_kota        TEXT,
    landslide_level TEXT,
    earthquake_mmi  TEXT,
    raw_payload     JSONB NOT NULL,
    fetched_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at      TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_geohazard_cache_exp ON geohazard_cell_cache (expires_at);

-- 4. Official Badan Geologi Static & Synced Safety Guidelines
CREATE TABLE IF NOT EXISTS safety_guidelines (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    hazard_type     TEXT NOT NULL CHECK (hazard_type IN ('VOLCANO', 'EARTHQUAKE', 'TSUNAMI', 'LANDSLIDE', 'CUSTOM')),
    title_id        TEXT NOT NULL,
    title_en        TEXT NOT NULL,
    dos_id          JSONB NOT NULL,
    donts_id        JSONB NOT NULL,
    dos_en          JSONB NOT NULL,
    donts_en        JSONB NOT NULL,
    source_label    TEXT NOT NULL DEFAULT 'Badan Geologi (PVMBG) / BMKG',
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Mobile Device FCM Registration (Anonymous device_id)
CREATE TABLE IF NOT EXISTS device_tokens (
    device_id       UUID PRIMARY KEY,
    fcm_token       TEXT NOT NULL,
    platform        TEXT NOT NULL CHECK (platform IN ('android', 'ios')),
    last_province   TEXT NULL,
    locale          VARCHAR(5) NOT NULL DEFAULT 'id',
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Geofence Breach Events (Sent ONLY on zone entry, never continuous tracking)
CREATE TABLE IF NOT EXISTS breach_events (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    device_id       UUID NOT NULL,
    hazard_zone_id  TEXT NOT NULL REFERENCES hazard_zones(id) ON DELETE CASCADE,
    alert_tier      TEXT NOT NULL CHECK (alert_tier IN ('CRITICAL', 'ADVISORY')),
    location        GEOGRAPHY(POINT, 4326) NOT NULL,
    accuracy_m      REAL NULL,
    is_simulated    BOOLEAN NOT NULL DEFAULT FALSE,
    occurred_at     TIMESTAMPTZ NOT NULL,
    received_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_breach_events_loc ON breach_events USING GIST (location);
CREATE INDEX IF NOT EXISTS idx_breach_events_time ON breach_events (received_at DESC);

-- 7. 1-Tap SOS Distress Incidents
CREATE TABLE IF NOT EXISTS sos_incidents (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    device_id       UUID NOT NULL,
    hazard_zone_id  TEXT NULL REFERENCES hazard_zones(id) ON DELETE SET NULL,
    location        GEOGRAPHY(POINT, 4326) NOT NULL,
    accuracy_m      REAL NULL,
    battery_pct     INT NULL,
    sos_profile     JSONB NULL,
    status          TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'ACKNOWLEDGED', 'DISPATCHED', 'RESOLVED')),
    assigned_to     UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    volunteer_notes TEXT NOT NULL DEFAULT '',
    is_simulated    BOOLEAN NOT NULL DEFAULT FALSE,
    triggered_at    TIMESTAMPTZ NOT NULL,
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sos_status_time ON sos_incidents (status, triggered_at DESC);
CREATE INDEX IF NOT EXISTS idx_sos_loc ON sos_incidents USING GIST (location);

-- 8. BPBD Manual Broadcasts
CREATE TABLE IF NOT EXISTS broadcast_alerts (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    created_by      UUID NOT NULL REFERENCES users(id),
    title_id        TEXT NOT NULL,
    title_en        TEXT NOT NULL,
    body_id         TEXT NOT NULL,
    body_en         TEXT NOT NULL,
    alert_tier      TEXT NOT NULL CHECK (alert_tier IN ('CRITICAL', 'ADVISORY')),
    target_province TEXT NULL,
    hazard_zone_id  TEXT NULL REFERENCES hazard_zones(id) ON DELETE SET NULL,
    sent_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. External API Sync Health & Rate-Limit Audit Log
CREATE TABLE IF NOT EXISTS api_sync_logs (
    id              BIGSERIAL PRIMARY KEY,
    provider        TEXT NOT NULL,
    status          TEXT NOT NULL CHECK (status IN ('SUCCESS', 'RATE_LIMITED', 'ERROR', 'MOCK_FALLBACK')),
    http_code       INT NULL,
    records_synced  INT NOT NULL DEFAULT 0,
    error_message   TEXT NULL,
    synced_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
