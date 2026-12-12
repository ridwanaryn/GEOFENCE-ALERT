# UI/UX Design Specification: GEOFENCE-ALERT

**Version:** 1.0 (MVP / Hackathon Prototype Specification)  
**Date:** December 12, 2026  
**Platforms:** Mobile App (Flutter Android & iOS) · Web Admin Dashboard (Next.js)  
**Languages:** Bahasa Indonesia (Primary) + English (`id` / `en`)  

---

## 1. Design Philosophy & Accessibility Principles

### 1.1 Calm-to-Crisis Visual Transformation
- **Safe State (Map-First Clarity):** During normal conditions, the Citizen Mobile App stays calm, clean, and non-intrusive (Light/Dark adaptive) so users trust the app to run 24/7 in the background.
- **Crisis State (Unmistakable Takeover):** When a **Tier 1 Critical Breach** occurs, the interface undergoes an immediate high-contrast **crimson full-screen takeover**, removing navigation clutter and surfacing only four life-critical elements: *What & Where*, *Distance to Danger*, *Slide-to-Silence*, and *Evacuation Instructions / 1-Tap SOS*.
- **Command-Center GIS (BPBD Web Dashboard):** Built in a high-density **dark tactical GIS theme** (`Carto Dark Matter`) engineered for 24/7 monitoring rooms where bright hazard circles, WMS overlays, and pulsing SOS beacons must pop off the map without eye strain.

### 1.2 Stress-Resilient Ergonomics & Accessibility
- **WCAG AAA Contrast in Emergencies:** Critical alarm text (`#FFFFFF` on `#B91C1C` / `#991B1B`) maintains contrast ratios **≥ 7:1** for outdoor sunlight and smoke/ash visibility.
- **Panic-Safe Tap Targets:** All emergency CTAs (*Slide to Silence*, *1-Tap SOS*, *Safety Guidelines*) have a minimum height of **56 dp** (mobile) or **44 px** (web) with generous spacing to prevent mis-taps while running or trembling.
- **Accidental-Dismissal Prevention:** Silencing a Tier 1 siren requires a deliberate horizontal **Slide-to-Silence** gesture, and triggering SOS uses a **3-second cancelable countdown** (preventing pocket dials).
- **Reduced Motion Fallback:** Respects OS `prefers-reduced-motion`; pulsing siren animations fall back to static high-contrast borders when reduced motion is enabled.

### 1.3 Official PVMBG / Badan Geologi Terminology Glossary
UI labels always pair clear plain-language warnings with official Indonesian geological levels:
- **Level I (Normal):** *Normal — Aktivitas Dasar* (Emerald)
- **Level II (Waspada):** *Waspada — Peningkatan Aktivitas* (Amber — Tier 2 Advisory)
- **Level III (Siaga):** *Siaga — Bahaya Meningkat, Jauhi Radius* (Orange/Red — Tier 1 Critical)
- **Level IV (Awas):** *Awas — Evakuasi Segera!* (Crimson — Tier 1 Critical)

---

## 2. Design System & Visual Tokens

### 2.1 Color Palette

#### Semantic Hazard & Alert Tokens (Shared Mobile & Web)
| Token Name | Hex | Usage |
| :--- | :--- | :--- |
| `--hazard-normal` | `#10B981` | Level I Normal volcano marker, Safe status pill (`AMAN`) |
| `--hazard-advisory` | `#F59E0B` | Tier 2 Advisory (Level II Waspada, Static High Landslide zone) |
| `--hazard-siaga` | `#F97316` | Level III Siaga volcano marker & warning accent |
| `--hazard-critical` | `#DC2626` | Tier 1 Critical Siren takeover, Level IV Awas, active VEN eruption, M≥5.0 quake |
| `--hazard-critical-deep` | `#7F1D1D` | Full-screen Critical Takeover background gradient base |
| `--hazard-landslide` | `#B45309` | Landslide (*Gerakan Tanah*) susceptibility indicator |
| `--hazard-quake` | `#9333EA` | Seismic epicenter / earthquake ring accent (switches to `#DC2626` when M≥5.0 critical) |
| `--sos-beacon` | `#FF1E42` | Pulsing SOS distress beacon & 1-Tap SOS button |

