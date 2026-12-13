# External API Integration & Data Usage Specification

**Project:** GEOFENCE-ALERT — Location-Based Automatic Hazard Radius Warning System  
**Document ID:** `API_INTEGRATION.md`  
**Version:** 1.0  
**Last Updated:** December 13, 2026  
**Related Specifications:** [PRD.md](./PRD.md) · [ARCHITECTURE.md](./ARCHITECTURE.md) · [EXECUTION.md](./EXECUTION.md)

---

## 1. Document Purpose & Integration Overview

This document specifies the external geohazard data sources consumed by **GEOFENCE-ALERT**, the exact endpoints and payload fields extracted from each provider, how upstream responses are normalized into spatial geofence zones, and the rate-limit protection controls enforced by the backend ingestion layer.

### Centralized Proxy Architecture
**GEOFENCE-ALERT** strictly enforces a **backend-mediated proxy architecture** for all structured hazard telemetry:
- **Mobile clients never query MAGMA Open API v2, MAGMA `my-location`, MAGMA CAP feeds, or BMKG TEWS directly.**
- The Node.js / Fastify backend ([`backend/src/ingestion/`](./backend/src/ingestion/)) polls, normalizes, and caches upstream data into PostgreSQL + PostGIS (or `MemoryStore` when `USE_MEMORY_DB=true`), distributing compact hazard snapshots to mobile devices and GeoJSON/WebSocket streams to the BPBD Web Dashboard.
- Only **OGC WMS map tile overlays** (`GET /api/public/geohazard/map-layer/wms`) are requested as standard raster map tiles by the map renderers (`flutter_map` and `leaflet`) when the user explicitly enables the WMS layer toggle.

---

## 2. External Data Providers & Base URLs

| Provider | Authority | Base URL | Authentication | Role in System |
| :--- | :--- | :--- | :--- | :--- |
| **MAGMA Open API v2** | Pusat Vulkanologi dan Mitigasi Bencana Geologi (PVMBG / Badan Geologi, Kementerian ESDM) | `https://vsi.esdm.go.id/data` | Stakeholder Bearer JWT (`app_id` + `secret_key`) | Primary source for active volcano status, coordinates, PVMBG safety recommendations (`VAR`), eruption notices (`VEN`), geological quake analyses, and active ground-movement reports |
| **MAGMA Public Geospatial & CAP API** | PVMBG / Badan Geologi | `https://vsi.esdm.go.id/data` | Unauthenticated (Public) | Location-specific susceptibility lookups (`my-location`), OASIS CAP 1.2 XML eruption fallback feeds, and GeoServer WMS hazard zone tiles |
| **BMKG TEWS Public JSON API** | Badan Meteorologi, Klimatologi, dan Geofisika (BMKG) | `https://data.bmkg.go.id/DataMKG/TEWS` | Unauthenticated (Public) | Near real-time tectonic earthquake epicenters, magnitudes, depths, and tsunami potential |
| **Mock / Replay Scenario Adapter** | Internal (`backend/src/ingestion/mockAdapter.ts`) | N/A (In-process) | None | Deterministic offline/hackathon demo fixtures (`DEMO_MODE=true`) and fallback when upstream providers are unreachable or rate-limited |

---

## 3. External API Endpoint Inventory & Field Mapping

Out of the full MAGMA Open API v2 specification, **GEOFENCE-ALERT** selectively consumes **10 core endpoints** directly required for geospatial hazard radius evaluation, emergency alerting, and official safety guidance.

### 3.1 MAGMA Open API v2 (Authenticated — Backend Ingestion Only)

Implemented in [`backend/src/ingestion/magmaV2Client.ts`](./backend/src/ingestion/magmaV2Client.ts):

