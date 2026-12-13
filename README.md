# GEOFENCE-ALERT

> **Location-Based Automatic Hazard Radius Warning System** — Turning passive Indonesian geological alerts into **proactive, offline-capable, silent-mode-bypassing life-saving alarms** with a real-time **BPBD & Volunteer Command-Center GIS**.

![Platform](https://img.shields.io/badge/Platform-Android%20%7C%20iOS%20%7C%20Web-DC2626?style=flat-square)
![Mobile](https://img.shields.io/badge/Mobile-Flutter%20%2B%20Native%20Alarm-02569B?style=flat-square)
![Web](https://img.shields.io/badge/Web%20GIS-Next.js%2015%20%2B%20Leaflet-0F172A?style=flat-square)
![Backend](https://img.shields.io/badge/Backend-Fastify%20%2B%20PostGIS%20%2B%20Socket.IO-10B981?style=flat-square)
![Data](https://img.shields.io/badge/Data-MAGMA%20Indonesia%20%2B%20BMKG%20TEWS-F59E0B?style=flat-square)

---

## The Problem We Solve

Indonesia sits on the **Pacific Ring of Fire**, with 120+ active volcanoes, frequent tectonic earthquakes, and severe rainfall-induced landslides (*gerakan tanah*). While **Badan Geologi / PVMBG (MAGMA Indonesia)** and **BMKG** publish authoritative hazard data, disaster awareness in the field suffers from **five critical gaps**:

1. **Passive Dissemination:** Citizens, travelers, and hikers must manually open a website or social feed to know they are near a danger zone—nobody gets warned automatically just by walking or driving across a boundary.
2. **Spatial Blindness in Transit:** People routinely enter restricted volcanic exclusion radii (e.g., 5–7 km around *Siaga* / *Awas* craters) or high landslide susceptibility zones without knowing where the invisible perimeter lies.
3. **Silent-Mode & Sleep Misses:** Standard push notifications are silenced when a phone is in Mute, Vibrate, or Do Not Disturb mode—exactly when an emergency siren matters most.
4. **Dead-Zone Connectivity:** Mountain slopes and rural landslide corridors often have weak or zero cellular signal, causing cloud-only alert apps to fail right at the danger perimeter.
5. **Blind Responder Dispatch & API Rate Limits:** Regional disaster agencies (**BPBD**) lack instant visibility into citizens stranded inside restricted zones, while thousands of phones polling public government APIs directly would exhaust upstream rate limits.

---

## Our Solution

**GEOFENCE-ALERT** bridges the gap between national geological telemetry and individual safety through an **Edge-Evaluated Hybrid Geofencing** architecture:

- **Zero-Login Citizen Protection:** Citizens install the app and are protected immediately (anonymous `device_id`)—no signup barriers during emergencies.
- **Offline On-Device Geofencing (≤ 2 s Latency):** Hazard polygons and radii are synced to local device storage and evaluated continuously in the background via Haversine and ray-casting polygon math—**working even in Airplane Mode**.
- **Silent-Mode-Bypassing Critical Siren:** Entering a Tier 1 danger zone triggers a full-screen crimson takeover and routes audio through native **Android `STREAM_ALARM` + `FullScreenIntent`** and **iOS Critical Alerts / `.timeSensitive`**, sounding loudly even when the phone is muted.
- **Hybrid Privacy Model:** Routine GPS coordinates **never leave the phone**. Only when a user crosses into a danger zone or confirms a **1-Tap SOS** is an anonymized alert ping sent (or queued offline for automatic retry + 112 SMS fallback).
- **Rate-Limit-Safe Proxy & Geohash-6 Cache:** Mobile devices never hit MAGMA or BMKG directly. Our backend aggregates **MAGMA Open API v2**, **MAGMA Public CAP 1.2 / WMS**, and **BMKG TEWS**, deduplicating neighborhood susceptibility queries via **24-hour Geohash-6 spatial caching** and a circuit-breaker fallback chain.

---

## Product Showcase

### 1. Automatic Danger-Zone Warning (Mobile App)
When a user enters a restricted danger zone (for example, `3.04 km` inside Mount Merapi's `7.00 km` Level IV *Awas* exclusion radius), the mobile app automatically triggers a **full-screen critical takeover**, raises a high-priority system heads-up notification, sounds a silent-mode-bypassing alarm (`STREAM_ALARM` / Critical Alerts), displays live distance and official **Badan Geologi** evacuation guidance, provides a **1-Tap Emergency SOS** button, and enforces a pocket-safe **Slide-to-Silence** pill control.

<p align="center">
  <img src="./docs/images/mobile-danger-zone-alarm.jpg" alt="Mobile Full-Screen Danger Zone Takeover" width="320" />
</p>

### 2. Real-Time SOS & Danger-Zone Breach Monitoring (BPBD Web GIS)
On the **BPBD & Volunteer Command Center**, admins and field responders can immediately monitor both **incoming citizen SOS signals** (`SOS` tab) and **users entering restricted hazard zones** (`Pelanggaran` tab) in real time via pulsing map beacons and KPI counters. Selecting any SOS incident reveals live coordinates, battery level, citizen medical/SOS profile, and a 3-step triage workflow (**Acknowledge** → **Dispatch Team** → **Resolve**) with field notes pushed back to the citizen's phone.

<p align="center">
  <img src="./docs/images/web-sos-and-breach-monitoring.jpg" alt="BPBD Web GIS SOS and Zone Breach Monitoring" width="100%" />
</p>

### 3. Direct Emergency Broadcast to Citizens (BPBD Web GIS)
Whenever a disaster escalates or requires immediate public instructions, authorized `BPBD_ADMIN` operators can compose and send **bilingual emergency broadcasts (`ID` / `EN`)** directly from the Web GIS dashboard (`CRITICAL` or `ADVISORY` tier), delivering instant alerts to connected mobile devices via **FCM + HTTP polling fallback + native local notifications**.

<p align="center">
  <img src="./docs/images/web-emergency-broadcast.jpg" alt="BPBD Manual Emergency Broadcast Modal" width="100%" />
</p>

---

## Core Features

### 1. Citizen Mobile App (Flutter — Android, iOS & Web Preview)
- **3-Step Permission Wizard & Alarm Check:** Guides users through Background Location + DND/Silent bypass with an in-app **Test Alarm Sound** button.
- **Map-First Tactical Home:** Interactive OpenStreetMap + toggleable **MAGMA GeoServer WMS** hazard layer, nearest-hazard distance sheet, and bilingual **Bahasa Indonesia / English** toggle.
- **Full-Screen Critical Takeover (Tier 1):** High-contrast WCAG AAA red emergency screen with live distance to danger, official **Badan Geologi (`rekomendasi`)** instructions, and a pocket-safe **Slide-to-Silence** gesture (enforcing a 15-min cooldown with a locked red banner that immediately re-triggers if the hazard escalates).
- **Official Badan Geologi Safety Guidelines:** Online + bundled offline Do's & Don'ts cards for **Volcanoes, Earthquakes, Tsunamis, and Landslides**.
- **1-Tap SOS with Live Responder Tracking:** 3-second cancelable countdown, optional local SOS medical/emergency profile, offline outbox queue + `112` SMS fallback, and **live status tracking** (`OPEN` → `ACKNOWLEDGED` → `DISPATCHED` → `RESOLVED`) with volunteer field notes.
- **Built-in Demo GPS Simulator:** One-tap teleport presets (*Merapi Level IV*, *Semeru VEN*, *M 6.2 Quake*, *Majalengka High Landslide*, *Safe Zone*) + map long-press teleport for instant live demos without traveling.

### 2. BPBD & Volunteer Web Command-Center GIS (Next.js + Leaflet)
- **Role-Based Access Control (JWT):** Distinct `BPBD_ADMIN` and `VOLUNTEER` workflows.
- **Dark Tactical GIS Map:** Dark-styled OpenStreetMap basemap with color-coded hazard radii, pulsing `#FF1E42` SOS beacons, and live **MAGMA WMS** overlay toggle.
- **Dynamic Zone Overrides & Drawing (`BPBD_ADMIN`):** Override any volcano's exclusion radius (`PATCH /api/v1/admin/zones/:id`), draw custom circles or polygons directly on the map (`leaflet-draw`), or deactivate zones—pushing updates instantly to connected phones.
- **Manual Emergency Broadcasts & Demo Scenarios (`BPBD_ADMIN`):** Dispatch bilingual FCM + WebSocket broadcasts or trigger backend-wide eruption/quake simulations.
- **Live SOS Triage Queue (`VOLUNTEER` & `BPBD_ADMIN`):** Real-time Socket.IO feed with audio chimes, toast alerts, citizen SOS profile inspector, field notes, and status progression (`Acknowledge` → `Dispatch Team` → `Resolve`).

### 3. Rate-Limit-Safe Ingestion Backend (Fastify + PostgreSQL/PostGIS)
- **Multi-Source Normalization:** Combines **MAGMA Open API v2** (`volcano/list`, `var`, `ven/latest`, `earthquake-tsunami/latest`, `ground-movement/latest`), **MAGMA Public** (`my-location`, `cap/feed`, `wms`), **BMKG TEWS** (`gempaterkini.json`), and a deterministic **Mock/Replay Adapter**.
- **Quota Guard & Circuit Breaker:** Enforces an hourly upstream call budget (`MAGMA_MAX_CALLS_PER_HOUR`), exponential backoff on `429`/`5xx`, and **single-flight Geohash-6 caching** (20+ concurrent neighborhood checks = 1 upstream call).
- **PostGIS & Memory Fallback:** Full 9-table spatial schema (`GEOGRAPHY(POINT/POLYGON, 4326)` + GIST indexes) plus `USE_MEMORY_DB=true` mode for zero-dependency demos.

---

## Two-Tier Alert Matrix

To prevent alarm fatigue while guaranteeing wake-up reliability during life-threatening events:

| Hazard Type | Trigger Condition | Default Radius | Alert Tier | Device Behavior |
| :--- | :--- | :--- | :--- | :--- |
| **Volcano Level IV (Awas)** | `ga_status = 4` (MAGMA) | **7 km** *(BPBD-overridable)* | **Tier 1: CRITICAL** | Bypasses silent/DND + Siren + Full-Screen Takeover |
| **Volcano Level III (Siaga)** | `ga_status = 3` (MAGMA) | **5 km** *(BPBD-overridable)* | **Tier 1: CRITICAL** | Bypasses silent/DND + Siren + Full-Screen Takeover |
| **Active Eruption (VEN / CAP)** | Active eruption within 6h | **10 km** *(BPBD-overridable)* | **Tier 1: CRITICAL** | Bypasses silent/DND + Siren + Full-Screen Takeover |
| **Significant Earthquake** | `M ≥ 5.0` within 24h (BMKG/MAGMA) | **50 km** *(75 km if `M ≥ 6.5` / tsunami)* | **Tier 1: CRITICAL** | Bypasses silent/DND + Siren + Full-Screen Takeover |
| **Escalated Landslide / BPBD Critical** | Active `ground-movement` ≤ 7d or BPBD polygon | **5 km** / Custom | **Tier 1: CRITICAL** | Bypasses silent/DND + Siren + Full-Screen Takeover |
| **Volcano Level II (Waspada)** | `ga_status = 2` (MAGMA) | **3 km** | **Tier 2: ADVISORY** | Respects silent mode + Amber Banner & Notification |
| **Static High Landslide Zone** | `my-location` `unsur == "Tinggi"` | Geohash-6 cell | **Tier 2: ADVISORY** | Respects silent mode + Amber Banner & Notification |

*Boundary stability is enforced with a **150 m exit hysteresis buffer** to eliminate GPS drift oscillation.*

---

## System Architecture

```mermaid
flowchart TB
    subgraph External["External Geohazard APIs"]
        MAGMA_V2["MAGMA Open API v2 (Bearer Auth)"]
        MAGMA_PUB["MAGMA Public (my-location, WMS, CAP XML)"]
        BMKG["BMKG TEWS JSON (Real-Time Quakes)"]
        MOCK["Mock / Replay Scenario Adapter"]
    end

    subgraph Backend["Fastify + TypeScript Backend"]
        INGEST["Ingestion Scheduler + Hourly Quota & Circuit Breaker"]
        CACHE["Geohash-6 Single-Flight Cache (24h TTL)"]
        API["REST API + JWT RBAC + Socket.IO + FCM"]
    end

    DB[("PostgreSQL 16 + PostGIS / MemoryStore")]

    subgraph Mobile["Citizen Mobile App (Flutter)"]
        GPS["Background GPS / Demo Simulator"]
        GEO["Offline Geofence Engine (Haversine + 150m Hysteresis)"]
        ALARM["Native Silent-Mode Bypass (Android STREAM_ALARM / iOS Critical)"]
    end

    subgraph Web["BPBD & Volunteer Web GIS (Next.js)"]
        MAP["Dark OSM + MAGMA WMS + Leaflet-Draw"]
        TRIAGE["Live Breach & SOS Triage Console"]
    end

    MAGMA_V2 --> INGEST
    MAGMA_PUB --> INGEST
    BMKG --> INGEST
    MOCK --> INGEST
    INGEST --> DB
    CACHE --> DB
    API --> DB
    API <-->|"Snapshot, Geohazard Check, Breach & SOS"| Mobile
    GPS --> GEO
    GEO --> ALARM
    API <-->|"JWT REST + Socket.IO"| Web
    MAGMA_PUB -.->|"WMS Hazard Overlay"| MAP
```

---

## 3-Minute Hackathon Demo Script

1. **[0:00–0:45] Command Center & Safe State:** Open `http://localhost:3000/dashboard` (`admin@bpbd.demo` / `admin123`) showing live Indonesian volcanoes and MAGMA WMS overlays. Open the Mobile App in **Safe (`AMAN`)** state.
2. **[0:45–1:30] Automatic Geofence Breach & Alarm:** Open the **🧪 Demo Simulator** drawer on Mobile and tap **`🌋 Merapi (3.2 km — Level IV Awas)`** (or long-press inside any red circle). Within 2 seconds, the crimson **Full-Screen Takeover** triggers with official Badan Geologi evacuation guidance, and a red breach dot streams live to the Web Dashboard.
3. **[1:30–2:15] 1-Tap SOS & Two-Way Volunteer Triage:** Slide to silence the siren, tap **KIRIM SOS**, and confirm the 3-second countdown. Watch the pulsing SOS beacon and toast alert appear on the Web Dashboard; click **Acknowledge → Dispatch Team → Resolve** with field notes and watch the **Mobile SOS screen update live**.
4. **[2:15–3:00] BPBD Zone Override & Quake Simulation:** On the Web Dashboard, expand Merapi's radius or trigger **`Simulasi Gempa M 6.2 Bantul`** from the **Demo** menu—then verify the updated exclusion ring syncs to Mobile.

---

## Quickstart & Verification

### 1. Environment Setup
```bash
cp .env.example .env
# Optional: add your MAGMA_APP_ID and MAGMA_SECRET_KEY in .env (DEMO_MODE=true works without them)
```

### 2. Run Backend & Web Dashboard
- **Fast Local Mode (No Docker required):**
  ```bash
  # Terminal 1 — Backend (http://localhost:4000)
  npm --prefix backend install
  USE_MEMORY_DB=true npm --prefix backend run dev

  # Terminal 2 — Web Dashboard (http://localhost:3000)
  npm --prefix web install
  npm --prefix web run dev
  ```
- **Full Docker + PostGIS Mode:**
  ```bash
  docker compose up -d --build
  npm --prefix backend run seed
  ```

### 3. Run Mobile App (Flutter)
```bash
cd mobile
flutter pub get
flutter run -d chrome   # Quick browser preview (or `flutter run` on Android/iOS device)
```

### 4. Automated Tests
```bash
npm --prefix backend run build
npm --prefix backend test          # Integration + E2E demo flow tests (mocked upstream, 0 quota used)
npm --prefix web run build         # Production Next.js TypeScript & bundle verification
cd mobile && flutter test          # Geofence Haversine, polygon, 150m hysteresis & overlap unit tests
```

---

## Repository Structure & Specification Docs

| Path | Description |
| :--- | :--- |
| **[PRD.md](./PRD.md)** | Product Requirements, Two-Tier Alert Matrix, Personas, RBAC, and Edge Cases |
| **[ARCHITECTURE.md](./ARCHITECTURE.md)** | System Design, MAGMA/BMKG Ingestion, Geohash-6 Cache, PostGIS DDL, and Native Alarm Blueprints |
| **[DESIGN.md](./DESIGN.md)** | Bilingual (`ID`/`EN`) Design Tokens, Mobile Wireframes, and Dark GIS Dashboard Specs |
| **[EXECUTION.md](./EXECUTION.md)** | Phased Execution Plan (Phase 0 – Phase 7) and Requirements Traceability Matrix |
| **[API_INTEGRATION.md](./API_INTEGRATION.md)** | External API Integration, Authentication Cooldowns, Endpoints & Rate-Limit Documentation |
| `backend/` | Fastify + TypeScript + PostgreSQL/PostGIS + Socket.IO + FCM |
| `web/` | Next.js 15 + Tailwind CSS + Leaflet / `leaflet-draw` Command-Center GIS |
| `mobile/` | Flutter App + Kotlin (`AlarmBridge.kt`) & Swift (`AlarmBridge.swift`) Silent-Mode Bridges |
| `scripts/verify-magma-once.mjs` | Safe 2-request live smoke check for MAGMA Stakeholder API v2 credentials |