#### Citizen Mobile Surface Tokens (Adaptive Light / Dark)
| Token | Light Mode | Dark Mode | Usage |
| :--- | :--- | :--- | :--- |
| `--mob-bg` | `#F8FAFC` | `#0B1120` | Scaffold & sheet background |
| `--mob-surface` | `#FFFFFF` | `#111827` | Floating cards, bottom sheet, guideline cards |
| `--mob-text-primary` | `#0F172A` | `#F8FAFC` | Headings & primary instructions |
| `--mob-text-muted` | `#475569` | `#94A3B8` | Metadata, coordinates, timestamps |
| `--mob-border` | `#E2E8F0` | `#1E293B` | Card dividers & input outlines |

#### BPBD Command-Center Web Tokens (Dark GIS Default)
| Token | Hex | Usage |
| :--- | :--- | :--- |
| `--web-canvas` | `#090D16` | App shell & top KPI bar |
| `--web-panel` | `#111827` | Collapsible breach/SOS feed & inspector drawer |
| `--web-panel-elevated` | `#1E293B` | Hover states, modals, input fields |
| `--web-border` | `#263248` | Subtle 1px tactical panel dividers |
| `--web-text-primary` | `#F1F5F9` | Primary data & headers |
| `--web-accent` | `#38BDF8` | Interactive GIS tools, active filter tabs |

### 2.2 Typography Scale
- **UI Font:** `Plus Jakarta Sans` (fallback `Inter`, `system-ui`) — crisp legibility for Bahasa Indonesia diacritics and multi-line evacuation instructions.
- **Technical / Telemetry Font:** `JetBrains Mono` (tabular numerals) — used for GPS coordinates (`-7.5420°, 110.4460°`), distances (`3.2 km`), earthquake magnitudes (`M 6.2`), and ISO timestamps.

| Role | Size / Weight | Line Height | Usage |
| :--- | :--- | :--- | :--- |
| **Takeover Hero** | `28px / 800` | `1.15` | `"BAHAYA ERUPSI — LEVEL IV (AWAS)"` |
| **Screen Title** | `20px / 700` | `1.25` | Hazard detail headers, Dashboard section titles |
| **Card Title** | `16px / 600` | `1.35` | Volcano name, Guideline section title |
| **Body / SOP** | `15px / 400` | `1.55` | Official Badan Geologi `rekomendasi` & Do/Don't items |
| **Telemetry Mono** | `13px / 600` | `1.30` | `4.12 km from crater · Updated 12:39 WIB` |
| **Micro / Badge** | `11px / 700` | `1.20` | Status pills (`SIAGA`, `OPEN`, `OFFLINE CACHE`) |

### 2.3 Map Marker & Geofence Styling
- **Tier 1 Critical Radius:** Solid `2.5px` stroke (`#DC2626`), translucent radial fill (`rgba(220, 38, 38, 0.20)`), subtle animated outward pulse on active VEN/BPBD Critical zones.
- **Tier 2 Advisory Radius:** Dashed `2px` stroke (`#F59E0B`, `dashArray: [6, 6]`), fill (`rgba(245, 158, 11, 0.12)`).
- **MAGMA WMS Layer Overlay:** Rendered at `0.55` opacity above basemap tiles and beneath custom vector hazard rings.
- **SOS Beacon (Web Map):** `#FF1E42` core dot with concentric expanding radar ring animation; displays `OPEN` / `DISPATCHED` tag on hover.

---

## 3. Mobile App Information Architecture & Screen Specifications

### Navigation Structure
- **Root:** Map-First Home Screen (with persistent top Status Pill and Bottom Sheet).
- **Modal / Stack Flows:**
  1. First-Launch Permission Wizard (one-time onboarding).
  2. **Tier 1 Full-Screen Critical Alarm Takeover** (launched automatically via local engine / Android Full-Screen Intent).
  3. **Official Badan Geologi Guidelines Sheet/Screen** (accessible from Home, Advisory Banner, or Alarm Takeover).
  4. **1-Tap SOS Countdown & Active Beacon Screen**.
  5. **Settings, Optional SOS Profile & Demo GPS Simulator Drawer**.

---

