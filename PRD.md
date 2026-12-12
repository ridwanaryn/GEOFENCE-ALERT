# Product Requirements Document (PRD): GEOFENCE-ALERT

**Version:** 1.0 (MVP / Hackathon Prototype Specification)  
**Date:** December 12, 2026  
**Project Name:** `GEOFENCE-ALERT` — Location-Based Automatic Hazard Radius Warning System  
**Primary Platforms:** Mobile Application (Android & iOS) + Web-Based Admin & Volunteer Dashboard  
**Primary Languages:** Bahasa Indonesia (Primary) + English (`id` / `en`)  

---

## 1. Executive Summary & Problem Statement

### 1.1 Context
Indonesia sits on the Pacific Ring of Fire, experiencing continuous volcanic activity across more than 120 active volcanoes, frequent tectonic earthquakes, and widespread rainfall-induced landslides (*gerakan tanah*). While official institutions such as **PVMBG / Badan Geologi (MAGMA Indonesia)** and **BMKG** publish authoritative real-time hazard data, public dissemination remains largely **passive**: citizens, travelers, hikers, and field workers must actively open a website, check social media, or already understand how far they are from an active crater or fault zone.

### 1.2 The Problem
1. **Spatial Blindness in Transit:** Residents, tourists, and hikers frequently enter restricted volcanic exclusion zones (e.g., 5–7 km radii around *Siaga* / *Awas* volcanoes) or high-susceptibility landslide zones without realizing they have crossed an active boundary.
2. **Silent-Mode Misses:** Conventional push notifications are easily missed when smartphones are muted, set to Do Not Disturb (DND), or carried inside backpacks during travel or sleep.
3. **Fragmented Guidance & Delayed Response:** When a hazard strikes or a citizen enters a danger zone, official safety instructions are often buried in multi-paragraph web bulletins, and regional disaster responders (**BPBD** and volunteers) lack immediate visibility into citizens stranded inside restricted perimeters.
4. **External API Rate Limits:** Public geohazard APIs cannot sustain thousands of mobile devices polling upstream government servers directly on every GPS tick.

### 1.3 Solution Overview
**GEOFENCE-ALERT** is a proactive, location-based automatic hazard radius warning system comprising:
- A **zero-login Citizen Mobile App (Android & iOS)** that syncs hazard snapshots from a caching backend and continuously evaluates the user's background GPS coordinates **locally on-device** (working even when offline). Entering a critical danger zone automatically triggers a **high-volume, silent-mode-bypassing emergency siren** with a full-screen takeover, displays official **Badan Geologi** evacuation instructions, and offers a **1-tap SOS distress beacon**.
- A **rate-limit-safe Backend Ingestion & Spatial Caching Service** that aggregates data from **MAGMA Indonesia (Open API v2, Public Geospatial/WMS, and OASIS CAP 1.2 feeds)** and **BMKG TEWS**, with a graceful **Mock/Replay Adapter** for deterministic demos.
- A **Web-Based Command-Center Dashboard** for **BPBD Admins** and **Disaster Response Volunteers** to monitor live geofence breaches and SOS beacons, override volcano exclusion radii, draw custom danger zones, dispatch targeted broadcasts, and manage volunteer SOS triage.

---

## 2. Product Vision, Goals & Scope (MVP vs. Post-MVP)

### 2.1 Target Maturity
This specification targets an **Academic / Hackathon Prototype** built on a lightweight, production-inspired stack. It prioritizes complete end-to-end demonstrability—including a built-in **Demo / GPS Simulator**—while strictly avoiding over-engineered enterprise infrastructure.

### 2.2 Scope Matrix

