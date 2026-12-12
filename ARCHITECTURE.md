# System Architecture Document: GEOFENCE-ALERT

**Version:** 1.0 (MVP / Hackathon Prototype Specification)  
**Date:** December 12, 2026  
**Stack:** Flutter (Mobile) · Next.js / React (Web) · Node.js / TypeScript / Fastify (Backend) · PostgreSQL + PostGIS · Firebase Cloud Messaging (FCM)  

---

## 1. High-Level System Architecture

**GEOFENCE-ALERT** follows an **Edge-Evaluated Hybrid Geofencing** architecture. Mobile clients never query external government disaster APIs directly; instead, the Fastify backend acts as a scheduled ingestion, normalization, and spatial-caching proxy. Mobile clients download compact hazard snapshots into local SQLite (`drift`), evaluate geofences offline in the background, and only transmit anonymized breach pings or explicit SOS beacons back to the server.

```mermaid
flowchart TB
    subgraph External["External Geohazard APIs"]
        MAGMA_V2["MAGMA Open API v2 (Auth Bearer)"]
        MAGMA_PUB["MAGMA Public API (my-location, WMS, CAP XML)"]
        BMKG["BMKG TEWS Public JSON (Real-time Quakes)"]
        MOCK["Mock / Replay Scenario Adapter"]
    end

    subgraph Backend["Backend Server (Node.js + Fastify + TypeScript)"]
        INGEST["Ingestion & Normalization Worker (node-cron + Circuit Breaker)"]
        CACHE["Spatial Geohash-6 Cache & Snapshot Builder"]
        API["REST API + JWT RBAC + Demo Controller"]
        WS["WebSocket / Socket.IO Gateway"]
        PUSH["FCM Push Dispatcher (firebase-admin)"]
    end

    DB[("PostgreSQL 16 + PostGIS")]
    FCM["Firebase Cloud Messaging"]

    subgraph Mobile["Citizen Mobile App (Flutter Android / iOS)"]
        GPS["Adaptive Background GPS / Demo Simulator"]
        ENGINE["Local Geofence Engine (Haversine + Polygon + 150m Hysteresis)"]
        LOCALDB[("SQLite (drift) Snapshot & SOS Outbox")]
        ALARM["Native Silent-Mode Bypass (Android STREAM_ALARM / iOS Critical Alerts)"]
    end

    subgraph Web["BPBD & Volunteer Web Dashboard (Next.js)"]
        MAP["Command-Center GIS Map (Leaflet + MAGMA WMS + Draw)"]
        TRIAGE["Live Breach & SOS Triage Console"]
    end

    MAGMA_V2 --> INGEST
    MAGMA_PUB --> INGEST
    BMKG --> INGEST
    MOCK --> INGEST

    INGEST --> DB
    INGEST --> CACHE
    CACHE --> DB
    API --> DB
    API --> WS
    INGEST --> PUSH
    API --> PUSH
    PUSH --> FCM

    FCM -->|"Silent Sync / Emergency Broadcast"| Mobile
    API <-->|"Snapshot Sync / Breach / SOS"| Mobile
    GPS --> ENGINE
    LOCALDB <--> ENGINE
    ENGINE -->|"Tier 1 / Tier 2 Trigger"| ALARM

    API <-->|"REST (JWT Auth)"| Web
    WS -->|"breach:new, sos:created, zone:updated"| Web
    MAGMA_PUB -.->|"Direct WMS Tile Overlay"| MAP
```

---

## 2. Repository & Project Structure

A clean single-repo layout keeps shared contracts, seed data, and Docker orchestration together for rapid hackathon development:

```text
GEOFENCE-ALERT/
├── PRD.md
├── ARCHITECTURE.md
├── DESIGN.md
├── EXECUTION.md
├── docker-compose.yml              # Postgres+PostGIS, Fastify API, Next.js Web
├── backend/
│   ├── src/
│   │   ├── config/env.ts           # MAGMA creds, BMKG URL, DB, FCM, DEMO_MODE
│   │   ├── db/
│   │   │   ├── migrations/         # SQL migrations (PostGIS schema)
│   │   │   └── seeds/              # Demo BPBD/Volunteer users, Badan Geologi SOPs, mock scenarios
│   │   ├── ingestion/
│   │   │   ├── magmaV2Client.ts    # /api/login/stakeholder + v2 endpoints
│   │   │   ├── magmaPublicClient.ts# /api/public/geohazard/my-location & CAP XML
│   │   │   ├── bmkgClient.ts       # autogempa.json & gempaterkini.json
│   │   │   ├── mockAdapter.ts      # Deterministic demo fixtures
│   │   │   ├── radiusExtractor.ts  # Regex parser for PVMBG rekomendasi distances
│   │   │   └── scheduler.ts        # node-cron jobs + circuit breaker
│   │   ├── routes/
│   │   │   ├── publicMobile.ts     # /sync/snapshot, /geohazard/check, /events/breach, /sos
│   │   │   ├── auth.ts             # /auth/login
│   │   │   └── admin.ts            # /admin/zones, /admin/broadcasts, /incidents/sos, /admin/demo
│   │   ├── realtime/socket.ts      # Socket.IO room broadcaster
│   │   └── services/fcmService.ts  # Firebase Admin push helper
│   └── package.json
├── mobile/
│   ├── lib/
│   │   ├── core/
│   │   │   ├── location/           # LocationProvider (RealGps vs MockGpsSimulator)
│   │   │   ├── geofence/           # Haversine, RayCasting, Hysteresis, AlertTierEvaluator
│   │   │   ├── alarm/              # MethodChannel bridge for native silent-mode siren
│   │   │   └── storage/            # drift SQLite DB (zones, guidelines, outbox_queue)
│   │   ├── features/
│   │   │   ├── onboarding/
│   │   │   ├── map_home/
│   │   │   ├── emergency_takeover/
│   │   │   ├── guidelines/
│   │   │   ├── sos/
│   │   │   └── demo_simulator/
│   │   └── l10n/                   # app_id.arb, app_en.arb
│   ├── android/app/src/main/kotlin/.../AlarmBridge.kt
│   └── ios/Runner/AlarmBridge.swift
└── web/
    ├── src/
    │   ├── app/
    │   │   ├── login/
    │   │   └── dashboard/
    │   ├── components/
    │   │   ├── HazardMap.tsx       # react-leaflet + leaflet-draw + MAGMA WMS
    │   │   ├── BreachSosFeed.tsx
    │   │   ├── ZoneOverrideModal.tsx
    │   │   ├── BroadcastComposer.tsx
    │   │   └── DemoController.tsx
    │   └── lib/                    # API client + Socket.IO hook
    └── package.json
```

---

## 3. External API Integration & Rate-Limit Protection

### 3.1 Endpoint Mapping & Polling Cadence

Base URL for MAGMA Indonesia Open API v2: `https://vsi.esdm.go.id/data`  
Base URL for BMKG TEWS: `https://data.bmkg.go.id/DataMKG/TEWS`