### 3.1 Onboarding & Permission Wizard
- **Purpose:** Guarantee silent-mode alarm & background GPS reliability before the user ever reaches the map, with zero account/login friction.
- **Steps (3-Screen Horizontal Stepper):**
  1. **Welcome & Offline Protection:** Explains zero-login privacy (`device_id` stays anonymous unless SOS is pressed) + language selector (`Bahasa Indonesia` / `English`).
  2. **Background Location (`Always Allow`):** Visual illustration showing why continuous background GPS is needed when the app is minimized in a pocket/backpack.
  3. **Emergency Alarm Override:** Guides granting Notifications, Android `Full-Screen Intent` / `Do Not Disturb` / `Battery Optimization Exemption` (or iOS Critical Alerts / Time-Sensitive). Includes an interactive **"🔊 Test Alarm Sound (Silent-Mode Check)"** button.

---

### 3.2 Home Screen — Map-First Safe State

```text
+------------------------------------------+
| [🟢 AMAN · GPS Aktif]      [WMS] [⚙️/🧪] |  <- Floating Status Pill + Layer/Sim Toggle
|                                          |
|          OpenStreetMap / Carto           |
|       +   MAGMA WMS Hazard Overlay       |
|                                          |
|              (  🌋 Merapi )              |  <- 7km Red Ring (Level IV)
|                   (📍 You)               |
|                                          |
|                        [ 🆘 KIRIM SOS ]  |  <- Floating 56dp High-Contrast SOS FAB
+------------------------------------------+
|  ───                                     |  <- Draggable Bottom Sheet
|  Bahaya Terdekat · 14.2 km dari Merapi   |
|  [ Merapi · Level IV Awas · 14.2 km  > ] |
|  [ Zona Longsor: Rendah (Aman)         ] |
|  [ 📖 Panduan Keselamatan Badan Geologi] |
|  Sinkronisasi terakhir: 2 mnt lalu (Live)|
+------------------------------------------+
```

- **States:**
  - **Safe (`AMAN`):** Emerald pill, calm map, nearby hazards sorted by distance.
  - **Offline Mode:** Top sub-badge `"Mode Offline · Geofence Lokal Aktif"` (local SQLite snapshot active).
  - **Tier 2 Advisory Active (`WASPADA`):** Top pill turns **Amber (`#F59E0B`)** with expandable warning bar (non-blocking, respects silent mode) showing e.g. `"Anda memasuki Zona Rawan Gerakan Tanah Tinggi"` + 1-tap **"Lihat Panduan"**.

---

### 3.3 Full-Screen Critical Alarm Takeover (Tier 1)

Triggered automatically when entering Level III Siaga (5 km), Level IV Awas (7 km), Active VEN Eruption (10 km), Earthquake M ≥ 5.0 (50 km), or BPBD Critical Zone.

```text
+==========================================+
| ▓▓▓ 🚨 PERINGATAN BAHAYA KRITIS 🚨 ▓▓▓ |  <- Pulsing Crimson (#991B1B -> #DC2626)
|                                          |
|   [ LEVEL IV · AWAS ]   [ SIRINE AKTIF ] |
|                                          |
|        GUNUNG MERAPI (ERUPSI / AWAS)     |
|                                          |
|     ┌──────────────────────────────┐     |
|     │  JARAK ANDA:   3.20 km       │     |  <- JetBrains Mono 24px
|     │  BATAS AMAN: > 7.00 km       │     |
|     └──────────────────────────────┘     |
|                                          |
|   INSTRUKSI RESMI BADAN GEOLOGI (PVMBG): |
|   • Segera menjauh dari radius 7 km      |
|     dari puncak kawah.                   |
|   • Hindari alur sungai berhulu puncak   |
|     (potensi awan panas & lahar).        |
|                                          |
|   [ 📖 BUKA PANDUAN EVAKUASI LENGKAP ]   |  <- 56dp Secondary White-Outline CTA
|                                          |
|   [ 🆘 KIRIM SINYAL DARURAT SOS      ]   |  <- 56dp #FF1E42 High-Contrast CTA
|                                          |
|   ┌──────────────────────────────────┐   |
|   │ >>> GESER UNTUK MATIKAN SIRINE   │   |  <- 60dp Slide-to-Silence Control
|   └──────────────────────────────────┘   |
+==========================================+
```