| Capability | MVP Scope (In-Scope) | Post-MVP / Future Scope (Out-of-Scope) |
| :--- | :--- | :--- |
| **Mobile Geofencing** | Adaptive background GPS + local offline Haversine & polygon geofence evaluation with 150 m hysteresis | Ultra-wideband / mesh Bluetooth peer-to-peer relaying |
| **Silent-Mode Emergency Alarm** | Two-tier alerts: Tier 1 Critical Siren (bypasses silent/DND + full-screen takeover) & Tier 2 Advisory Banner | Wearable (smartwatch) haptic siren integration |
| **External Hazard Data** | Backend proxy polling MAGMA Public (`my-location`, WMS, CAP), MAGMA v2 (`volcano/list`, `var`, `ven`, `earthquake-tsunami`, `ground-movement`), BMKG TEWS, + Mock/Replay Adapter | Automated satellite rainfall radar (TRMM/GPM) ML landslide prediction |
| **Safety Instructions** | Dynamic official `rekomendasi` from PVMBG/Badan Geologi + offline bundled SOP cards per hazard type | Interactive AR evacuation compass |
| **Emergency Response (SOS)** | 1-tap SOS beacon with optional local profile and offline SQLite outbox queue + auto-retry | Two-way VoIP / WebRTC voice call with BPBD dispatch |
| **Evacuation Shelters & Routing** | *Explicitly excluded from MVP* | Nearest BPBD evacuation shelter (*Titik Kumpul*) discovery & turn-by-turn routing |
| **Offline Map Tiles** | *Explicitly excluded from MVP* (Online OSM/Carto basemap + cached hazard polygons/text) | Downloadable regional MBTiles / offline vector map packs |
| **BPBD & Volunteer Web Dashboard** | Role-based JWT login (`BPBD_ADMIN`, `VOLUNTEER`), live breach & SOS map, radius overrides, custom polygons/circles, manual FCM broadcasts, SOS workflow | Multi-tenant national SSO across all 38 provinces & BNPB ERP integration |
| **Demo & Verification** | Built-in Mobile GPS Simulator Drawer + Admin Demo Scenario Controller | Automated hardware device-farm field test suite |

---

## 3. Target Users, Personas & Permissions

### 3.1 Personas

| Persona | Profile | Core Goals | Pain Points Solved |
| :--- | :--- | :--- | :--- |
| **Citizen / Traveler / Hiker** (*Warga / Wisatawan / Pendaki*) | Commuter, rural resident near active volcanoes (e.g., Merapi, Semeru), or mountain hiker using an Android/iOS phone. | Instant, zero-friction protection without creating an account; unmistakable warning even if phone is silent; clear instructions on what to do immediately. | Unaware of active 5–7 km KRB exclusions; misses text alerts while driving or sleeping; loses cellular signal near mountain slopes. |
| **BPBD Regional Admin** (*Admin BPBD*) | Regional Disaster Management Agency operations officer monitoring a district/province. | Override default volcano radii based on local field conditions, draw ad-hoc danger zones (e.g., lahar flow corridors), push emergency broadcasts, monitor citizen exposure. | Slow manual coordination across WhatsApp/radio; cannot easily alert non-local travelers entering restricted zones. |
| **Disaster Response Volunteer** (*Relawan Kebencanaan*) | Field SAR / PMI / BPBD volunteer team member monitoring the web console during active incidents. | Track incoming geofence breaches and SOS beacons in real time; claim, dispatch, and resolve SOS incidents with structured status logs. | Lack of exact GPS coordinates, medical notes, or duplicate-handling for incoming distress calls. |

### 3.2 Role & Permissions Matrix

| Action / Capability | Citizen (Mobile — Anonymous `device_id`) | Volunteer (Web — `VOLUNTEER`) | BPBD Admin (Web — `BPBD_ADMIN`) |
| :--- | :---: | :---: | :---: |
| Receive local geofence alarms & view map/guidelines | Yes (No Login) | N/A (Web) | N/A (Web) |
| Send 1-tap SOS + attach optional local SOS profile | Yes | N/A | N/A |
| Use Demo / GPS Simulator on Mobile | Yes (Toggleable) | N/A | N/A |
| View live hazard map, active breaches, and SOS feed | No | Yes | Yes |
| Claim/Acknowledge/Dispatch/Resolve SOS incidents | No | Yes | Yes |
| Override volcano radius / toggle active status | No | No | Yes |
| Draw/delete custom danger zones (circle/polygon) | No | No | Yes |
| Send manual FCM emergency/advisory broadcast | No | No | Yes |
| Trigger backend Demo Scenarios (e.g., Eruption) | No | No | Yes |