| Endpoint | Method | Polling Cadence | Extracted Fields | Usage in GEOFENCE-ALERT |
| :--- | :--- | :--- | :--- | :--- |
| `/api/login/stakeholder` | `POST` | Cached until token expiry | `token`, `expired_at` | Obtains a Bearer JWT using `MAGMA_APP_ID` and `MAGMA_SECRET_KEY` query parameters; cached in memory to avoid redundant login calls. |
| `/api/v2/volcano/list` | `GET` | Every 15 min | `ga_code`, `ga_nama_gapi`, `ga_lat_gapi`, `ga_lon_gapi`, `ga_status` (1–4), `ga_kab_gapi`, `ga_prov_gapi` | Populates circular volcanic geofence centers (`VOLCANO`). Filters active monitoring to volcanoes with `ga_status >= 2` (*Waspada*, *Siaga*, *Awas*). |
| `/api/v2/volcano/var` | `GET` | Every 15 min | `gunung_api.code`, `laporan_terakhir.rekomendasi`, `laporan_terakhir.visual.deskripsi` | Enriches each volcano zone with official PVMBG evacuation recommendations (`rekomendasi`) and extracts explicit exclusion radii (3–20 km) via `extractRadiusMeters()`. |
| `/api/v2/volcano/ven/latest` | `GET` | Every 15 min | `id`, `code_ga`, `nama_gunung_api`, `latitude`, `longitude`, `iso_datetime`, `tingkat_aktivitas`, `rekomendasi`, `deskripsi.visual` | Detects active volcanic eruptions (`VOLCANO_VEN`) occurring within a **6-hour active window**, elevating the area to a **Tier 1 Critical** zone (default 10 km radius). |
| `/api/v2/earthquake-tsunami/latest` | `GET` | Every 15 min | `id`, `judul`, `magnitude`, `kedalaman`, `latitude`, `longitude`, `kota_terdekat`, `berpotensi_tsunami`, `date`, `deskripsi`, `rekomendasi` | Ingests PVMBG post-earthquake geological analyses (`M >= 5.0` within 24 hours) and attaches official Badan Geologi structural/landslide guidance. |
| `/api/v2/ground-movement/latest` | `GET` | Every 15 min | `laporan.id`, `laporan.judul`, `laporan.iso_datetime`, `laporan.deskripsi`, `laporan.rekomendasi` | Parses Indonesian coordinate strings (`LU`/`LS`, `BT`/`BB`) via `parseIndonesianCoords()`. Reports published within **7 days** create a **Tier 1 Critical** landslide zone (`5 km` radius). |

### 3.2 MAGMA Public API (Unauthenticated)

Implemented in [`backend/src/ingestion/magmaPublicClient.ts`](./backend/src/ingestion/magmaPublicClient.ts), [`web/src/components/HazardMap.tsx`](./web/src/components/HazardMap.tsx), and [`mobile/lib/features/map_home/map_home_screen.dart`](./mobile/lib/features/map_home/map_home_screen.dart):

| Endpoint | Method | Caching / Cadence | Extracted Fields | Usage in GEOFENCE-ALERT |
| :--- | :--- | :--- | :--- | :--- |
| `/api/public/geohazard/my-location?lat={lat}&lng={lng}` | `GET` | **24-hour Geohash-6 DB cache** + single-flight lock | `provinsi`, `kab_kota`, `ground_movement.unsur` (`Tinggi`/`Menengah`/`Rendah`), `volcano` (`namobj`, `remark`, `indga`), `earthquake.namobj` | Evaluates local landslide susceptibility when mobile clients move `> 500 m`. A value of `ground_movement.unsur == "Tinggi"` triggers a **Tier 2 Advisory** warning. |
| `/api/public/cap/feed` | `GET` | Fallback on `MAGMA_V2` failure/unauth | Atom `<entry>` (`id`, `title`, `summary`, `updated`, `<link href>`) | Discovers active OASIS CAP 1.2 volcanic alerts without stakeholder authentication. |
| `/api/public/cap/ven/:uuid` *(via CAP `<link href>`)* | `GET` | Fallback (top 3 entries) | `<alert><identifier>`, `<sent>`, `<info>` (`headline`, `description`, `instruction`), `<area><circle>` | Parses `lat,lng radiusKm` CAP circles into **Tier 1 Critical** eruption zones (`source: "MAGMA_CAP"`) within a 6-hour active window. |
| `/api/public/geohazard/map-layer/wms` | `GET` | On-demand raster tiles | WMS PNG tiles (`layers=stakeholder_pvmbg:Jabar_Zonasi`, `transparent=true`) | Renders official PVMBG geological hazard zonation overlays on both the Mobile map and the BPBD Web GIS map when toggled by the user. |

### 3.3 BMKG Public TEWS JSON API (Unauthenticated)

Implemented in [`backend/src/ingestion/bmkgClient.ts`](./backend/src/ingestion/bmkgClient.ts):

| Endpoint | Method | Polling Cadence | Extracted Fields | Usage in GEOFENCE-ALERT |
| :--- | :--- | :--- | :--- | :--- |
| `/gempaterkini.json` | `GET` | Every 15 min | `Coordinates` (`lat,lng`), `Magnitude`, `Kedalaman`, `DateTime`, `Wilayah`, `Potensi` | Supplies near real-time seismic epicenters (`M >= 5.0` within 24 hours). Assigns a **50 km** critical radius (`75 km` if `M >= 6.5` or `Potensi` indicates tsunami potential). |