| Data Domain | Primary Endpoint | Auth | Polling / Caching Strategy | Extracted Fields |
| :--- | :--- | :--- | :--- | :--- |
| **Auth Token** | `POST /api/login/stakeholder?app_id={{id}}&secret_key={{secret}}` | Query params -> Bearer | Cached in memory/DB until `expired_at` - 1 day | `token`, `type`, `expired_at` |
| **Volcano List & Levels** | `GET /api/v2/volcano/list` | Bearer | Every **10 min** (falls back to CAP/Mock if unauth) | `ga_code`, `smithsonian_id`, `ga_nama_gapi`, `ga_lat_gapi`, `ga_lon_gapi`, `ga_status` (1–4), `has_vona` |
| **Volcano Activity Report (VAR)** | `GET /api/v2/volcano/var` | Bearer | Every **15 min** | `gunung_api.code`, `laporan_terakhir.rekomendasi`, `laporan_terakhir.visual` |
| **Eruption Notice (VEN)** | `GET /api/v2/volcano/ven/latest` & `GET /api/public/cap/feed` | Bearer (v2) / **No-Auth** (CAP) | Every **60 sec** (CAP XML needs no auth!) | `id`/`uuid`, `code_ga`, `nama_gunung_api`, `latitude`, `longitude`, `tingkat_aktivitas`, `rekomendasi`, `iso_datetime` |
| **Real-Time Earthquakes** | `GET https://data.bmkg.go.id/DataMKG/TEWS/autogempa.json` & `gempaterkini.json` | **No-Auth** | Every **60 sec** | `Coordinates` (`Lat`/`Lon`), `Magnitude`, `Kedalaman`, `DateTime`, `Potensi` (tsunami), `Wilayah` |
| **Quake Geological Analysis** | `GET /api/v2/earthquake-tsunami/latest` | Bearer | Every **10 min** | `id`, `magnitude`, `latitude`, `longitude`, `berpotensi_tsunami`, `rekomendasi` |
| **Active Landslide Incidents** | `GET /api/v2/ground-movement/latest` | Bearer | Every **15 min** | `laporan.id`, `laporan.judul`, `laporan.local_datetime`, `laporan.deskripsi` |
| **Location Susceptibility** | `GET /api/public/geohazard/my-location?lat={lat}&lng={lng}` | **No-Auth** | **On-demand + Geohash-6 DB Cache (24h TTL)** | `provinsi`, `kab_kota`, `volcano` (`namobj`, `indga`, `remark`), `ground_movement` (`unsur`, `keterangan`), `earthquake` (`kelas`, `namobj`), `tsunami` |
| **WMS Map Overlays** | `GET /api/public/geohazard/map-layer/wms?...` | **No-Auth** | Cached by browser/mobile tile URL | PNG raster layers (`stakeholder_pvmbg:Jabar_Zonasi`, `pmbgi:*`) |

### 3.2 Rate-Limit Protection & Graceful Degradation

1. **Spatial Geohash-6 Caching (`my-location`):**
   - When a mobile client calls `GET /api/v1/geohazard/check?lat=-7.542&lng=110.446`, the backend computes `geohash6 = encode(lat, lng, 6)` (cell size ≈ 1.2 km × 0.6 km).
   - It queries `geohazard_cell_cache WHERE geohash = $1 AND expires_at > NOW()`.
   - **Cache Hit:** Returns cached JSON immediately (0 upstream API calls).
   - **Cache Miss:** Uses an in-memory **single-flight lock map** (`inflightRequests.get(geohash6)`) so 50 devices entering the same cell simultaneously trigger **only 1** upstream request to MAGMA, storing the result for 24 hours.
2. **Circuit Breaker & Backoff:**
   - Each upstream provider (`magma_v2`, `magma_public`, `bmkg`) tracks consecutive failures. On `HTTP 429` or `5xx`, the circuit opens for `5 min → 15 min → 30 min`, logging the outage in `api_sync_logs` and continuing to serve the last valid `hazard_zones` rows from PostgreSQL.
3. **3-Tier Fallback Chain:**
   - `MAGMA Stakeholder v2` (if credentials valid) → `MAGMA Public CAP/Geospatial + BMKG TEWS` → `Mock/Replay Adapter` (always available when `DEMO_MODE=true` or upstream unreachable).
4. **Volcano Radius Determination Precedence:**
   1. **BPBD Admin Manual Override** (`hazard_zones.override_radius_m IS NOT NULL`) — *Highest precedence*.
   2. **Parsed VAR/VEN `rekomendasi` Radius** (optional regex parser extracting phrases like `"radius 5 km"` or `"sejauh 13 km"` when unambiguous, capped within safe bounds 3–20 km).
   3. **System Default by Status:** Level II Waspada = `3,000 m`, Level III Siaga = `5,000 m`, Level IV Awas = `7,000 m`, Active VEN Eruption = `10,000 m`.

---

## 4. Core Data Flows

### 4.1 Ingestion & Snapshot Distribution