---

## 4. Core Functional Requirements

### 4.1 Mobile Application (Android & iOS)

#### `FR-MOB-01`: Zero-Login Onboarding & Permission Wizard
- The app **must not require account registration or login**. On first launch, it generates a persistent anonymous UUID (`device_id`) stored locally.
- Guides the user through an explicit permission setup checklist with clear Bahasa Indonesia / English explanations:
  1. **Always-Allow Background Location** (`ACCESS_FINE_LOCATION` + `ACCESS_BACKGROUND_LOCATION` on Android; `Always` authorization on iOS).
  2. **Emergency Alarm Permissions:** Notifications, Android `USE_FULL_SCREEN_INTENT` / `SCHEDULE_EXACT_ALARM` / Battery Optimization Exemption; iOS Critical Alerts (or Time-Sensitive Notifications fallback).
  3. **In-App "Test Alarm Sound" Button:** Lets the user verify that the siren plays loudly even when the device ringer is muted.

#### `FR-MOB-02`: Adaptive Background GPS & Local Geofencing Engine
- Continuously evaluates the device's GPS coordinates against an **on-device SQLite snapshot** of active hazard zones synced from the backend (default sync every 15 minutes when online, plus instant refresh on FCM silent data push).
- **Offline Operation:** Because zone geometries (circles and polygons) and official Badan Geologi SOPs are cached locally, **geofence detection and alarm triggering work with zero cellular connectivity**.
- **Adaptive Sampling Tiers (Battery Protection):**
  - *Far (> 20 km from any active hazard):* Low-power location updates (1,000 m displacement filter or ~5 min interval).
  - *Approaching (5–20 km):* Balanced mode (200 m filter or ~60 sec interval).
  - *Inside or Adjacent (< 5 km):* High-accuracy mode (30 m filter or ~15 sec interval).
- **Spatial Calculation:** Uses Haversine distance for circular hazard radii (volcanoes, earthquake epicenters) and point-in-polygon (ray-casting) for custom BPBD polygons.
- **Hysteresis Buffer:** Once a hazard zone is entered, the device does not exit the breach state until it moves **150 m outside** the boundary, preventing rapid trigger/clear oscillation caused by GPS jitter.

#### `FR-MOB-03`: Two-Tier Alert System & Business Logic
The mobile engine evaluates every nearby hazard against the **Two-Tier Alert Matrix** below:

| Hazard Type | Condition / Source | Default Radius / Zone | Alert Tier | Audio & Visual Behavior | Cooldown & Re-Trigger Rule |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Volcano — Level IV (Awas)** | `ga_status = 4` (MAGMA `volcano/list` / `var`) | **7 km** (BPBD-overridable) | **Tier 1: CRITICAL SIREN** | Bypasses silent/DND mode, continuous emergency siren, max-intensity vibration, wakes screen with Full-Screen Takeover | Silencing audio starts a **15-min cooldown** while keeping a persistent red alert bar; immediately re-triggers if a new VEN eruption occurs or user exits & re-enters |
| **Volcano — Level III (Siaga)** | `ga_status = 3` (MAGMA `volcano/list` / `var`) | **5 km** (BPBD-overridable) | **Tier 1: CRITICAL SIREN** | Same as above | Same as above; immediately re-triggers if volcano escalates from Level III to Level IV |
| **Active Volcanic Eruption (VEN)** | `ven/latest` or CAP `ven` feed within **6 hours** | **10 km** (BPBD-overridable) | **Tier 1: CRITICAL SIREN** | Same as above | Triggers once per unique VEN `id` / `noticenumber` |
| **Significant Earthquake** | `M ≥ 5.0` within **24 hours** (BMKG TEWS / MAGMA) | **50 km** from epicenter (or **75 km** if `M ≥ 6.5` / `berpotensi_tsunami = true`) | **Tier 1: CRITICAL SIREN** | Bypasses silent/DND mode when user is inside radius at quake time or enters within 24h | Triggers once per unique earthquake event ID |
| **BPBD Manual Critical Zone** | Custom circle/polygon marked `CRITICAL` by BPBD Admin | Custom geometry | **Tier 1: CRITICAL SIREN** | Bypasses silent/DND mode + displays BPBD custom emergency instruction | 15-min audio cooldown on silence; re-triggers on zone update |
| **Escalated Landslide Zone** | High Landslide Susceptibility + active MAGMA `ground-movement` report (`≤ 7 days`, `≤ 5 km`) OR BPBD Escalation | **5 km** / Custom polygon | **Tier 1: CRITICAL SIREN** | Bypasses silent/DND mode + landslide evacuation guidance | 15-min audio cooldown on silence |
| **Volcano — Level II (Waspada)** | `ga_status = 2` | **3 km** (BPBD-overridable) | **Tier 2: ADVISORY WARNING** | Respects silent mode; high-priority push notification + amber in-app banner + double vibration | Once per zone entry (4-hour cooldown unless escalated to Level III) |
| **Static High Landslide Zone** | MAGMA `my-location` returns `ground_movement.unsur == "Tinggi"` | Geohash cell / WMS zone (no active incident) | **Tier 2: ADVISORY WARNING** | Respects silent mode; high-priority amber notification + caution banner | Once per 6 hours while inside static high-susceptibility cells |
| **BPBD Advisory Broadcast** | Manual broadcast marked `ADVISORY` | Target province/city/radius | **Tier 2: ADVISORY WARNING** | Respects silent mode; notification + modal summary | Once per broadcast ID |