---

## 4. Data Normalization, Radius Precedence & Two-Tier Classification

All ingested hazards from `MAGMA_V2`, `MAGMA_CAP`, `BMKG`, `BPBD_CUSTOM`, and `DEMO_MOCK` are normalized into the unified `hazard_zones` schema ([`backend/src/db/migrations/001_init_postgis.sql`](./backend/src/db/migrations/001_init_postgis.sql)) using PostGIS `GEOGRAPHY(POINT, 4326)` and optional `GEOGRAPHY(POLYGON, 4326)` geometries.

### 4.1 Exclusion Radius Precedence Rules
1. **BPBD Admin Manual Override (`override_radius_m`):** Highest precedence. Set via `PATCH /api/v1/admin/zones/:id`; preserved across automated upstream sync cycles.
2. **PVMBG `rekomendasi` Regex Extraction (`extractRadiusMeters`):** Extracts explicit distance recommendations matching `(?:radius|sejauh)\s+(\d+(?:[.,]\d+)?)\s*km` bounded safely to `3,000 m – 20,000 m`.
3. **System Default by Hazard & Status:**
   - Volcano Level II (*Waspada*): `3,000 m` (**Tier 2 Advisory**)
   - Volcano Level III (*Siaga*): `5,000 m` (**Tier 1 Critical**)
   - Volcano Level IV (*Awas*): `7,000 m` (**Tier 1 Critical**)
   - Active Eruption (`VOLCANO_VEN` / `MAGMA_CAP`, ≤ 6 hours): `10,000 m` (**Tier 1 Critical**)
   - Earthquake (`M >= 5.0`, ≤ 24 hours): `50,000 m`, or `75,000 m` if `M >= 6.5` or `tsunami_potential = true` (**Tier 1 Critical**)
   - Active Ground Movement (`LANDSLIDE`, ≤ 7 days): `5,000 m` (**Tier 1 Critical**)

### 4.2 Two-Tier Alert Mapping
- **Tier 1 (`CRITICAL`):** Triggers silent-mode-bypassing sirens (`STREAM_ALARM` on Android; Critical Alerts / `.timeSensitive` on iOS) and full-screen crimson emergency takeover on mobile.
- **Tier 2 (`ADVISORY`):** Displays high-priority amber notification/banner while respecting device silent mode to prevent alarm fatigue.
- **Boundary Stability:** Mobile evaluation applies a **150 m exit hysteresis buffer** and a **15-minute silence cooldown** (immediately overridden if hazard level escalates).

---

## 5. Rate-Limit Governance, Token Management & Fallback Architecture

To protect upstream government APIs from request spikes and hourly credential throttling, **GEOFENCE-ALERT** implements four defensive layers:

1. **Hourly Sliding-Window Quota (`RateLimitAndBreaker`):**
   - Configured via `MAGMA_MAX_CALLS_PER_HOUR` (default: `30` calls/hour across upstream requests). Requests exceeding the rolling 60-minute window are rejected locally before any outbound network call is made.
   - Live quota consumption and open breakers are exposed to BPBD operators via `GET /api/v1/admin/overview` (`quota_status`).
2. **Per-Provider Circuit Breaker:**
   - Consecutive `HTTP 429` or `5xx` responses open the circuit for that provider using exponential backoff (`5 min → 15 min → 30 min`) and record structured audit rows in `api_sync_logs`.
   - *Operational Best Practice (`Retry-After` & Login Cooldown):* Upstream stakeholder logins (`/api/login/stakeholder`) should be limited to at most once per hour (or honored via the HTTP `Retry-After` response header on `429`), and the issued JWT persisted across process restarts until close to its actual `expired_at` timestamp.
3. **Geohash-6 Spatial Caching & Single-Flight Deduplication (`GeohazardCacheService`):**
   - Incoming `GET /api/v1/geohazard/check?lat=&lng=` queries are quantized to **Geohash precision 6** (~1.2 km × 0.6 km cells) and cached in `geohazard_cell_cache` for **24 hours**.
   - Concurrent cache misses for the same `geohash6` cell share one in-flight Promise (`inflight` map), guaranteeing that `N` simultaneous users in the same neighborhood trigger **at most 1** upstream call to MAGMA `my-location`.
4. **Three-Tier Degradation Chain:**
   - `MAGMA Open API v2` (authenticated) → `MAGMA Public CAP 1.2 + BMKG TEWS` (unauthenticated) → `Mock / Replay Adapter` (deterministic fixtures when `DEMO_MODE=true` or offline).