- **Post-Silence State:** Sliding to silence stops audio for **15 minutes** and returns to the Map Home with a **locked, non-dismissible crimson top banner**: `"⚠️ MASIH DI ZONA BAHAYA (3.2 km) · Sirine dijeda 14:52"` with a **"Bunyikan Lagi / Guidelines / SOS"** quick action.

---

### 3.4 Official Badan Geologi Safety Guidelines Screen
- **Header:** Hazard category tabs (`Gunung Api`, `Gempa Bumi`, `Tsunami`, `Tanah Longsor`) + Attribution Badge (`Sumber: Badan Geologi PVMBG / BMKG · Tersedia Offline`).
- **Layout:**
  1. **Live PVMBG Advisory Card** (if inside/near an active volcano or quake): renders exact synced `rekomendasi` bullet list.
  2. **DO's Card (Emerald accent):** Actionable immediate steps (e.g., *Gunakan masker/kain basah, lindungi mata, ikuti arahan BPBD*).
  3. **DON'Ts Card (Crimson accent):** Explicit prohibitions (e.g., *Jangan mendekati lembah sungai berhulu di kawah saat hujan*).

---

### 3.5 1-Tap SOS Confirmation & Active Beacon Screen
- **Countdown Modal:** Full-focus dark overlay with a 3-second circular ring countdown: `"Mengirim SOS ke BPBD dalam 3... [BATALKAN]"`.
- **Active Beacon State:** Displays live GPS coordinates (`-7.5681, 110.4452`), attached optional profile badge, and real-time delivery status pill:
  - `MENGIRIM...` → `TERSIMPAN OFFLINE (Menunggu Sinyal)` *(shows **"Kirim via SMS Darurat"** fallback button)* → `DITERIMA BPBD (OPEN)` → `RELAWAN MERESPON (DISPATCHED)`.

---

### 3.6 Settings, Optional SOS Profile & Demo GPS Simulator Drawer
- **Language Toggle:** `Bahasa Indonesia (ID)` / `English (EN)`.
- **Optional SOS Profile Form:** Name, Phone Number, Blood Type, Medical Condition, Emergency Contact (explicitly labeled: *"Disimpan lokal; hanya dikirim ke BPBD saat Anda menekan SOS"*).
- **Demo GPS Simulator Drawer (🧪):**
  - Toggle switch: `Gunakan Lokasi Simulasi (Demo Mode)`.
  - One-tap scenario buttons:
    - `🌋 Merapi (3.2 km — Level IV Awas)`
    - `🌋 Semeru (Aktif VEN Erupsi — 6 km)`
    - `📉 Gempa M 6.2 (20 km dari Episenter)`
    - `⛰️ Majalengka (Zona Longsor Tinggi)`
    - `🟢 Lokasi Aman (Reset / Keluar Zona)`
  - Custom `Lat / Lng` numeric inputs + *"Tap Map to Teleport"* mode.

---

## 4. BPBD & Volunteer Web Admin Dashboard Specifications

### 4.1 Login Screen
- Centered dark glassmorphic card on a subtle dark Indonesia topographic backdrop.
- Email & Password fields + quick-fill demo credential buttons for hackathon judges (`Admin BPBD` vs `Relawan / Volunteer`).

### 4.2 Command-Center GIS Workspace Layout

```text
+-----------------------------------------------------------------------------------+
| 🛡️ GEOFENCE-ALERT BPBD   [🔥 4 Gunung >=II] [⚠️ 12 Pelanggaran] [🆘 3 SOS Aktif] |
| [Feed: MAGMA/BMKG ● LIVE]                     [Admin BPBD ▾] [ID | EN] [🧪 Demo]  |
+----------------------+---------------------------------------+--------------------+
| LIVE FEED & TRIAGE   |                                       | ZONE / SOS DETAIL  |
| [SOS (3)] [Breach]   |      FULL-BLEED DARK GIS MAP          |                    |
|----------------------|      (Carto Dark Matter + MAGMA WMS)  | SOS #8f2a · OPEN   |
| 🆘 SOS · -7.56,110.4 |                                       | Zone: Merapi (7km) |
|    Merapi · 2m lalu  |   ○ 7km Merapi (Awas)                 | Loc: -7.568,110.44 |
|    [OPEN]            |     ● Breach  🆘 Pulsing Beacon       | Batt: 34%          |
|----------------------|                                       | Profile:           |
| 🆘 SOS · -8.14,112.9 |   [Draw Circle] [Draw Polygon]        |  Budi S. (Gol O)   |
|    Semeru · 9m lalu  |   [Toggle WMS Landslide Layer]        |                    |
|    [DISPATCHED]      |                                       | [1. Acknowledge]   |
|----------------------|                                       | [2. Dispatch Team] |
| ⚠️ Breach · Level IV |                                       | [3. Resolve]       |
|    Merapi · 4m lalu  |                                       | Notes: [________]  |
+----------------------+---------------------------------------+--------------------+
```