#### `FR-MOB-04`: Silent-Mode Bypass Alarm & Full-Screen Takeover
- On a **Tier 1** breach, the app plays a bundled, looping high-decibel emergency siren routed through the system **Alarm Audio Stream** (`STREAM_ALARM` / `AudioAttributes.USAGE_ALARM` on Android; Apple Critical Alerts / `.timeSensitive` + foreground `AVAudioSession` on iOS) so it sounds even when the phone is on Mute or Do Not Disturb.
- Displays a high-contrast red Full-Screen Takeover screen showing: hazard name & official level, live distance from danger center/boundary, official Badan Geologi `rekomendasi`, **"Slide to Silence Siren"**, **"View Safety Guidelines"**, and **"1-Tap SOS"**.
- Uses a **Slide-to-Silence** gesture (rather than a single tap) to ensure users do not accidentally dismiss a life-critical alarm while pulling the phone from a pocket.

#### `FR-MOB-05`: Official Badan Geologi Safety Guidelines
- Parses and displays official `rekomendasi` instructions from MAGMA endpoints (`var`, `ven`, `earthquake-tsunami`, `ground-movement`) and `my-location` (`volcano.remark`, `ground_movement.keterangan`, `earthquake.namobj`).
- Includes **bundled offline SOP guides** (in Bahasa Indonesia & English) for:
  1. Volcanic Eruption & Ashfall (*Erupsi Gunung Api & Hujan Abu*)
  2. Earthquake & Aftershocks (*Gempa Bumi*)
  3. Tsunami Warning (*Potensi Tsunami*)
  4. Landslide / Ground Movement (*Gerakan Tanah / Longsor*)
- Clearly displays an **"Official Source: Badan Geologi (PVMBG) / BMKG"** attribution badge and cached timestamp.

#### `FR-MOB-06`: Breach Telemetry & 1-Tap SOS Distress Beacon
- **Automatic Breach Ping (Hybrid Privacy):** Only when a device enters a Tier 1 or Tier 2 danger zone, it sends a single breach event (`device_id`, `hazard_id`, `tier`, `lat`, `lng`, `accuracy_m`, `timestamp`) to the backend. No continuous GPS stream is sent while the user is in safe areas.
- **1-Tap SOS Beacon:** Accessible from the home screen and the full-screen alarm takeover. Triggers a 3-second cancelable countdown (preventing pocket-dials), then transmits an SOS packet containing `device_id`, exact GPS coordinates, nearest hazard context, battery level, and **optional user-entered SOS Profile** (Name, Phone, Blood Type, Medical Notes, Emergency Contact).
- **Offline Outbox Queue:** If the device has no internet connection when breaching or sending SOS, the payload is persisted in a local SQLite outbox table and automatically flushed with exponential backoff once connectivity returns (plus an optional **"Send via SMS Fallback"** intent pre-filled with coordinates and hazard ID).

