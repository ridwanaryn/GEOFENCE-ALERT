# GEOFENCE-ALERT

**Location-Based Automatic Hazard Radius Warning System** — A proactive geohazard warning platform combining an offline-capable Citizen Mobile App (Android/iOS) with a Command-Center Web Dashboard for BPBD and Disaster Response Volunteers.

## Documentation & Specifications

- **[PRD.md](./PRD.md)** — Product Requirements, Two-Tier Alert Matrix, Personas & RBAC, and 3-Minute Demo Script.
- **[ARCHITECTURE.md](./ARCHITECTURE.md)** — System Architecture, MAGMA/BMKG Ingestion & Geohash-6 Caching, PostGIS Schema, REST/WebSocket Contracts, and Native Silent-Mode Bypass Blueprints.
- **[DESIGN.md](./DESIGN.md)** — Bilingual (`ID` / `EN`) UI/UX Design System, Color Tokens, Mobile Takeover Wireframes, and Dark GIS Dashboard Specs.
- **[EXECUTION.md](./EXECUTION.md)** — Phased Implementation Roadmap (Phase 0 – Phase 7) with Testable Success Criteria.

## Monorepo Structure

```text
GEOFENCE-ALERT/
├── PRD.md
├── ARCHITECTURE.md
├── DESIGN.md
├── EXECUTION.md
├── docker-compose.yml        # PostgreSQL + PostGIS, Fastify Backend, Next.js Web
├── backend/                  # Node.js + TypeScript + Fastify + PostGIS + Socket.IO
├── mobile/                   # Flutter (Android / iOS) + Native Silent-Mode Alarm Bridges
└── web/                      # Next.js + Tailwind + React-Leaflet Command-Center GIS
```

## Quickstart (Local Infrastructure)

1. Copy environment variables:
   ```bash
   cp .env.example .env
   ```
2. Start PostgreSQL + PostGIS, Backend, and Web Dashboard:
   ```bash
   docker compose up -d
   ```
3. See [EXECUTION.md](./EXECUTION.md) for phased development and verification steps.