```mermaid
sequenceDiagram
    participant Cron as Ingestion Worker
    participant Ext as MAGMA / BMKG / Mock
    participant DB as PostgreSQL + PostGIS
    participant FCM as Firebase Cloud Messaging
    participant Mob as Mobile App (SQLite)

    Cron->>Ext: Poll volcano/list, CAP feed, BMKG autogempa
    Ext-->>Cron: JSON / XML payloads
    Cron->>DB: Upsert hazard_zones & safety_guidelines
    alt New Critical Escalation (Level >= 3, VEN, or Quake M >= 5.0)
        Cron->>FCM: Send silent data push (type: ZONE_SYNC)
        FCM-->>Mob: Wake background sync handler
    end
    Mob->>DB: GET /api/v1/sync/snapshot?since=... (via API)
    DB-->>Mob: Active circles, polygons, guidelines, version
    Mob->>Mob: Persist snapshot in local SQLite (drift)
```

### 4.2 Local Geofence Breach -> Silent-Mode Alarm -> BPBD Dashboard

```mermaid
sequenceDiagram
    participant GPS as Background GPS / Simulator
    participant Geo as Local Geofence Engine
    participant Native as Native Alarm Channel
    participant Outbox as SQLite Outbox
    participant API as Fastify Backend
    participant Web as BPBD Web Dashboard

    GPS->>Geo: New coordinate (lat, lng, accuracy)
    Geo->>Geo: Check local SQLite hazard_zones (Haversine / Polygon)
    Note over Geo: Breach detected (distance <= radius)
    Geo->>Native: Trigger Tier 1 Siren (STREAM_ALARM / Critical Alert)
    Native-->>Geo: Full-screen crimson takeover + siren active
    Geo->>Outbox: Enqueue breach_event (device_id, hazard_id, lat, lng)
    alt Device Online
        Outbox->>API: POST /api/v1/events/breach
        API->>DB: Insert breach_events
        API-->>Web: WebSocket emit "breach:new"
    else Device Offline
        Note over Outbox: Retained in SQLite; auto-retried on reconnect
    end
```

### 4.3 1-Tap SOS & Volunteer Triage Lifecycle

```mermaid
sequenceDiagram
    participant Citizen as Citizen (Mobile)
    participant API as Fastify Backend
    participant DB as PostgreSQL
    participant WS as WebSocket Gateway
    participant Vol as Volunteer (Web Dashboard)

    Citizen->>Citizen: Tap SOS -> 3s cancelable countdown
    Citizen->>API: POST /api/v1/sos (device_id, lat, lng, sos_profile)
    API->>DB: Insert sos_incidents (status: OPEN)
    API-->>Citizen: 201 Created (incident_id)
    API->>WS: Emit "sos:created"
    WS-->>Vol: Pulsing SOS Beacon appears on GIS Map & Queue
    Vol->>API: PATCH /api/v1/incidents/sos/:id (status: ACKNOWLEDGED)
    Vol->>API: PATCH /api/v1/incidents/sos/:id (status: DISPATCHED, note)
    API->>DB: Update sos_incidents
    API-->>WS: Emit "sos:updated"
```

---

## 5. Database Schema (PostgreSQL 16 + PostGIS)