#### `FR-MOB-07`: Built-in Demo / GPS Simulator Mode
- Accessible via a clearly labeled **"Demo Simulator"** drawer in Mobile Settings (or dev quick-toggle pill) so presenters and evaluators can test every trigger live without traveling to an active volcano:
  - **Preset Teleport Scenarios:**
    1. *Merapi Summit (Level IV / Awas — 3 km from crater)* -> Triggers Tier 1 Critical Siren.
    2. *Semeru Besuk Kobokan (Active VEN Eruption)* -> Triggers Tier 1 Critical Siren + VEN `rekomendasi`.
    3. *Simulated M 6.2 Earthquake (20 km away)* -> Triggers Tier 1 Earthquake Siren.
    4. *Majalengka High Landslide Zone (`unsur: Tinggi`)* -> Triggers Tier 2 Advisory Banner (or Tier 1 if escalated).
    5. *Safe Zone (Bandung / Jakarta)* -> Clears breach state after 150 m hysteresis check.
  - **Custom Coordinate Input / Map Long-Press Teleport:** Drop the simulated user pin anywhere on the map.

---

### 4.2 Backend Ingestion, Caching & Alert Engine

#### `FR-SYS-01`: Rate-Limit-Safe External API Aggregation & Caching
- **Strict Proxy Rule:** Mobile apps **never** query `vsi.esdm.go.id` or `data.bmkg.go.id` directly. All external calls are centralized in the backend ingestion worker.
- **Spatial Geohash Cache:** Queries to MAGMA's unauthenticated `GET /api/public/geohazard/my-location?lat=&lng=` are quantized to **Geohash precision 6** (~1.2 km × 0.6 km cells) and cached in PostgreSQL for **24 hours** with single-flight request deduplication so concurrent users in the same neighborhood trigger at most one upstream call.
- **Graceful Degradation Chain:**
  1. Primary authenticated feed (MAGMA Stakeholder Open API v2 via `POST /api/login/stakeholder`) when `MAGMA_APP_ID` / `MAGMA_SECRET_KEY` are configured.
  2. Public feed fallback (MAGMA Public `cap/feed`, `my-location`, `wms` + BMKG `autogempa.json` / `gempaterkini.json`) when v2 credentials are absent or rate-limited (`HTTP 429`/`5xx`).
  3. **Mock/Replay Adapter:** Serves realistic JSON/XML snapshots modeled directly on the MAGMA Open API v2 schema when offline or during hackathon demos.

#### `FR-SYS-02`: Real-Time Broadcast & Push Dispatch
- Integrates with **Firebase Cloud Messaging (FCM)** to deliver:
  - Silent background data sync messages (`type: "ZONE_SYNC"`) whenever a volcano status escalates, a new earthquake `M ≥ 5.0` is ingested, or a BPBD Admin modifies a zone.
  - High-priority emergency notifications (`type: "MANUAL_BROADCAST"`) targeting devices subscribed to regional topics or last known provinces.
- Broadcasts live events (`breach:new`, `sos:created`, `sos:updated`, `zone:updated`) via WebSocket to all connected BPBD / Volunteer Web Dashboard clients.

---

### 4.3 BPBD & Volunteer Web Admin Dashboard

#### `FR-WEB-01`: Role-Based Authentication
- Email + password login returning a signed JWT (`BPBD_ADMIN` or `VOLUNTEER`). Prototype includes seeded demo accounts for instant hackathon evaluation.

#### `FR-WEB-02`: Command-Center GIS Hazard Map
- Full-bleed dark tactical map (`Carto Dark Matter` / `OpenStreetMap`) displaying:
  - Active volcano danger circles (color-coded by Level I–IV), earthquake epicenter rings, and custom BPBD polygons.
  - Toggleable **MAGMA GeoServer WMS overlay layers** (e.g., `stakeholder_pvmbg:Jabar_Zonasi` landslide/geohazard zones).
  - Real-time anonymized **Breach Markers** (amber/red dots) and pulsing **SOS Beacons**.