---

## 6. Excluded MAGMA Endpoints & Scoping Rationale

The following endpoints from the MAGMA Open API v2 collection are intentionally **not integrated** to minimize hourly quota consumption and keep the system focused on automated civilian geofencing:

| Excluded Endpoint Group | Reason for Exclusion |
| :--- | :--- |
| **VONA (`/api/v2/volcano/vona*`)** | Aviation ash-cloud advisories intended for air-traffic control and flight routing rather than ground-level citizen evacuation radii. |
| **Visual CCTV & Helicorder (`/api/v2/volcano/visual*`, `/helicorder*`)** | Raw volcanological imagery and seismogram plots; high bandwidth overhead with no deterministic geospatial perimeter data. |
| **Press Releases (`/api/v2/press-release*`)** | Long-form editorial bulletins unsuitable for automated radius computation or concise emergency takeover cards. |
| **Dashboard Statistics & Administrative Areas (`/geohazard-dashboard/*`, `/area/*`)** | Aggregate summary counts and static province/district dropdowns superseded by PostGIS spatial coordinates and Geohash-6 lookups. |
| **Historical Filter Endpoints (`*/filter`)** | Archival search queries not required for active real-time geofence evaluation. |

---

## 7. Internal GEOFENCE-ALERT API Surface Summary

Normalized upstream hazard data is served internally through the following application endpoints:

| Consumer | Endpoint / Channel | Purpose |
| :--- | :--- | :--- |
| **Mobile App** | `GET /api/v1/sync/snapshot?since=...` | Syncs active `hazard_zones` (with `effective_radius_m = COALESCE(override_radius_m, default_radius_m)`) and bilingual Badan Geologi `safety_guidelines` into local storage for offline geofencing. |
| **Mobile App** | `GET /api/v1/geohazard/check?lat=&lng=` | Queries Geohash-6 cached MAGMA `my-location` susceptibility (`landslide_level`, `volcano_krb`, `earthquake_mmi`). |
| **Mobile App** | `POST /api/v1/events/breach` | Submits anonymized danger-zone entry pings (supports offline batch flush) and emits `breach:new` via Socket.IO. |
| **Mobile App** | `POST /api/v1/sos` & `GET /api/v1/sos/:id?device_id=` | Submits 1-tap SOS distress beacons and polls live responder triage status (`OPEN` → `ACKNOWLEDGED` → `DISPATCHED` → `RESOLVED`). |
| **Mobile App** | `POST /api/v1/devices/register` | Registers anonymous `device_id` and FCM token for `ZONE_SYNC` and `MANUAL_BROADCAST` pushes. |
| **Web Dashboard** | `POST /api/v1/auth/login` | Issues JWTs for `BPBD_ADMIN` and `VOLUNTEER` roles. |
| **Web Dashboard** | `GET/POST/PATCH/DELETE /api/v1/admin/zones*` | Serves GeoJSON zones and executes BPBD radius overrides, custom polygon creation, and deactivation (`BPBD_ADMIN` only). |
| **Web Dashboard** | `POST /api/v1/admin/broadcasts` & `/admin/demo/scenario` | Dispatches manual FCM + Socket.IO alerts and injects deterministic hackathon demo scenarios (`BPBD_ADMIN` only). |
| **Web Dashboard** | `GET /api/v1/incidents/*` & `PATCH /api/v1/incidents/sos/:id` | Lists breach/SOS feeds and updates SOS response status + volunteer notes. |

---

## 8. Security, Credential Handling & Operational Verification

- **Credential Isolation:** `MAGMA_APP_ID` and `MAGMA_SECRET_KEY` are stored exclusively in the gitignored root `.env` file and injected only into the backend process ([`backend/src/config/env.ts`](./backend/src/config/env.ts)). They are never bundled into the Flutter mobile binary or the Next.js frontend bundle.
- **Automated Test Isolation:** All unit and integration tests ([`backend/tests/api.test.ts`](./backend/tests/api.test.ts) and [`backend/tests/e2e_demo_flow.test.ts`](./backend/tests/e2e_demo_flow.test.ts)) inject mock HTTP fetchers and `MemoryStore`, consuming **0 live upstream API calls**.
- **Safe One-Shot Live Smoke Verification:** [`scripts/verify-magma-once.mjs`](./scripts/verify-magma-once.mjs) executes strictly two outbound HTTP calls (`POST /api/login/stakeholder` followed by `GET /api/v2/volcano/list`) to validate live MAGMA connectivity without risking credential throttling or leaking secrets to console output.
