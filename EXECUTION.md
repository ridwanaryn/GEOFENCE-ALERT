# Execution Plan & Feature Breakdown: GEOFENCE-ALERT

**Version:** 1.0 (MVP / Hackathon Prototype Roadmap)  
**Date:** December 12, 2026  
**Source Specs:** [PRD.md](file:///Users/ridwan/Developer/GEOFENCE-ALERT/PRD.md) · [ARCHITECTURE.md](file:///Users/ridwan/Developer/GEOFENCE-ALERT/ARCHITECTURE.md) · [DESIGN.md](file:///Users/ridwan/Developer/GEOFENCE-ALERT/DESIGN.md)  
**Repository Strategy:** Single Monorepo (`backend/`, `mobile/`, `web/`)

---

## 1. Execution Philosophy & Phase Dependency Map

To ship an Academic / Hackathon prototype reliably without integration surprises, **GEOFENCE-ALERT** is broken into **8 vertical-slice phases (Phase 0 – Phase 7)**. Each phase has explicit deliverables, links back to its `FR-*` requirement IDs and architectural components, and ends with **measurable pass/fail success criteria**.

Once **Phase 2** (Backend APIs & WebSockets) is complete, **Mobile (Phases 3–5)** and **Web Dashboard (Phase 6)** can be built in parallel by separate developers.

```mermaid
flowchart LR
    P0["Phase 0: Repo & PostGIS Infra"] --> P1["Phase 1: Ingestion, Geohash Cache & Sync API"]
    P1 --> P2["Phase 2: Realtime Events, SOS, FCM & Admin APIs"]
    P2 --> P3["Phase 3: Mobile Foundation, SQLite & Map Home"]
    P3 --> P4["Phase 4: Mobile Geofence Engine & Demo Simulator"]
    P4 --> P5["Phase 5: Silent-Mode Alarm & 1-Tap SOS Outbox"]
    P2 --> P6["Phase 6: BPBD & Volunteer Web GIS Dashboard"]
    P5 --> P7["Phase 7: E2E QA, Edge Cases & Demo Rehearsal"]
    P6 --> P7
```

---

## 2. Phased Implementation Breakdown

### Phase 0: Repository Bootstrap & PostGIS Infrastructure
- **Objective:** Establish the single-repo directory skeleton, local Dockerized PostgreSQL + PostGIS database, SQL schema, and deterministic demo seed data.
- **Linked Specs:** [ARCHITECTURE.md §2 & §5 & §8.2](file:///Users/ridwan/Developer/GEOFENCE-ALERT/ARCHITECTURE.md)
- **Step Breakdown:**
  1. Create monorepo folders: `backend/`, `mobile/`, `web/`, and root `docker-compose.yml` (`postgres`, `backend`, `web`) + `.env.example`.
  2. Write PostgreSQL 16 + PostGIS (`postgis/postgis:16-3.4`) SQL migration defining all **9 tables** and GIST spatial indexes:
     - `users`, `hazard_zones`, `geohazard_cell_cache`, `safety_guidelines`, `device_tokens`, `breach_events`, `sos_incidents`, `broadcast_alerts`, `api_sync_logs`.
  3. Create idempotent database seed script (`backend/src/db/seeds/`):
     - Demo Web accounts: `admin@bpbd.demo` (`BPBD_ADMIN`) and `relawan@bpbd.demo` (`VOLUNTEER`).
     - Bundled bilingual (`id`/`en`) Badan Geologi `safety_guidelines` for `VOLCANO`, `EARTHQUAKE`, `TSUNAMI`, and `LANDSLIDE`.
     - Baseline mock `hazard_zones` fixtures (Merapi Level IV, Semeru Level III + VEN, Majalengka Landslide).
- **Success Criteria (Definition of Done):**
  - [ ] `docker compose up -d postgres` starts healthy with `postgis` and `uuid-ossp` extensions enabled.
  - [ ] Running migrations + seed twice in a row succeeds cleanly with zero duplicate-key errors.
  - [ ] `\dt` in `psql` confirms all 9 tables exist with GIST indexes on `hazard_zones.center_point`, `hazard_zones.custom_polygon`, `breach_events.location`, and `sos_incidents.location`.

---

### Phase 1: Backend Ingestion, Rate-Limit Caching & Mobile Sync API
- **Objective:** Build the rate-limit-safe external API proxy so mobile devices never call MAGMA or BMKG directly.
- **Linked Specs:** `FR-SYS-01` ([PRD.md §4.2](file:///Users/ridwan/Developer/GEOFENCE-ALERT/PRD.md)), [ARCHITECTURE.md §3 & §6.1](file:///Users/ridwan/Developer/GEOFENCE-ALERT/ARCHITECTURE.md)
- **Step Breakdown:**
  1. Implement `magmaV2Client.ts`: token acquisition via `POST /api/login/stakeholder?app_id=...&secret_key=...` (cached until `expired_at - 1d`) and fetchers for `/api/v2/volcano/list`, `/api/v2/volcano/var`, `/api/v2/volcano/ven/latest`, `/api/v2/earthquake-tsunami/latest`, and `/api/v2/ground-movement/latest`.
  2. Implement `magmaPublicClient.ts` (no-auth): `/api/public/cap/feed` XML parser and `/api/public/geohazard/my-location?lat=&lng=` client.
  3. Implement `bmkgClient.ts` (no-auth): `autogempa.json` & `gempaterkini.json` parsers normalizing `Coordinates`, `Magnitude`, `Kedalaman`, `DateTime`, and `Potensi`.
  4. Implement `mockAdapter.ts` (serves deterministic JSON modeled on MAGMA Open API v2 when `DEMO_MODE=true` or upstream fails) and `radiusExtractor.ts` (parses unambiguous radii from VAR/VEN `rekomendasi` with 3–20 km safety bounds).
  5. Implement `scheduler.ts` (`node-cron`) with per-provider **circuit breaker** (`5m → 15m → 30m` backoff on `429`/`5xx`), audit logging to `api_sync_logs`, and **3-tier fallback chain** (`MAGMA v2 → Public CAP/Geospatial + BMKG → Mock Adapter`).
  6. Implement **Geohash-6 spatial cache** (`geohazard_cell_cache`, 24-hour TTL + in-memory single-flight lock) powering `GET /api/v1/geohazard/check?lat=&lng=`.
  7. Implement `GET /api/v1/sync/snapshot?since=...` (computing effective radius `COALESCE(override_radius_m, default_radius_m)`) and `POST /api/v1/devices/register`.
- **Success Criteria (Definition of Done):**
  - [ ] `GET /api/v1/sync/snapshot` returns HTTP `200` with normalized active volcanoes, earthquakes, custom zones, and bilingual `guidelines` in `< 200 ms`.
  - [ ] Firing **20 concurrent requests** to `GET /api/v1/geohazard/check?lat=-7.542&lng=110.446` triggers **at most 1** upstream call to MAGMA `my-location`, and subsequent calls return `cache_hit: true`.
  - [ ] Simulating upstream `HTTP 429` or network failure trips the circuit breaker, writes a `RATE_LIMITED` / `MOCK_FALLBACK` row to `api_sync_logs`, and keeps `GET /api/v1/sync/snapshot` returning `200 OK` without crashing.

---

### Phase 2: Backend Realtime Events, SOS, FCM & BPBD Admin APIs
- **Objective:** Enable mobile breach/SOS ingestion, role-based BPBD/Volunteer APIs, FCM push triggers, and Socket.IO command-center updates.
- **Linked Specs:** `FR-SYS-02`, `FR-WEB-01`, `FR-WEB-03`, `FR-WEB-04`, `FR-WEB-05` ([PRD.md](file:///Users/ridwan/Developer/GEOFENCE-ALERT/PRD.md)), [ARCHITECTURE.md §4 & §6](file:///Users/ridwan/Developer/GEOFENCE-ALERT/ARCHITECTURE.md)
- **Step Breakdown:**
  1. Implement `POST /api/v1/auth/login` (bcrypt/argon2id verification + signed JWT) and Fastify RBAC guard `requireRole(...)`.
  2. Implement mobile telemetry & emergency endpoints:
     - `POST /api/v1/events/breach` (supports single or batch offline-flushed array) → inserts into `breach_events` → emits Socket.IO `breach:new`.
     - `POST /api/v1/sos` → inserts `sos_incidents` with `status: 'OPEN'` → emits Socket.IO `sos:created`.
  3. Implement BPBD & Volunteer endpoints:
     - `GET /api/v1/admin/overview` (KPI aggregates + latest `api_sync_logs`).
     - `GET /api/v1/admin/zones` (GeoJSON FeatureCollection).
     - `PATCH /api/v1/admin/zones/:id`, `POST /api/v1/admin/zones`, `DELETE /api/v1/admin/zones/:id` (`BPBD_ADMIN` only) → emits `zone:updated` + dispatches FCM silent `ZONE_SYNC`.
     - `POST /api/v1/admin/broadcasts` (`BPBD_ADMIN` only) → inserts `broadcast_alerts` → sends FCM `MANUAL_BROADCAST` + emits `broadcast:sent`.
     - `GET /api/v1/incidents/breaches` and `GET /api/v1/incidents/sos` + `PATCH /api/v1/incidents/sos/:id` (`OPEN → ACKNOWLEDGED → DISPATCHED → RESOLVED` with `volunteer_notes`) → emits `sos:updated`.
     - `POST /api/v1/admin/demo/scenario` (`MERAPI_AWAS`, `SEMERU_VEN`, `YOGYA_QUAKE_M62`, `RESET`).
  4. Wire `fcmService.ts` using `firebase-admin` (with safe no-op log fallback if Firebase service account JSON is omitted during local offline dev).
- **Success Criteria (Definition of Done):**
  - [ ] `VOLUNTEER` JWT receives `403 Forbidden` on `PATCH /api/v1/admin/zones/:id`, `POST /api/v1/admin/broadcasts`, and `POST /api/v1/admin/demo/scenario`, while succeeding on `PATCH /api/v1/incidents/sos/:id`.
  - [ ] `BPBD_ADMIN` overriding Merapi's radius to `9000` m immediately reflects `9000` in `GET /api/v1/sync/snapshot` and emits `zone:updated` over Socket.IO.
  - [ ] `POST /api/v1/sos` returns `201 Created` and delivers `sos:created` to a connected Socket.IO test client in `< 1 second`.

---

### Phase 3: Mobile Foundation — Onboarding, Offline SQLite & Map-First Home
- **Objective:** Build the zero-login Flutter app shell with bilingual `id`/`en` support, local SQLite cache, Onboarding Permission Wizard, Map Home, and Badan Geologi Guidelines.
- **Linked Specs:** `FR-MOB-01`, `FR-MOB-05` ([PRD.md §4.1](file:///Users/ridwan/Developer/GEOFENCE-ALERT/PRD.md)), [ARCHITECTURE.md §7.3](file:///Users/ridwan/Developer/GEOFENCE-ALERT/ARCHITECTURE.md), [DESIGN.md §2 & §3.1–3.4](file:///Users/ridwan/Developer/GEOFENCE-ALERT/DESIGN.md)
- **Step Breakdown:**
  1. Initialize Flutter project in `mobile/` with design tokens (`Plus Jakarta Sans`, `JetBrains Mono`, semantic hazard hex colors) and localization files (`app_id.arb`, `app_en.arb`) with Bahasa Indonesia default + runtime toggle.
  2. Generate and persist anonymous `UUIDv4` `device_id` on first launch; register FCM token via `POST /api/v1/devices/register`.
  3. Set up `drift` local SQLite DB (`local_hazard_zones`, `local_guidelines`, `local_breach_state`, `outbox_queue`) pre-seeded with bundled offline Badan Geologi SOPs and synced via `GET /api/v1/sync/snapshot`.
  4. Build 3-step **Onboarding & Permission Wizard** (Privacy & Language → Background Location `Always Allow` → Alarm/DND/Battery Optimization + **"Test Alarm Sound"** stub button wired to Phase 5).
  5. Build **Map-First Home Screen** (`flutter_map` with OSM/Carto tiles, MAGMA GeoServer WMS overlay toggle, color-coded hazard rings, floating `AMAN / SAFE` pill, draggable bottom sheet of nearest hazards, and `Mode Offline` indicator).
  6. Build **Official Badan Geologi Safety Guidelines Screen** (4 hazard category tabs, live PVMBG `rekomendasi` card + Do's/Don'ts cards + official attribution badge).
- **Success Criteria (Definition of Done):**
  - [ ] First launch completes Onboarding with **zero login/signup screens** and persists an anonymous `device_id`.
  - [ ] Switching language between `ID` and `EN` updates all UI labels, status badges, and offline SOP cards immediately.
  - [ ] Putting the phone in **Airplane Mode** after initial sync still displays cached hazard circles, nearest-hazard distances, and full Badan Geologi safety guidelines with `"Mode Offline · Geofence Lokal Aktif"` visible.

---

### Phase 4: Mobile Geofencing Engine & Built-in Demo GPS Simulator
- **Objective:** Implement the offline-capable background geofencing math, 150 m hysteresis, Two-Tier alert evaluator, and the Demo GPS Simulator drawer.
- **Linked Specs:** `FR-MOB-02`, `FR-MOB-03`, `FR-MOB-07` ([PRD.md §4.1](file:///Users/ridwan/Developer/GEOFENCE-ALERT/PRD.md)), [ARCHITECTURE.md §7.1](file:///Users/ridwan/Developer/GEOFENCE-ALERT/ARCHITECTURE.md), [DESIGN.md §3.6](file:///Users/ridwan/Developer/GEOFENCE-ALERT/DESIGN.md)
- **Step Breakdown:**
  1. Create `LocationProvider` interface supporting `RealGpsLocationProvider` (`geolocator` + `flutter_background_service` adaptive tiers: `>20 km` 1,000 m/5m, `5–20 km` 200 m/60s, `<5 km` 30 m/15s) and `MockGpsLocationProvider`.
  2. Implement `GeofenceEvaluator`:
     - Haversine distance for circular radii (`VOLCANO`, `VOLCANO_VEN`, `EARTHQUAKE`, circular `CUSTOM`).
     - Ray-casting point-in-polygon for custom BPBD polygons.
     - **150 m hysteresis buffer** (`local_breach_state`) so exit requires `distance > radius + 150 m`.
     - **Two-Tier Alert Matrix** evaluator: resolves overlapping hazards by picking highest tier (`CRITICAL > ADVISORY`), tracks per-event cooldowns (`15 min` audio silence cooldown, immediately overridden on status escalation or new `VEN` ID).
  3. Build **Demo GPS Simulator Drawer** in Mobile Settings (`Gunakan Lokasi Simulasi` toggle, 5 preset teleport buttons: *Merapi 3.2 km Level IV*, *Semeru VEN*, *Quake M 6.2*, *Majalengka Landslide*, *Safe Zone Reset*, plus custom `lat/lng` & tap-on-map teleport).
  4. Enqueue breach events into `outbox_queue` and POST to `/api/v1/events/breach` when online.
- **Success Criteria (Definition of Done):**
  - [ ] Flutter unit tests pass for: Haversine accuracy, polygon containment, 150 m hysteresis (e.g., 5.0 km radius triggers at 4.99 km, stays active at 5.10 km, clears at 5.16 km), and overlapping zones (Tier 1 overrides Tier 2).
  - [ ] With Airplane Mode ON, tapping **"Teleport: Merapi (3.2 km)"** in Demo Simulator detects the breach in **≤ 2 seconds**.
  - [ ] With Internet ON, teleporting into a danger zone records a row in backend `breach_events` while safe-zone coordinates send **zero** location pings to the backend.

---

### Phase 5: Mobile Silent-Mode Bypass Alarm & 1-Tap SOS Outbox
- **Objective:** Implement native Android/iOS silent-mode-bypassing sirens, the crimson Full-Screen Critical Takeover, Tier 2 Advisory banner, and offline-resilient 1-tap SOS.
- **Linked Specs:** `FR-MOB-04`, `FR-MOB-06` ([PRD.md §4.1](file:///Users/ridwan/Developer/GEOFENCE-ALERT/PRD.md)), [ARCHITECTURE.md §7.2](file:///Users/ridwan/Developer/GEOFENCE-ALERT/ARCHITECTURE.md), [DESIGN.md §3.3 & §3.5](file:///Users/ridwan/Developer/GEOFENCE-ALERT/DESIGN.md)
- **Step Breakdown:**
  1. Implement Android `AlarmBridge.kt`:
     - MethodChannel (`com.geofencealert/alarm`) playing bundled `siren_critical.ogg` on `AudioAttributes.USAGE_ALARM` (`STREAM_ALARM`), saving/raising/restoring alarm volume, triggering vibration, and launching `FullScreenIntent` activity (`showWhenLocked = true`, `turnScreenOn = true`) on channel `critical_hazard_alarm` (`bypassDnd = true`).
  2. Implement iOS `AlarmBridge.swift`:
     - Supports `UNAuthorizationOptions.criticalAlert` + `UNNotificationSound.defaultCriticalSound(withAudioVolume: 1.0)` when entitlement is present, AND automatic fallback to `.timeSensitive` + foreground `AVAudioSession` `.playback` category for hackathon/dev builds without Apple's restricted entitlement.
  3. Wire Onboarding **"Test Alarm Sound"** button to `AlarmBridge`.
  4. Build **Full-Screen Critical Alarm Takeover** (`#7F1D1D` → `#DC2626`, WCAG AAA text, ≥ 56 dp CTAs, live distance in `JetBrains Mono`, **Slide-to-Silence** slider that enforces 15-min audio cooldown + locks a non-dismissible red top banner) and **Tier 2 Amber Advisory Banner** (respects silent mode).
  5. Build **Optional SOS Profile Form** (stored locally only) and **1-Tap SOS Flow**: 3-second cancelable countdown → `POST /api/v1/sos` (or persist to SQLite `outbox_queue` with auto-flush on reconnect + `"Kirim via SMS Darurat"` fallback button).
- **Success Criteria (Definition of Done):**
  - [ ] On a **physical Android/iOS device set to Silent/DND**, tapping "Test Alarm Sound" or teleporting into Merapi plays the siren audibly and wakes the lock screen (Android Full-Screen Intent).
  - [ ] Triggering a **Tier 2 Advisory** (Level II Waspada or static High Landslide) displays the amber banner and notification **without** overriding silent mode.
  - [ ] Sliding to silence stops the siren for 15 minutes while keeping the persistent red top banner; escalating Merapi or triggering a new VEN event immediately re-triggers audio.
  - [ ] Pressing **1-Tap SOS** in Airplane Mode shows `"Tersimpan Offline"` and automatically delivers the SOS incident to PostgreSQL (`status: OPEN`) within 5 seconds of turning Wi-Fi/cellular back on.

---

### Phase 6: BPBD & Volunteer Web Command-Center Dashboard
- **Objective:** Deliver the dark GIS web console for BPBD Admins and Volunteers with live WebSocket updates, MAGMA WMS overlays, zone overrides, custom polygons, broadcasts, and SOS triage.
- **Linked Specs:** `FR-WEB-01`..`05` ([PRD.md §4.3](file:///Users/ridwan/Developer/GEOFENCE-ALERT/PRD.md)), [ARCHITECTURE.md §6.2–6.3](file:///Users/ridwan/Developer/GEOFENCE-ALERT/ARCHITECTURE.md), [DESIGN.md §4](file:///Users/ridwan/Developer/GEOFENCE-ALERT/DESIGN.md)
- **Step Breakdown:**
  1. Initialize Next.js (App Router, TypeScript, Tailwind) in `web/` using dark GIS palette (`#090D16` canvas, `#111827` panels, `Plus Jakarta Sans` + `JetBrains Mono`).
  2. Build **Login Page** (`POST /api/v1/auth/login`) with quick-fill demo credential buttons (`BPBD_ADMIN` & `VOLUNTEER`) and `ID / EN` toggle.
  3. Build **Command-Center GIS Workspace**:
     - Top KPI Bar (`Active Volcanoes ≥ II`, `Active Breaches`, `Open SOS`, `MAGMA/BMKG Feed Health` badge).
     - `HazardMap.tsx`: `react-leaflet` on Carto Dark Matter basemap, color-coded volcano/quake/custom rings, pulsing `#FF1E42` SOS beacons, toggleable **MAGMA WMS overlay** (`stakeholder_pvmbg:Jabar_Zonasi`), and `leaflet-draw` toolbar (`BPBD_ADMIN` only).
  4. Build **BPBD Admin Controls** (`BPBD_ADMIN` only):
     - Volcano Radius Override Modal (`PATCH /api/v1/admin/zones/:id`).
     - Custom Danger Zone Creator (`POST /api/v1/admin/zones` from `leaflet-draw` circle/polygon).
     - Manual Broadcast Composer (`POST /api/v1/admin/broadcasts`).
     - Demo Scenario Controller popover (`POST /api/v1/admin/demo/scenario`).
  5. Build **Live Breach & SOS Triage Console** (`VOLUNTEER` & `BPBD_ADMIN`):
     - Socket.IO client subscribing to `breach:new`, `sos:created`, `sos:updated`, `zone:updated`, `broadcast:sent`.
     - Right Inspector Drawer showing citizen optional SOS profile, battery/accuracy, and workflow buttons (`Acknowledge` → `Dispatch Team` → `Resolve` via `PATCH /api/v1/incidents/sos/:id`) + `volunteer_notes`.
- **Success Criteria (Definition of Done):**
  - [ ] Logging in as `VOLUNTEER` hides/disables zone editing, broadcast composer, and demo controller; logging in as `BPBD_ADMIN` enables all controls.
  - [ ] Drawing a custom Critical polygon on the Web map saves to PostGIS and syncs onto the Mobile map via `zone:updated` / FCM `ZONE_SYNC`.
  - [ ] Submitting an SOS from Mobile renders a pulsing `#FF1E42` beacon and queues an `OPEN` item on the Web Dashboard in **≤ 3 seconds** without page reload.
  - [ ] Transitioning an SOS to `DISPATCHED` with notes updates all open Dashboard tabs in real time via Socket.IO.

---

### Phase 7: End-to-End Verification, Edge-Case QA & Hackathon Demo Readiness
- **Objective:** Validate all cross-platform edge cases, verify API rate-limit safety under load, and rehearse the 3-minute live demo script.
- **Linked Specs:** [PRD.md §5, §6, §7](file:///Users/ridwan/Developer/GEOFENCE-ALERT/PRD.md)
- **Step Breakdown:**
  1. Execute **Edge-Case QA Matrix** (all 6 scenarios from `PRD.md §6`):
     - Silent/DND physical device verification (Android & iOS).
     - GPS boundary jitter test (4.99 km ↔ 5.10 km around 5 km ring).
     - Overlapping Tier 1 + Tier 2 hazard zones.
     - Full offline dead-zone breach + SOS outbox recovery.
     - Post-silence 15-min cooldown + immediate escalation override.
     - Upstream MAGMA/BMKG outage simulation (`api_sync_logs` circuit breaker + Mock fallback).
  2. Run full `docker compose up` clean-environment smoke test (fresh DB → migrations → seed → backend → web → physical mobile app).
  3. Rehearse the **3-Minute Live Demo Script** (`PRD.md §7.2`) end-to-end with stopwatch timing.
- **Success Criteria (Definition of Done):**
  - [ ] All 6 edge-case scenarios pass with zero unhandled exceptions or UI freezes.
  - [ ] Local alarm latency measured **≤ 2 seconds**; SOS-to-Dashboard WebSocket latency **≤ 3 seconds**.
  - [ ] Zero `HTTP 429` errors from MAGMA/BMKG during simulated multi-device polling.
  - [ ] Full 3-minute demo script completes smoothly under 180 seconds on real hardware.

---

## 3. Requirements Traceability Matrix

| Requirement ID | Feature Summary | Phase | Primary Verification Check |
| :--- | :--- | :--- | :--- |
| `FR-MOB-01` | Zero-login onboarding & permission wizard | Phase 3 & 5 | Cold start creates UUID; "Test Alarm Sound" sounds in Silent mode |
| `FR-MOB-02` | Adaptive background GPS & local geofencing + 150 m hysteresis | Phase 4 | Unit tests + offline Merapi teleport trigger ≤ 2 s |
| `FR-MOB-03` | Two-Tier Alert System (Critical vs. Advisory) | Phase 4 & 5 | Tier 1 bypasses silent; Tier 2 respects silent; Tier 1 wins overlap |
| `FR-MOB-04` | Silent-mode bypass & Slide-to-Silence takeover | Phase 5 | Physical muted Android/iOS alarm + 15-min cooldown & locked banner |
| `FR-MOB-05` | Official Badan Geologi safety guidelines (online + offline) | Phase 3 | Guidelines visible in Airplane Mode with official attribution |
| `FR-MOB-06` | Breach ping & 1-tap SOS + offline SQLite outbox | Phase 4 & 5 | Offline SOS queues locally and delivers automatically on reconnect |
| `FR-MOB-07` | Built-in Demo / GPS Simulator drawer | Phase 4 | 5 presets + custom coordinates trigger real geofence pipeline |
| `FR-SYS-01` | Rate-limit-safe MAGMA/BMKG proxy & Geohash-6 cache | Phase 1 | 20 concurrent `/geohazard/check` calls → ≤ 1 upstream call; 429 fallback |
| `FR-SYS-02` | FCM push & Socket.IO real-time dispatch | Phase 2 | `ZONE_SYNC`, `MANUAL_BROADCAST`, `sos:created`, `breach:new` verified |
| `FR-WEB-01` | Role-based JWT login (`BPBD_ADMIN` / `VOLUNTEER`) | Phase 2 & 6 | `403` enforced on admin routes for `VOLUNTEER` |
| `FR-WEB-02` | Command-center dark GIS map + MAGMA WMS overlay | Phase 6 | Carto Dark + WMS layer + pulsing SOS beacons render accurately |
| `FR-WEB-03` | Volcano radius override & custom polygon creator | Phase 2 & 6 | Override & `leaflet-draw` zone syncs to mobile snapshot |
| `FR-WEB-04` | Manual FCM broadcast & Demo Scenario Controller | Phase 2 & 6 | One-click scenario updates both Web map & Mobile app |
| `FR-WEB-05` | Volunteer SOS triage (`OPEN → ACKNOWLEDGED → DISPATCHED → RESOLVED`) | Phase 2 & 6 | Status transitions & notes update live across sessions |

---

## 4. Critical-Path Risks & Hackathon Mitigations

| Risk | Impact | Mitigation Built Into Plan |
| :--- | :--- | :--- |
| **Apple Critical Alerts Entitlement Delay** | iOS blocks silent-mode push sound without Apple manual approval | Phase 5 implements `.timeSensitive` + foreground `AVAudioSession` `.playback` fallback so live iOS demos still play audible sirens reliably. |
| **MAGMA Stakeholder v2 Credentials Unavailable** | `/api/v2/*` returns `401` during hackathon | Phase 1 uses no-auth public endpoints (`cap/feed`, `my-location`, `wms`, BMKG TEWS) + `mockAdapter.ts` seamlessly. |
| **OEM Android Battery Optimization Kills Service** | Background GPS pauses on Xiaomi/Oppo/Samsung | Phase 3 Onboarding prompts battery-optimization exemption + Phase 4 runs a persistent `FOREGROUND_SERVICE_LOCATION`. |
| **Weak Indoor GPS During Live Demo** | Real GPS drifts or lacks signal in demo hall | Phase 4 Demo GPS Simulator injects mock coordinates directly into `LocationProvider` for deterministic live demos. |