- Top KPI bar showing: *Active Volcanoes (Level ≥ II)*, *Active Zone Breaches*, *Open SOS Incidents*, and *MAGMA/BMKG Feed Sync Health* (Live vs. Cached vs. Demo Mode).

#### `FR-WEB-03`: BPBD Zone Override & Custom Danger Zone Creator (`BPBD_ADMIN` only)
- **Radius Override:** Select any MAGMA volcano and override its exclusion radius (e.g., expanding Semeru southeast sector from 5 km to 13 km per PVMBG recommendation) or temporarily elevate its local alert tier.
- **Custom Zone Drawing:** Interactive `leaflet-draw` tools to draw circular or polygonal danger zones (e.g., flash-flood / *lahar dingin* river corridors), assign Tier 1 (Critical) or Tier 2 (Advisory), attach Bahasa Indonesia/English instructions, and set an expiration timestamp.

#### `FR-WEB-04`: Manual Alert Broadcast & Demo Scenario Controller (`BPBD_ADMIN` only)
- **Manual Broadcast:** Compose a title, message, severity tier, and target region/custom zone to dispatch immediately via FCM + WebSocket.
- **Demo Scenario Controller:** One-click buttons to inject synthetic events into the backend (e.g., *"Simulate Merapi Eruption (VEN)"*, *"Simulate M 6.4 Earthquake Yogyakarta"*, *"Reset Demo State"*) which propagate live to both the Web Dashboard and connected Mobile Apps.

#### `FR-WEB-05`: Volunteer Breach Monitor & SOS Triage Workflow (`VOLUNTEER` & `BPBD_ADMIN`)
- Live sortable feed of incoming SOS beacons and active zone breaches.
- Clicking an SOS beacon opens the Inspector Drawer displaying GPS coordinates, timestamp, nearest hazard, optional citizen profile (name, phone, blood type, medical note, emergency contact), and response controls:
  - State Machine: `OPEN` → `ACKNOWLEDGED` → `DISPATCHED` → `RESOLVED` (with timestamped volunteer notes).

---

## 5. Non-Functional Requirements

| Category | Requirement | Target / Specification |
| :--- | :--- | :--- |
| **Alert Latency** | Time from GPS entering a locally cached hazard zone to audio/visual alarm trigger | **≤ 2 seconds** (local evaluation, zero network dependency) |
| **Dashboard Real-Time** | Time from mobile breach/SOS API receipt to Web Dashboard UI update | **≤ 3 seconds** via WebSocket |
| **Rate-Limit Safety** | Upstream calls to MAGMA `my-location` per unique ~1.2×0.6 km Geohash-6 cell | **≤ 1 call per 24 hours** (cached in PostgreSQL) |
| **Upstream Polling** | Volcano list/VAR/CAP/BMKG polling cadence | **5–15 min** (volcano VAR/list) / **60 sec** (BMKG TEWS & CAP feed) with circuit breaker |
| **Offline Resilience** | Core geofencing, alarm siren, Badan Geologi SOPs, and SOS queuing without internet | **100% functional offline** once initial snapshot is synced (or seeded via bundled defaults) |
| **Battery Impact** | Background GPS power consumption during normal safe-zone travel | **< 4% battery over 8 hours** via adaptive displacement filters |
| **Privacy & Minimization** | Continuous location tracking | **Never stored or streamed** while user is outside hazard zones; breach pings use anonymous `device_id` |
| **Accessibility** | Readability & touch ergonomics during panic | WCAG **AAA** contrast (≥ 7:1) on alarm takeover; emergency buttons **≥ 56 dp** height |
| **Localization** | UI language support | **Bahasa Indonesia** (default) + **English** runtime toggle |

---

## 6. Key Edge Cases & Mitigation Rules