```sql
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Web Dashboard Users (BPBD Admins & Volunteers)
CREATE TABLE users (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email           TEXT UNIQUE NOT NULL,
    password_hash   TEXT NOT NULL,
    full_name       TEXT NOT NULL,
    role            TEXT NOT NULL CHECK (role IN ('BPBD_ADMIN', 'VOLUNTEER')),
    agency_name     TEXT NOT NULL DEFAULT 'BPBD',
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Unified Active & Cached Hazard Zones (Volcanoes, Quakes, Landslides, Custom BPBD)
CREATE TABLE hazard_zones (
    id                  TEXT PRIMARY KEY, -- e.g. 'volcano:MERAPI', 'bmkg:20261212...', 'custom:uuid'
    source              TEXT NOT NULL CHECK (source IN ('MAGMA_V2', 'MAGMA_CAP', 'BMKG', 'BPBD_CUSTOM', 'DEMO_MOCK')),
    hazard_type         TEXT NOT NULL CHECK (hazard_type IN ('VOLCANO', 'VOLCANO_VEN', 'EARTHQUAKE', 'LANDSLIDE', 'CUSTOM')),
    name                TEXT NOT NULL,
    alert_level         INT NOT NULL DEFAULT 1, -- Volcano 1-4; Quake magnitude*10 or severity mapping
    alert_tier          TEXT NOT NULL CHECK (alert_tier IN ('CRITICAL', 'ADVISORY', 'NONE')),
    center_point        GEOGRAPHY(POINT, 4326) NOT NULL,
    default_radius_m    INT NOT NULL DEFAULT 0,
    override_radius_m   INT NULL, -- Set by BPBD_ADMIN; takes precedence over default_radius_m
    custom_polygon      GEOGRAPHY(POLYGON, 4326) NULL, -- Optional custom BPBD polygon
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

CREATE INDEX idx_hazard_zones_center ON hazard_zones USING GIST (center_point);
CREATE INDEX idx_hazard_zones_polygon ON hazard_zones USING GIST (custom_polygon);
CREATE INDEX idx_hazard_zones_active ON hazard_zones (is_active, alert_tier);

-- 3. Spatial Cache for MAGMA /api/public/geohazard/my-location (Rate-Limit Protection)
CREATE TABLE geohazard_cell_cache (
    geohash6        VARCHAR(6) PRIMARY KEY,
    center_lat      DOUBLE PRECISION NOT NULL,
    center_lng      DOUBLE PRECISION NOT NULL,
    provinsi        TEXT,
    kab_kota        TEXT,
    landslide_level TEXT, -- 'Tinggi', 'Menengah', 'Rendah', or NULL
    earthquake_mmi  TEXT,
    raw_payload     JSONB NOT NULL,
    fetched_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at      TIMESTAMPTZ NOT NULL
);

CREATE INDEX idx_geohazard_cache_exp ON geohazard_cell_cache (expires_at);

-- 4. Official Badan Geologi Static & Synced Safety Guidelines
CREATE TABLE safety_guidelines (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    hazard_type     TEXT NOT NULL CHECK (hazard_type IN ('VOLCANO', 'EARTHQUAKE', 'TSUNAMI', 'LANDSLIDE', 'CUSTOM')),
    title_id        TEXT NOT NULL,
    title_en        TEXT NOT NULL,
    dos_id          JSONB NOT NULL, -- Array of short bullet strings
    donts_id        JSONB NOT NULL,
    dos_en          JSONB NOT NULL,
    donts_en        JSONB NOT NULL,
    source_label    TEXT NOT NULL DEFAULT 'Badan Geologi (PVMBG) / BMKG',
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Mobile Device FCM Registration (Anonymous device_id)
CREATE TABLE device_tokens (
    device_id       UUID PRIMARY KEY,
    fcm_token       TEXT NOT NULL,
    platform        TEXT NOT NULL CHECK (platform IN ('android', 'ios')),
    last_province   TEXT NULL,
    locale          VARCHAR(5) NOT NULL DEFAULT 'id',
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Geofence Breach Events (Sent ONLY on zone entry, never continuous tracking)
CREATE TABLE breach_events (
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

CREATE INDEX idx_breach_events_loc ON breach_events USING GIST (location);
CREATE INDEX idx_breach_events_time ON breach_events (received_at DESC);

-- 7. 1-Tap SOS Distress Incidents
CREATE TABLE sos_incidents (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    device_id       UUID NOT NULL,
    hazard_zone_id  TEXT NULL REFERENCES hazard_zones(id) ON DELETE SET NULL,
    location        GEOGRAPHY(POINT, 4326) NOT NULL,
    accuracy_m      REAL NULL,
    battery_pct     INT NULL,
    sos_profile     JSONB NULL, -- Optional { name, phone, blood_type, medical_note, emergency_contact }
    status          TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'ACKNOWLEDGED', 'DISPATCHED', 'RESOLVED')),
    assigned_to     UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    volunteer_notes TEXT NOT NULL DEFAULT '',
    is_simulated    BOOLEAN NOT NULL DEFAULT FALSE,
    triggered_at    TIMESTAMPTZ NOT NULL,
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_sos_status_time ON sos_incidents (status, triggered_at DESC);
CREATE INDEX idx_sos_loc ON sos_incidents USING GIST (location);

-- 8. BPBD Manual Broadcasts
CREATE TABLE broadcast_alerts (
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
CREATE TABLE api_sync_logs (
    id              BIGSERIAL PRIMARY KEY,
    provider        TEXT NOT NULL, -- 'MAGMA_V2', 'MAGMA_CAP', 'MAGMA_MYLOC', 'BMKG'
    status          TEXT NOT NULL CHECK (status IN ('SUCCESS', 'RATE_LIMITED', 'ERROR', 'MOCK_FALLBACK')),
    http_code       INT NULL,
    records_synced  INT NOT NULL DEFAULT 0,
    error_message   TEXT NULL,
    synced_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

---

## 6. REST API & WebSocket Specification

### 6.1 Mobile Public Endpoints (No Login Required; Protected by Rate Limiter & Schema Validation)

| Method & Path | Purpose | Key Request / Query | Response Summary |
| :--- | :--- | :--- | :--- |
| `GET /api/v1/sync/snapshot` | Download active hazard zones & SOPs for local SQLite | `?since=ISO8601` | `{ version, generated_at, zones: [...], guidelines: [...] }` (effective radius = `COALESCE(override_radius_m, default_radius_m)`) |
| `GET /api/v1/geohazard/check` | Geohash-6 cached susceptibility check (landslide/KRB) | `?lat=-7.542&lng=110.446` | `{ geohash6, cache_hit, provinsi, kab_kota, landslide_level, volcano_krb, earthquake_mmi }` |
| `POST /api/v1/devices/register` | Register/refresh FCM push token | `{ device_id, fcm_token, platform, locale, last_province }` | `200 OK` |
| `POST /api/v1/events/breach` | Report geofence entry (or flush offline batch) | `{ events: [{ device_id, hazard_zone_id, alert_tier, lat, lng, accuracy_m, is_simulated, occurred_at }] }` | `201 Created` + triggers WS `breach:new` |
| `POST /api/v1/sos` | Submit 1-tap SOS distress beacon | `{ device_id, lat, lng, accuracy_m, battery_pct, hazard_zone_id?, sos_profile?, is_simulated, triggered_at }` | `201 Created { incident_id, status: "OPEN" }` + triggers WS `sos:created` |

### 6.2 BPBD & Volunteer Web Endpoints (Bearer JWT Required)

| Method & Path | Allowed Roles | Purpose |
| :--- | :--- | :--- |
| `POST /api/v1/auth/login` | Public | Returns `{ access_token, user: { id, email, full_name, role } }` |
| `GET /api/v1/admin/overview` | `BPBD_ADMIN`, `VOLUNTEER` | KPI counts, active zones, latest `api_sync_logs` health status |
| `GET /api/v1/admin/zones` | `BPBD_ADMIN`, `VOLUNTEER` | List all active/inactive hazard zones as GeoJSON FeatureCollection |
| `PATCH /api/v1/admin/zones/:id` | `BPBD_ADMIN` | Override radius (`override_radius_m`), tier (`alert_tier`), active flag, or instructions; triggers FCM `ZONE_SYNC` + WS `zone:updated` |
| `POST /api/v1/admin/zones` | `BPBD_ADMIN` | Create custom circle or GeoJSON polygon danger zone; triggers FCM `ZONE_SYNC` + WS `zone:updated` |
| `DELETE /api/v1/admin/zones/:id` | `BPBD_ADMIN` | Deactivate/delete custom BPBD danger zone |
| `POST /api/v1/admin/broadcasts` | `BPBD_ADMIN` | Send manual Critical or Advisory FCM + WebSocket alert |
| `GET /api/v1/incidents/breaches` | `BPBD_ADMIN`, `VOLUNTEER` | Paginated/recent breach events (`?limit=50&tier=CRITICAL`) |
| `GET /api/v1/incidents/sos` | `BPBD_ADMIN`, `VOLUNTEER` | List SOS incidents (`?status=OPEN,ACKNOWLEDGED,DISPATCHED`) |
| `PATCH /api/v1/incidents/sos/:id` | `BPBD_ADMIN`, `VOLUNTEER` | Update `status` (`ACKNOWLEDGED`/`DISPATCHED`/`RESOLVED`), `assigned_to`, `volunteer_notes`; emits WS `sos:updated` |
| `POST /api/v1/admin/demo/scenario` | `BPBD_ADMIN` | Trigger synthetic demo scenarios (`MERAPI_AWAS`, `SEMERU_VEN`, `YOGYA_QUAKE_M62`, `RESET`) |

### 6.3 WebSocket Event Contracts (Socket.IO)

- `breach:new` → `{ id, hazard_zone_id, hazard_name, alert_tier, lat, lng, is_simulated, occurred_at }`
- `sos:created` → `{ id, device_id, hazard_zone_id, lat, lng, battery_pct, sos_profile, status, is_simulated, triggered_at }`
- `sos:updated` → `{ id, status, assigned_to_name, volunteer_notes, updated_at }`
- `zone:updated` → `{ action: "UPSERT" | "DELETE", zone: { ... } }`
- `broadcast:sent` → `{ id, title_id, title_en, alert_tier, sent_at }`

---

## 7. Mobile On-Device Architecture (Flutter)

### 7.1 Background GPS & Geofencing State Machine

```mermaid
stateDiagram-v2
    [*] --> Safe_Far : "Nearest hazard > 20 km"
    Safe_Far --> Approaching : "Distance <= 20 km (Balanced 200m / 60s)"
    Approaching --> Safe_Far : "Distance > 20.5 km"
    Approaching --> Inside_Adjacent : "Distance <= 5 km or inside polygon (High 30m / 15s)"
    Inside_Adjacent --> Approaching : "Distance > 5.2 km"
    Inside_Adjacent --> Tier2_Advisory : "Enter Level II / High Landslide"
    Inside_Adjacent --> Tier1_Critical : "Enter Level III/IV / VEN / Quake M>=5 / BPBD Critical"
    Tier2_Advisory --> Tier1_Critical : "Escalate or enter overlapping Critical Zone"
    Tier1_Critical --> Inside_Adjacent : "Distance > radius + 150m hysteresis"
    Tier2_Advisory --> Inside_Adjacent : "Distance > radius + 150m hysteresis"