### 4.3 BPBD Admin Controls (`BPBD_ADMIN` Role)
1. **Volcano Radius Override Modal:** Clicking any volcano circle opens an inspector with current MAGMA `ga_status`, official `rekomendasi`, a slider/input for `Override Radius (km)`, tier override dropdown, and **"Simpan & Push ke Ponsel"** button.
2. **Custom Danger Zone Creator (`leaflet-draw`):** Admin draws a circle or polygon directly on the map, selects `Tier 1 (CRITICAL)` or `Tier 2 (ADVISORY)`, writes bilingual instructions, sets expiry (e.g., `6h`, `24h`, `7d`), and publishes live.
3. **Manual Broadcast Composer:** Modal to write a Title + Message (`ID`/`EN`), pick Tier (`CRITICAL` / `ADVISORY`), select target province or custom zone, and dispatch immediately via FCM + WebSocket.
4. **Demo Scenario Controller (`🧪 Demo`):** Header popover allowing the presenter to trigger backend-wide synthetic scenarios (`Simulate Merapi Eruption`, `Simulate M 6.2 Quake`, `Reset All Demo Data`) visible across both the Web map and all connected Mobile devices.

### 4.4 Volunteer SOS Triage Console (`VOLUNTEER` & `BPBD_ADMIN` Roles)
- Real-time prioritized queue sorted by `OPEN` incidents first, then recency.
- Clicking an SOS row pans/zooms the GIS map to the exact coordinate and opens the Right Inspector Drawer with:
  - Citizen optional profile (Name, Phone, Blood Type, Medical Note, Emergency Contact).
  - Battery percentage & GPS accuracy (`±12 m`).
  - Linear status progression buttons: **`Acknowledge`** → **`Dispatch Team`** → **`Mark Resolved`**, plus a timestamped field-notes log.

---

## 5. Bilingual Microcopy Reference (`ID` / `EN`)

| UI Element | Bahasa Indonesia (`id` — Primary) | English (`en`) |
| :--- | :--- | :--- |
| **Safe Status Pill** | `AMAN · Pemantauan Aktif` | `SAFE · Monitoring Active` |
| **Advisory Banner** | `WASPADA · Anda berada di zona rawan` | `ADVISORY · You are in a hazard-prone zone` |
| **Critical Takeover Title** | `BAHAYA KRITIS · SEGERA MENJAUH` | `CRITICAL DANGER · EVACUATE ZONE` |
| **Slide-to-Silence** | `Geser untuk matikan sirine` | `Slide to silence siren` |
| **Guidelines CTA** | `Panduan Keselamatan Badan Geologi` | `Badan Geologi Safety Guidelines` |
| **SOS Button** | `KIRIM SOS DARURAT` | `SEND EMERGENCY SOS` |
| **SOS Countdown** | `Mengirim SOS dalam 3 detik... Ketuk untuk batal` | `Sending SOS in 3s... Tap to cancel` |
| **Offline Outbox Notice** | `Tersimpan Offline · Akan dikirim saat sinyal kembali` | `Saved Offline · Will send when signal returns` |
| **Background GPS Prompt** | `Izinkan lokasi "Selalu Izinkan" agar peringatan berbunyi meski layar mati.` | `Allow "Always" location so alarms trigger even when screen is off.` |
| **Silent-Mode Bypass Prompt** | `Izinkan alarm darurat berbunyi meski ponsel dalam mode Senyap / Jangan Ganggu.` | `Allow emergency alarms to sound even in Silent / Do Not Disturb mode.` |