1. **Phone in Silent / Do Not Disturb (DND) Mode:**
   - Tier 1 Critical Alarms route audio through Android `STREAM_ALARM` (`AudioAttributes.USAGE_ALARM`) + `USE_FULL_SCREEN_INTENT` and iOS Critical Alerts (or `.timeSensitive` + foreground `AVAudioSession` fallback for un-entitled dev builds). Tier 2 Advisories intentionally respect silent mode to prevent alarm fatigue.
2. **GPS Drift / Boundary Oscillation:**
   - A user standing at 4.99 km from a 5.00 km crater boundary could oscillate in/out. The 150 m hysteresis rule requires moving beyond **5.15 km** before clearing the active breach state.
3. **Overlapping Hazard Zones:**
   - If a user is simultaneously inside a Tier 2 High Landslide Zone and a Tier 1 Level IV Volcano Zone, the mobile engine evaluates all active zones and surfaces the **highest severity tier** (Tier 1 takes precedence over Tier 2) while listing secondary hazards in a collapsible badge.
4. **Dead Zone / Zero Cellular Signal Near Volcano:**
   - Local SQLite geofencing triggers the siren and displays bundled Badan Geologi guidelines offline. The breach ping and any 1-tap SOS beacon are persisted in SQLite's `outbox_queue` and auto-transmitted as soon as signal recovers (with an optional SMS handoff button).
5. **User Silences Alarm While Still Inside Danger Zone:**
   - Sliding to silence stops the siren for **15 minutes** to allow the user to focus on evacuating or calling family, while locking a persistent **non-dismissible red emergency banner** at the top of the app. If the volcano escalates (e.g., Level III → IV) or a new VEN eruption occurs, the siren immediately overrides the cooldown.
6. **MAGMA API Rate Limit or Downtime:**
   - Backend serves the last valid PostgreSQL snapshot (`is_stale: true` indicator on Dashboard) and automatically switches to the Mock/Replay Adapter if configured for demo continuity.

---

## 7. Hackathon Success Metrics & 3-Minute Live Demo Script

### 7.1 Success Metrics (Prototype Evaluation)
- **End-to-End Trigger Reliability:** 100% deterministic trigger across all 4 demo scenarios (Volcano Level IV, VEN Eruption, M ≥ 5.0 Earthquake, High Landslide Zone).
- **Silent-Mode Verification:** Physical test device muted/DND audibly sounds siren within 2 seconds of simulated boundary crossing.
- **API Efficiency:** Zero upstream 429 errors during multi-device demo due to Geohash-6 caching and central snapshot distribution.
- **Full-Loop Response:** SOS sent from mobile appears on BPBD Web Dashboard within 3 seconds and transitions cleanly through `OPEN` → `DISPATCHED` → `RESOLVED`.

### 7.2 3-Minute End-to-End Demo Script
1. **[0:00–0:45] Setup & Safe State:** Show the **BPBD Web Dashboard** displaying live Indonesian volcano status and MAGMA WMS overlays. Show the **Mobile App** in *Safe (Aman)* state with the phone visibly set to **Silent / Mute** mode.
2. **[0:45–1:30] Automatic Geofence Breach & Silent-Mode Alarm:** Open the Mobile **Demo Simulator** drawer and tap **"Teleport: Mt. Merapi (3 km — Level IV Awas)"**. Within 2 seconds, the muted phone erupts with the **Tier 1 Emergency Siren** and crimson Full-Screen Takeover. Point out the official **Badan Geologi** evacuation instructions on-screen.
3. **[1:30–2:15] 1-Tap SOS & BPBD Triage:** Slide to silence the siren, tap **"1-Tap SOS"** (confirming the 3s countdown), and watch the pulsing **SOS Beacon** and **Breach Marker** appear in real time on the BPBD Web Dashboard. As a Volunteer on the Web Dashboard, inspect the SOS profile and click **Acknowledge → Dispatch**.
4. **[2:15–3:00] BPBD Custom Zone Override & Earthquake Scenario:** On the Web Dashboard, switch to `BPBD_ADMIN`, expand an exclusion radius (or trigger *"Simulate M 6.2 Earthquake"*), and show the mobile device immediately syncing the updated hazard zone and reflecting the new warning tier.