```

- **Adaptive Location Provider Abstraction:**
  - `LocationProvider` interface exposes `Stream<GeoPoint> positionStream` and `Future<void> setPowerProfile(PowerProfile)`.
  - `RealGpsLocationProvider` wraps `geolocator` inside `flutter_background_service`.
  - `MockGpsLocationProvider` injects simulated coordinates from the **Demo Simulator Drawer** into the exact same `GeofenceEvaluator`, ensuring demos exercise the real offline evaluation, hysteresis, native alarm, and breach reporting code paths.

### 7.2 Silent-Mode Bypass Implementation Blueprint

Because standard Flutter notification plugins cannot reliably override hardware silent switches on both platforms without explicit native configuration, `GEOFENCE-ALERT` implements a lightweight Kotlin/Swift `MethodChannel` (`com.geofencealert/alarm`):

#### Android Implementation (`AlarmBridge.kt`)
1. **Manifest Permissions:**
   - `ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION`, `ACCESS_BACKGROUND_LOCATION`
   - `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_LOCATION`
   - `USE_FULL_SCREEN_INTENT`, `WAKE_LOCK`, `VIBRATE`, `RECEIVE_BOOT_COMPLETED`, `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`
2. **Audio Routing Override:**
   - Plays bundled `res/raw/siren_critical.ogg` via `MediaPlayer` configured with `AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()`.
   - Uses `AudioManager` to store the user's original `STREAM_ALARM` volume, temporarily raises `STREAM_ALARM` to 90% max (ignoring ringer mute/DND), loops the siren, and restores volume upon Slide-to-Silence.
3. **Lock-Screen Wakeup:**
   - Posts a high-priority notification on channel `critical_hazard_alarm` (`IMPORTANCE_MAX`, `bypassDnd = true`) attached to a `PendingIntent` with `setFullScreenIntent(...)` and `Activity` flags `showWhenLocked = true`, `turnScreenOn = true`.

#### iOS Implementation (`AlarmBridge.swift`)
1. **Background Capabilities (`Info.plist`):**
   - `UIBackgroundModes`: `location`, `audio`, `remote-notification`.
   - `NSLocationAlwaysAndWhenInUseUsageDescription` & `NSLocationWhenInUseUsageDescription`.
2. **Production Critical Alerts Path:**
   - Requests `UNAuthorizationOptions([.alert, .sound, .badge, .criticalAlert])` using entitlement `com.apple.developer.usernotifications.critical-alerts`.
   - Fires `UNNotificationSound.defaultCriticalSound(withAudioVolume: 1.0)` which bypasses the iOS hardware mute switch and Focus/DND modes.
3. **Hackathon / Prototype Fallback (When Apple Restricted Entitlement is Pending):**
   - Because Apple requires manual approval for `critical-alerts` on App Store provisioning profiles, unapproved prototype/TestFlight builds automatically fall back to:
     - `UNNotificationInterruptionLevel.timeSensitive` (`UIBackgroundModes` + Time-Sensitive entitlement), AND
     - Configuring `AVAudioSession.sharedInstance().setCategory(.playback, options: [.duckOthers])` when the app is active or woken in background location mode so the alarm audio still bypasses the iOS silent switch cleanly during live demonstrations.

### 7.3 Local SQLite (`drift`) Tables
- `local_hazard_zones`: Mirror of backend `hazard_zones` snapshot for offline Haversine/polygon math.
- `local_guidelines`: Bundled + synced `safety_guidelines` in `id` and `en`.
- `local_breach_state`: Tracks `hazard_zone_id`, `entered_at`, `silenced_until`, `last_alert_level` (enforces 150 m hysteresis and 15-min cooldowns across app restarts).
- `outbox_queue`: Pending `breach_events` and `sos_incidents` payloads (`id`, `endpoint`, `payload_json`, `retry_count`, `created_at`) flushed automatically whenever `connectivity_plus` detects online state.

---

## 8. Security, Privacy & Deployment Topology

### 8.1 Security & Privacy Controls
- **Zero PII in Routine Operation:** Citizen mobile devices use a locally generated `UUIDv4` (`device_id`). No location history is stored on the server when the user is outside danger zones.
- **Explicit Consent for SOS PII:** Optional SOS profile details are stored only in encrypted local storage on-device and transmitted exclusively when the user confirms a 1-tap SOS beacon.
- **Dashboard RBAC:** Passwords hashed with `argon2id` / `bcrypt`; JWT tokens carry `{ sub, role }` enforced by Fastify `preHandler` guards (`requireRole('BPBD_ADMIN')`).
- **Transport:** HTTPS/TLS termination at reverse proxy (Caddy/Nginx) for all REST, WebSocket (`wss://`), and WMS requests.

### 8.2 Hackathon Docker Compose Topology

For rapid local or single-VPS deployment, `docker-compose.yml` provisions 3 containers:
1. `postgres`: `postgis/postgis:16-3.4` (persisted volume + auto-runs SQL migrations and demo seed script).
2. `backend`: Node.js 20 Alpine running Fastify API, `node-cron` MAGMA/BMKG ingestion worker, and Socket.IO gateway on port `4000`.
3. `web`: Next.js 15 production/dev build serving the BPBD & Volunteer Dashboard on port `3000`.
*(The Flutter mobile app connects via local LAN IP or tunnel URL configured in `.env` / BuildConfig).*
