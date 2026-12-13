'use client';

import {
  AlertTriangle,
  Layers,
  LogOut,
  Megaphone,
  Moon,
  Mountain,
  ShieldAlert,
  Siren,
  SlidersHorizontal,
  Sun,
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
import { useTheme } from '@/lib/theme';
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
  const { theme, toggleTheme } = useTheme();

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
    <div className="h-screen w-screen flex flex-col bg-canvas text-slate-900 dark:text-slate-100 overflow-hidden">
      {/* Top 2-Row Command Header */}
      <header className="relative z-[1100] shrink-0 bg-panel border-b border-borderline px-4 py-2.5 flex flex-col gap-2.5 shadow-sm">
        {/* Row 1: Brand + 4 Two-Line KPI Cards */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-rose-500 to-red-600 shadow-md shadow-rose-950/25 flex items-center justify-center text-white">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-extrabold tracking-wide text-slate-900 dark:text-white">GEOFENCE-ALERT</p>
              <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                {user.role} · {user.full_name}
              </p>
            </div>
          </div>

          <div className="hidden lg:flex items-center gap-2.5">
            <div className="px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 dark:bg-amber-950/35 dark:border-amber-500/40 flex items-center gap-2.5">
              <Mountain className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <div className="leading-tight">
                <p className="text-xs font-extrabold text-amber-900 dark:text-amber-300 font-mono">
                  {overview?.kpis.active_volcanoes_waspada_plus ?? zones.length}
                </p>
                <p className="text-[10px] text-amber-700 dark:text-amber-200/80">{t.activeVolcanoes}</p>
              </div>
            </div>

            <div className="px-3 py-1.5 rounded-xl bg-elevated border border-borderline flex items-center gap-2.5">
              <AlertTriangle className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0" />
              <div className="leading-tight">
                <p className="text-xs font-extrabold text-slate-900 dark:text-white font-mono">
                  {overview?.kpis.recent_breaches ?? breaches.length}
                </p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400">{t.activeBreaches}</p>
              </div>
            </div>

            <div className="px-3 py-1.5 rounded-xl bg-rose-50 border border-rose-200 dark:bg-elevated dark:border-borderline flex items-center gap-2.5">
              <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[9px] font-black tracking-wider">
                SOS
              </span>
              <div className="leading-tight">
                <p className="text-xs font-extrabold text-rose-700 dark:text-white font-mono">{openSosCount}</p>
                <p className="text-[10px] text-rose-600/90 dark:text-slate-400">{t.openSos}</p>
              </div>
            </div>

            <FeedHealthPopover overview={overview} offlineFallback={offlineFallback} />
          </div>
        </div>

        {/* Row 2: Action Toolbar */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setSoundEnabled((v) => !v)}
            className="h-9 w-9 rounded-lg bg-elevated hover:bg-slate-200 dark:hover:bg-slate-800 border border-borderline text-slate-700 dark:text-slate-200 flex items-center justify-center transition"
            title={soundEnabled ? 'Mute SOS Chime' : 'Enable SOS Chime'}
          >
            {soundEnabled ? (
              <Volume2 className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            ) : (
              <VolumeX className="w-4 h-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowWms((v) => !v)}
            className={`h-9 px-3 rounded-lg border text-xs font-semibold flex items-center gap-2 transition ${
              showWms
                ? 'bg-teal-50 border-teal-300 text-teal-800 dark:bg-teal-500/20 dark:border-teal-400/50 dark:text-teal-200'
                : 'bg-elevated hover:bg-slate-200 dark:hover:bg-slate-800 border-borderline text-slate-700 dark:text-slate-200'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>{t.toggleWms}</span>
          </button>

          {isAdmin && (
            <>
              <button
                type="button"
                onClick={() => setBroadcastOpen(true)}
                className="h-9 px-3.5 rounded-lg bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-md shadow-rose-950/20 transition"
              >
                <Megaphone className="w-3.5 h-3.5" />
                <span>{t.broadcastBtn}</span>
              </button>
              <DemoController onApplied={() => void loadAll()} />
            </>
          )}

          <button
            type="button"
            onClick={toggleTheme}
            className="h-9 px-2.5 rounded-lg bg-elevated hover:bg-slate-200 dark:hover:bg-slate-800 border border-borderline text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 transition"
            title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          >
            {theme === 'dark' ? (
              <>
                <Sun className="w-3.5 h-3.5 text-amber-400" />
                <span className="hidden sm:inline">Light</span>
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5 text-indigo-600" />
                <span className="hidden sm:inline">Dark</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setLocale(locale === 'id' ? 'en' : 'id')}
            className="h-9 px-3 rounded-lg bg-elevated hover:bg-slate-200 dark:hover:bg-slate-800 border border-borderline text-xs font-mono font-semibold text-slate-700 dark:text-slate-200 transition"
          >
            {locale.toUpperCase()}
          </button>

          <button
            type="button"
            onClick={() => {
              clearSession();
              router.replace('/login');
            }}
            className="h-9 w-9 rounded-lg bg-elevated hover:bg-slate-200 dark:hover:bg-slate-800 border border-borderline text-slate-700 dark:text-slate-200 flex items-center justify-center transition"
            title={t.logout}
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {offlineFallback && (
        <div className="bg-amber-50 border-b border-amber-300 dark:bg-amber-950/60 dark:border-amber-700/50 px-4 py-1.5 text-xs text-amber-900 dark:text-amber-200 font-mono">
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
            theme={theme}
            focusCoords={focusCoords}
            onSelectZone={handleSelectZone}
            onSelectSos={handleSelectSos}
            onDrawCreated={(shape) => setPendingShape(shape)}
          />
          {showWms && (
            <div className="absolute bottom-4 left-4 z-[400] bg-panel/95 border border-teal-300 dark:border-teal-500/40 rounded-lg px-3 py-2 text-xs text-slate-800 dark:text-slate-200 flex items-center gap-3 shadow-lg backdrop-blur">
              <span>
                WMS Aktif: <span className="font-mono font-semibold text-teal-600 dark:text-teal-400">PVMBG Jabar_Zonasi</span> (Jawa Barat)
              </span>
              <button
                type="button"
                onClick={() => setFocusCoords([-6.9, 107.6])}
                className="px-2.5 py-1 rounded bg-teal-600 hover:bg-teal-500 text-white font-semibold transition"
              >
                {locale === 'id' ? 'Fokus Jawa Barat' : 'Focus West Java'}
              </button>
            </div>
          )}
        </main>

        {/* Right Contextual Inspector Drawer */}
        <aside className="w-80 shrink-0 bg-panel border-l border-borderline text-slate-900 dark:text-slate-100 p-4 overflow-y-auto">
          <p className="text-[11px] font-mono font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">
            {t.inspectorTitle}
          </p>

          {!selectedZone && !selectedSos && (
            <div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{t.selectPrompt}</p>
              <div className="bg-elevated/80 border border-borderline rounded-xl p-4 mt-4 space-y-3">
                <p className="text-[11px] font-mono font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {locale === 'id' ? 'Legenda Peta Bahaya' : 'Hazard Map Legend'}
                </p>
                <div className="space-y-2.5 text-xs text-slate-700 dark:text-slate-200">
                  <div className="flex items-center gap-2.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#EF4444] shrink-0" />
                    <span>{locale === 'id' ? 'Kritis / Awas (Level IV)' : 'Critical / Warning (Level IV)'}</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#F97316] shrink-0" />
                    <span>{locale === 'id' ? 'Siaga (Level III)' : 'Alert (Level III)'}</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#F59E0B] shrink-0" />
                    <span>{locale === 'id' ? 'Waspada / Advisory (Level II)' : 'Advisory (Level II)'}</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#8B5CF6] shrink-0" />
                    <span>{locale === 'id' ? 'Gempa Bumi (BMKG)' : 'Earthquake (BMKG)'}</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#FF1E42] ring-4 ring-rose-500/25 shrink-0" />
                    <span>{locale === 'id' ? 'Sinyal SOS Warga Aktif' : 'Active Citizen SOS'}</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {selectedZone && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 dark:bg-red-950/35 dark:border-red-500/40">
                <span className="inline-block text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-red-600 text-white">
                  {selectedZone.properties.hazard_type} · {selectedZone.properties.alert_tier}
                </span>
                <h2 className="text-base font-bold text-slate-900 dark:text-white mt-2">
                  {selectedZone.properties.name}
                </h2>
                <p className="text-xs font-mono font-medium text-orange-800 dark:text-orange-300 mt-1">
                  Radius: {(selectedZone.properties.effective_radius_m / 1000).toFixed(1)} km
                  {selectedZone.properties.override_radius_m ? ' (BPBD Override)' : ''}
                </p>
              </div>

              <div className="p-3 rounded-lg bg-elevated border border-borderline text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                {locale === 'id'
                  ? selectedZone.properties.rekomendasi_id || selectedZone.properties.official_summary
                  : selectedZone.properties.rekomendasi_en || selectedZone.properties.official_summary}
              </div>

              {isAdmin && (
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => setOverrideModalZone(selectedZone)}
                    className="w-full py-2.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold flex items-center justify-center gap-2 shadow-sm transition"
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
                    className="w-full py-2.5 rounded-lg bg-red-50 hover:bg-red-100 border border-red-200 dark:bg-red-950/40 dark:hover:bg-red-900/50 dark:border-red-500/40 text-xs font-semibold text-red-700 dark:text-red-300 flex items-center justify-center gap-2 transition"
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
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 dark:bg-rose-950/35 dark:border-rose-500/40 flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-sm font-bold text-rose-700 dark:text-rose-300">
                  <Siren className="w-4 h-4" />
                  SOS #{selectedSos.id.slice(0, 8)}
                </span>
                <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded bg-panel border border-rose-200 dark:border-rose-500/40 text-rose-800 dark:text-rose-200">
                  {selectedSos.status}
                </span>
              </div>

              <div className="p-3 rounded-lg bg-elevated border border-borderline text-xs font-mono space-y-1 text-slate-700 dark:text-slate-300">
                <div>Lat/Lng: {selectedSos.lat.toFixed(5)}, {selectedSos.lng.toFixed(5)}</div>
                <div>Battery: {selectedSos.battery_pct ?? selectedSos.batteryPct ?? '?'}%</div>
                <div>Hazard: {selectedSos.hazard_name ?? selectedSos.hazardName ?? '-'}</div>
              </div>

              {(selectedSos.sos_profile ?? selectedSos.sosProfile) && (
                <div className="p-3 rounded-lg bg-amber-50/80 border border-amber-200 dark:bg-amber-950/30 dark:border-amber-500/40 text-xs space-y-1 text-slate-800 dark:text-slate-200">
                  <p className="font-semibold text-amber-900 dark:text-amber-300">Profil Warga (SOS)</p>
                  <p>Nama: {(selectedSos.sos_profile ?? selectedSos.sosProfile)?.name ?? '-'}</p>
                  <p>Telp: {(selectedSos.sos_profile ?? selectedSos.sosProfile)?.phone ?? '-'}</p>
                  <p>Gol. Darah: {(selectedSos.sos_profile ?? selectedSos.sosProfile)?.blood_type ?? '-'}</p>
                  <p>Catatan: {(selectedSos.sos_profile ?? selectedSos.sosProfile)?.medical_note ?? '-'}</p>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Catatan Relawan
                </label>
                <textarea
                  rows={3}
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  placeholder={t.notesPlaceholder}
                  className="w-full px-3 py-2 rounded-lg bg-elevated border border-borderline text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-accent"
                />
              </div>

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => void handleSosTransition('ACKNOWLEDGED')}
                  className="w-full py-2 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 dark:bg-amber-950/40 dark:hover:bg-amber-900/50 dark:border-amber-500/40 dark:text-amber-300 text-xs font-semibold transition"
                >
                  {t.acknowledge}
                </button>
                <button
                  type="button"
                  onClick={() => void handleSosTransition('DISPATCHED')}
                  className="w-full py-2 rounded-lg bg-teal-50 hover:bg-teal-100 border border-teal-300 text-teal-900 dark:bg-teal-950/40 dark:hover:bg-teal-900/50 dark:border-teal-500/40 dark:text-teal-300 text-xs font-semibold transition"
                >
                  {t.dispatch}
                </button>
                <button
                  type="button"
                  onClick={() => void handleSosTransition('RESOLVED')}
                  className="w-full py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-sm transition"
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
