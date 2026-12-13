'use client';

import {
  Layers,
  LogOut,
  Megaphone,
  ShieldAlert,
  Siren,
  SlidersHorizontal,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertToastStack, playDashboardChime, ToastNotice } from '@/components/AlertToast';
import { BreachSosFeed } from '@/components/BreachSosFeed';
import { BroadcastComposer } from '@/components/BroadcastComposer';
import { DemoController } from '@/components/DemoController';
import { FeedHealthPopover } from '@/components/FeedHealthPopover';
import { ZoneOverrideModal } from '@/components/ZoneOverrideModal';
import {
  clearSession,
  deleteZone,
  fetchBreaches,
  fetchOverview,
  fetchSosIncidents,
  fetchZonesGeoJson,
  getStoredSession,
  updateSosStatus,
} from '@/lib/api';
import { Locale, WEB_COPY } from '@/lib/i18n';
import { useDashboardSocket } from '@/lib/socket';
import { BreachItem, DashboardUser, HazardZoneFeature, OverviewResponse, SosItem, SosStatus } from '@/lib/types';

const HazardMap = dynamic(() => import('@/components/HazardMap'), { ssr: false });

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<DashboardUser | null>(null);
  const [locale, setLocale] = useState<Locale>('id');
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [zones, setZones] = useState<HazardZoneFeature[]>([]);
  const [breaches, setBreaches] = useState<BreachItem[]>([]);
  const [sosList, setSosList] = useState<SosItem[]>([]);
  const [activeTab, setActiveTab] = useState<'SOS' | 'BREACHES'>('SOS');
  const [showWms, setShowWms] = useState(false);
  const [focusCoords, setFocusCoords] = useState<[number, number] | null>(null);
  const [selectedZone, setSelectedZone] = useState<HazardZoneFeature | null>(null);
  const [selectedSos, setSelectedSos] = useState<SosItem | null>(null);
  const [overrideModalZone, setOverrideModalZone] = useState<HazardZoneFeature | null>(null);
  const [pendingShape, setPendingShape] = useState<{
    kind: 'circle' | 'polygon';
    lat: number;
    lng: number;
    radiusM: number;
    polygon: { type: 'Polygon'; coordinates: number[][][] } | null;
  } | null>(null);
  const [broadcastOpen, setBroadcastOpen] = useState(false);
  const [notesDraft, setNotesDraft] = useState('');
  const [offlineFallback, setOfflineFallback] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [toasts, setToasts] = useState<ToastNotice[]>([]);
  const soundRef = useRef(true);
  soundRef.current = soundEnabled;

  const t = WEB_COPY[locale];
  const isAdmin = user?.role === 'BPBD_ADMIN';

  const loadAll = useCallback(async () => {
    try {
      const [ov, zn, br, ss] = await Promise.all([
        fetchOverview(),
        fetchZonesGeoJson(),
        fetchBreaches(),
        fetchSosIncidents(),
      ]);
      setOverview(ov);
      setZones(zn.features);
      setBreaches(br.breaches);
      setSosList(ss.incidents);
      setOfflineFallback(false);
    } catch {
      setOfflineFallback(true);
    }
  }, []);

  useEffect(() => {
    const { token, user: storedUser } = getStoredSession();
    if (!token || !storedUser) {
      router.replace('/login');
      return;
    }
    setUser(storedUser);
    void loadAll();
  }, [router, loadAll]);

  useDashboardSocket(
    {
      onBreachNew: () => void loadAll(),
      onSosCreated: (raw) => {
        const p = raw as { id?: string; hazard_name?: string; lat?: number; lng?: number };
        if (soundRef.current) playDashboardChime();
        setToasts((prev) => [
          {
            id: p.id ?? String(Date.now()),
            kind: 'SOS',
            title: '🆘 SINYAL SOS BARU',
            body: p.hazard_name ? `Lokasi dekat ${p.hazard_name}` : 'Sinyal darurat baru diterima.',
            lat: p.lat,
            lng: p.lng,
          },
          ...prev.slice(0, 3),
        ]);
        void loadAll();
      },
      onSosUpdated: () => void loadAll(),
      onZoneUpdated: () => void loadAll(),
      onBroadcastSent: (raw) => {
        const p = raw as { id?: string; title_id?: string; body_id?: string };
        if (soundRef.current) playDashboardChime();
        setToasts((prev) => [
          {
            id: p.id ?? String(Date.now()),
            kind: 'BROADCAST',
            title: p.title_id ?? 'Siaran Darurat Dikirim',
            body: p.body_id ?? '',
          },
          ...prev.slice(0, 3),
        ]);
        void loadAll();
      },
    },
    Boolean(user),
  );

  const handleSelectZone = useCallback((zone: HazardZoneFeature) => {
    setSelectedSos(null);
    setSelectedZone(zone);
    setFocusCoords([zone.properties.lat, zone.properties.lng]);
  }, []);

  const handleSelectSos = useCallback((sos: SosItem) => {
    setSelectedZone(null);
    setSelectedSos(sos);
    setNotesDraft(sos.volunteer_notes ?? sos.volunteerNotes ?? '');
    setFocusCoords([sos.lat, sos.lng]);
  }, []);

  const handleSosTransition = async (status: SosStatus) => {
    if (!selectedSos) return;
    const res = await updateSosStatus(selectedSos.id, { status, volunteer_notes: notesDraft });
    setSelectedSos(res.incident);
    await loadAll();
  };

  if (!user) return null;

  const openSosCount = sosList.filter((s) => s.status !== 'RESOLVED').length;

  return (
    <div className="h-screen w-screen flex flex-col bg-canvas text-zinc-900 overflow-hidden">
      {/* Multi-hazard top accent bar */}
      <div className="h-1 w-full shrink-0 bg-gradient-to-r from-red-600 via-amber-500 to-teal-500" />

      {/* Top KPI Command Bar */}
      <header className="relative z-[1100] h-14 shrink-0 bg-command border-b border-commandBorder text-zinc-100 px-4 flex items-center justify-between gap-4 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-red-600 to-orange-500 flex items-center justify-center text-white shadow-sm">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-bold tracking-wide text-white">GEOFENCE-ALERT</p>
            <p className="text-[10px] font-mono text-zinc-400">
              {user.role} · {user.full_name}
            </p>
          </div>
        </div>

        <div className="hidden lg:flex items-center gap-2.5 text-xs font-mono">
          <span className="px-2.5 py-1 rounded-md bg-amber-500/15 border border-amber-400/35 text-amber-300">
            🌋 {overview?.kpis.active_volcanoes_waspada_plus ?? zones.length} {t.activeVolcanoes}
          </span>
          <span className="px-2.5 py-1 rounded-md bg-orange-500/15 border border-orange-400/35 text-orange-300">
            ⚠️ {overview?.kpis.recent_breaches ?? breaches.length} {t.activeBreaches}
          </span>
          <span className="px-2.5 py-1 rounded-md bg-rose-500/20 border border-rose-400/45 text-rose-200">
            🆘 {openSosCount} {t.openSos}
          </span>
          <FeedHealthPopover overview={overview} offlineFallback={offlineFallback} />
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSoundEnabled((v) => !v)}
            className="p-1.5 rounded-lg bg-commandElev border border-commandBorder text-zinc-200 hover:bg-zinc-700 hover:text-white transition"
            title={soundEnabled ? 'Mute SOS Chime' : 'Enable SOS Chime'}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4 text-accentLight" /> : <VolumeX className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => setShowWms((v) => !v)}
            className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition ${
              showWms
                ? 'bg-teal-500/25 border-teal-400/60 text-teal-200'
                : 'bg-commandElev border-commandBorder text-zinc-200 hover:bg-zinc-700'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{t.toggleWms}</span>
          </button>

          {isAdmin && (
            <>
              <button
                type="button"
                onClick={() => setBroadcastOpen(true)}
                className="px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-500 hover:to-rose-500 text-white text-xs font-semibold flex items-center gap-1.5 shadow-sm transition"
              >
                <Megaphone className="w-3.5 h-3.5" />
                <span className="hidden md:inline">{t.broadcastBtn}</span>
              </button>
              <DemoController onApplied={() => void loadAll()} />
            </>
          )}

          <button
            type="button"
            onClick={() => setLocale(locale === 'id' ? 'en' : 'id')}
            className="px-2 py-1.5 rounded-lg bg-commandElev border border-commandBorder text-xs font-mono text-zinc-200 hover:bg-zinc-700 transition"
          >
            {locale.toUpperCase()}
          </button>

          <button
            type="button"
            onClick={() => {
              clearSession();
              router.replace('/login');
            }}
            className="p-1.5 rounded-lg bg-commandElev border border-commandBorder text-zinc-200 hover:bg-zinc-700 hover:text-white transition"
            title={t.logout}
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {offlineFallback && (
        <div className="bg-amber-50 border-b border-amber-300 px-4 py-1.5 text-xs text-amber-900 font-mono">
          {t.offlineBanner}
        </div>
      )}

      {/* 3-Column Command Workspace */}
      <div className="flex-1 flex min-h-0">
        <BreachSosFeed
          locale={locale}
          activeTab={activeTab}
          onTabChange={setActiveTab}
          sosList={sosList}
          breaches={breaches}
          selectedSosId={selectedSos?.id ?? null}
          onSelectSos={handleSelectSos}
          onFocusCoords={(lat, lng) => setFocusCoords([lat, lng])}
        />

        <main className="flex-1 relative min-w-0 isolate z-0">
          <HazardMap
            zones={zones}
            breaches={breaches}
            sosList={sosList}
            showWms={showWms}
            isAdmin={isAdmin}
            focusCoords={focusCoords}
            onSelectZone={handleSelectZone}
            onSelectSos={handleSelectSos}
            onDrawCreated={(shape) => setPendingShape(shape)}
          />
          {showWms && (
            <div className="absolute bottom-4 left-4 z-[400] bg-white/95 border border-teal-300 rounded-lg px-3 py-2 text-xs text-zinc-800 flex items-center gap-3 shadow-lg backdrop-blur">
              <span>
                WMS Aktif: <span className="font-mono font-semibold text-teal-700">PVMBG Jabar_Zonasi</span> (Jawa Barat)
              </span>
              <button
                type="button"
                onClick={() => setFocusCoords([-6.9, 107.6])}
                className="px-2.5 py-1 rounded bg-teal-600 hover:bg-teal-700 text-white font-semibold transition"
              >
                {locale === 'id' ? 'Fokus Jawa Barat' : 'Focus West Java'}
              </button>
            </div>
          )}
        </main>

        {/* Right Contextual Inspector Drawer */}
        <aside className="w-80 shrink-0 bg-panel border-l border-borderline text-zinc-900 p-4 overflow-y-auto">
          <p className="text-[11px] font-mono font-semibold uppercase tracking-wider text-zinc-500 mb-3">
            {t.inspectorTitle}
          </p>

          {!selectedZone && !selectedSos && (
            <div>
              <p className="text-xs text-zinc-600 leading-relaxed">{t.selectPrompt}</p>
              <div className="bg-elevated border border-borderline rounded-xl p-3.5 mt-4 space-y-2.5">
                <p className="text-[11px] font-mono font-semibold uppercase tracking-wider text-zinc-600">
                  {locale === 'id' ? 'Legenda Peta Bahaya' : 'Hazard Map Legend'}
                </p>
                <div className="space-y-2 text-xs text-zinc-700">
                  <div className="flex items-center gap-2.5">
                    <span className="w-3 h-3 rounded-full bg-[#DC2626] shrink-0" />
                    <span>{locale === 'id' ? 'Kritis / Awas (Level IV)' : 'Critical / Warning (Level IV)'}</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span className="w-3 h-3 rounded-full bg-[#EA580C] shrink-0" />
                    <span>{locale === 'id' ? 'Siaga (Level III)' : 'Alert (Level III)'}</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span className="w-3 h-3 rounded-full bg-[#D97706] shrink-0" />
                    <span>{locale === 'id' ? 'Waspada / Advisory (Level II)' : 'Advisory (Level II)'}</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span className="w-3 h-3 rounded-full bg-[#7C3AED] shrink-0" />
                    <span>{locale === 'id' ? 'Gempa Bumi (BMKG)' : 'Earthquake (BMKG)'}</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span className="w-3 h-3 rounded-full bg-[#FF1E42] ring-2 ring-rose-300 shrink-0" />
                    <span>{locale === 'id' ? 'Sinyal SOS Warga Aktif' : 'Active Citizen SOS'}</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {selectedZone && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-gradient-to-br from-red-50 to-orange-50/70 border border-red-200">
                <span className="inline-block text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-red-600 text-white">
                  {selectedZone.properties.hazard_type} · {selectedZone.properties.alert_tier}
                </span>
                <h2 className="text-base font-bold text-zinc-900 mt-2">{selectedZone.properties.name}</h2>
                <p className="text-xs font-mono font-medium text-orange-800 mt-1">
                  Radius: {(selectedZone.properties.effective_radius_m / 1000).toFixed(1)} km
                  {selectedZone.properties.override_radius_m ? ' (BPBD Override)' : ''}
                </p>
              </div>

              <div className="p-3 rounded-lg bg-elevated border border-borderline text-xs text-zinc-700 leading-relaxed">
                {locale === 'id'
                  ? selectedZone.properties.rekomendasi_id || selectedZone.properties.official_summary
                  : selectedZone.properties.rekomendasi_en || selectedZone.properties.official_summary}
              </div>

              {isAdmin && (
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => setOverrideModalZone(selectedZone)}
                    className="w-full py-2.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold flex items-center justify-center gap-2 shadow-sm transition"
                  >
                    <SlidersHorizontal className="w-4 h-4" />
                    {t.overrideRadius}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteZone(selectedZone.id);
                      setSelectedZone(null);
                      await loadAll();
                    }}
                    className="w-full py-2.5 rounded-lg bg-red-50 hover:bg-red-100 border border-red-200 text-xs font-semibold text-red-700 flex items-center justify-center gap-2 transition"
                  >
                    <Trash2 className="w-4 h-4" />
                    {locale === 'id' ? 'Nonaktifkan / Hapus Zona' : 'Deactivate Zone'}
                  </button>
                </div>
              )}
            </div>
          )}

          {selectedSos && (
            <div className="space-y-4">
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-sm font-bold text-rose-700">
                  <Siren className="w-4 h-4" />
                  SOS #{selectedSos.id.slice(0, 8)}
                </span>
                <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded bg-white border border-rose-200 text-rose-800">
                  {selectedSos.status}
                </span>
              </div>

              <div className="p-3 rounded-lg bg-elevated border border-borderline text-xs font-mono space-y-1 text-zinc-700">
                <div>Lat/Lng: {selectedSos.lat.toFixed(5)}, {selectedSos.lng.toFixed(5)}</div>
                <div>Battery: {selectedSos.battery_pct ?? selectedSos.batteryPct ?? '?'}%</div>
                <div>Hazard: {selectedSos.hazard_name ?? selectedSos.hazardName ?? '-'}</div>
              </div>

              {(selectedSos.sos_profile ?? selectedSos.sosProfile) && (
                <div className="p-3 rounded-lg bg-amber-50/80 border border-amber-200 text-xs space-y-1 text-zinc-800">
                  <p className="font-semibold text-amber-900">Profil Warga (SOS)</p>
                  <p>Nama: {(selectedSos.sos_profile ?? selectedSos.sosProfile)?.name ?? '-'}</p>
                  <p>Telp: {(selectedSos.sos_profile ?? selectedSos.sosProfile)?.phone ?? '-'}</p>
                  <p>Gol. Darah: {(selectedSos.sos_profile ?? selectedSos.sosProfile)?.blood_type ?? '-'}</p>
                  <p>Catatan: {(selectedSos.sos_profile ?? selectedSos.sosProfile)?.medical_note ?? '-'}</p>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Catatan Relawan</label>
                <textarea
                  rows={3}
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  placeholder={t.notesPlaceholder}
                  className="w-full px-3 py-2 rounded-lg bg-white border border-zinc-300 text-xs text-zinc-900 focus:outline-none focus:border-accent"
                />
              </div>

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => void handleSosTransition('ACKNOWLEDGED')}
                  className="w-full py-2 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 text-xs font-semibold transition"
                >
                  {t.acknowledge}
                </button>
                <button
                  type="button"
                  onClick={() => void handleSosTransition('DISPATCHED')}
                  className="w-full py-2 rounded-lg bg-teal-50 hover:bg-teal-100 border border-teal-300 text-teal-900 text-xs font-semibold transition"
                >
                  {t.dispatch}
                </button>
                <button
                  type="button"
                  onClick={() => void handleSosTransition('RESOLVED')}
                  className="w-full py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm transition"
                >
                  {t.resolve}
                </button>
              </div>
            </div>
          )}
        </aside>
      </div>

      <ZoneOverrideModal
        zone={overrideModalZone}
        pendingShape={pendingShape}
        onClose={() => {
          setOverrideModalZone(null);
          setPendingShape(null);
        }}
        onSaved={() => void loadAll()}
      />

      <BroadcastComposer
        open={broadcastOpen}
        onClose={() => setBroadcastOpen(false)}
        onSent={() => void loadAll()}
      />

      <AlertToastStack
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((item) => item.id !== id))}
        onInspectCoords={(lat, lng) => setFocusCoords([lat, lng])}
      />
    </div>
  );
}
