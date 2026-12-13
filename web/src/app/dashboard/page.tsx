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
    <div className="h-screen w-screen flex flex-col bg-canvas text-slate-100 overflow-hidden">
      {/* Top KPI Command Bar */}
      <header className="relative z-[1100] h-14 shrink-0 bg-panel border-b border-borderline px-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-red-600/20 border border-red-500/40 flex items-center justify-center text-red-500">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-bold tracking-wide text-white">GEOFENCE-ALERT</p>
            <p className="text-[10px] font-mono text-slate-400">
              {user.role} · {user.full_name}
            </p>
          </div>
        </div>

        <div className="hidden lg:flex items-center gap-2.5 text-xs font-mono">
          <span className="px-2.5 py-1 rounded-md bg-elevated border border-borderline text-amber-300">
            🌋 {overview?.kpis.active_volcanoes_waspada_plus ?? zones.length} {t.activeVolcanoes}
          </span>
          <span className="px-2.5 py-1 rounded-md bg-elevated border border-borderline text-orange-300">
            ⚠️ {overview?.kpis.recent_breaches ?? breaches.length} {t.activeBreaches}
          </span>
          <span className="px-2.5 py-1 rounded-md bg-red-950/60 border border-red-700/50 text-rose-300">
            🆘 {openSosCount} {t.openSos}
          </span>
          <FeedHealthPopover overview={overview} offlineFallback={offlineFallback} />
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSoundEnabled((v) => !v)}
            className="p-1.5 rounded-lg bg-elevated border border-borderline text-slate-300 hover:text-white"
            title={soundEnabled ? 'Mute SOS Chime' : 'Enable SOS Chime'}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4 text-accent" /> : <VolumeX className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => setShowWms((v) => !v)}
            className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 ${
              showWms
                ? 'bg-sky-600/25 border-accent text-accent'
                : 'bg-elevated border-borderline text-slate-300'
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
                className="px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold flex items-center gap-1.5"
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
            className="px-2 py-1.5 rounded-lg bg-elevated border border-borderline text-xs font-mono text-slate-300"
          >
            {locale.toUpperCase()}
          </button>

          <button
            type="button"
            onClick={() => {
              clearSession();
              router.replace('/login');
            }}
            className="p-1.5 rounded-lg bg-elevated border border-borderline text-slate-400 hover:text-white"
            title={t.logout}
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {offlineFallback && (
        <div className="bg-amber-950/70 border-b border-amber-700/50 px-4 py-1.5 text-xs text-amber-200 font-mono">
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
            <div className="absolute bottom-4 left-4 z-[400] bg-panel/90 border border-accent/50 rounded-lg px-3 py-2 text-xs text-slate-200 flex items-center gap-3 shadow-lg backdrop-blur">
              <span>
                WMS Aktif: <span className="font-mono text-accent">PVMBG Jabar_Zonasi</span> (Jawa Barat)
              </span>
              <button
                type="button"
                onClick={() => setFocusCoords([-6.9, 107.6])}
                className="px-2 py-0.5 rounded bg-sky-600/30 border border-accent/50 text-accent font-semibold hover:bg-sky-600/50"
              >
                {locale === 'id' ? 'Fokus Jawa Barat' : 'Focus West Java'}
              </button>
            </div>
          )}
        </main>

        {/* Right Contextual Inspector Drawer */}
        <aside className="w-80 shrink-0 bg-panel border-l border-borderline p-4 overflow-y-auto">
          <p className="text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-3">
            {t.inspectorTitle}
          </p>

          {!selectedZone && !selectedSos && (
            <p className="text-xs text-slate-500 leading-relaxed">{t.selectPrompt}</p>
          )}

          {selectedZone && (
            <div className="space-y-4">
              <div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-red-600/20 text-red-400 border border-red-500/40">
                  {selectedZone.properties.hazard_type} · {selectedZone.properties.alert_tier}
                </span>
                <h2 className="text-base font-bold text-white mt-2">{selectedZone.properties.name}</h2>
                <p className="text-xs font-mono text-slate-400 mt-1">
                  Radius: {(selectedZone.properties.effective_radius_m / 1000).toFixed(1)} km
                  {selectedZone.properties.override_radius_m ? ' (BPBD Override)' : ''}
                </p>
              </div>

              <div className="p-3 rounded-lg bg-elevated border border-borderline text-xs text-slate-300 leading-relaxed">
                {locale === 'id'
                  ? selectedZone.properties.rekomendasi_id || selectedZone.properties.official_summary
                  : selectedZone.properties.rekomendasi_en || selectedZone.properties.official_summary}
              </div>

              {isAdmin && (
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => setOverrideModalZone(selectedZone)}
                    className="w-full py-2.5 rounded-lg bg-elevated hover:bg-slate-700 border border-borderline text-xs font-semibold text-accent flex items-center justify-center gap-2"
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
                    className="w-full py-2.5 rounded-lg bg-red-950/60 hover:bg-red-900/60 border border-red-700/50 text-xs font-semibold text-red-300 flex items-center justify-center gap-2"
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
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-sm font-bold text-rose-400">
                  <Siren className="w-4 h-4" />
                  SOS #{selectedSos.id.slice(0, 8)}
                </span>
                <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-elevated border border-borderline text-white">
                  {selectedSos.status}
                </span>
              </div>

              <div className="p-3 rounded-lg bg-elevated border border-borderline text-xs font-mono space-y-1 text-slate-300">
                <div>Lat/Lng: {selectedSos.lat.toFixed(5)}, {selectedSos.lng.toFixed(5)}</div>
                <div>Battery: {selectedSos.battery_pct ?? selectedSos.batteryPct ?? '?'}%</div>
                <div>Hazard: {selectedSos.hazard_name ?? selectedSos.hazardName ?? '-'}</div>
              </div>

              {(selectedSos.sos_profile ?? selectedSos.sosProfile) && (
                <div className="p-3 rounded-lg bg-canvas border border-borderline text-xs space-y-1 text-slate-300">
                  <p className="font-semibold text-white">Profil Warga (SOS)</p>
                  <p>Nama: {(selectedSos.sos_profile ?? selectedSos.sosProfile)?.name ?? '-'}</p>
                  <p>Telp: {(selectedSos.sos_profile ?? selectedSos.sosProfile)?.phone ?? '-'}</p>
                  <p>Gol. Darah: {(selectedSos.sos_profile ?? selectedSos.sosProfile)?.blood_type ?? '-'}</p>
                  <p>Catatan: {(selectedSos.sos_profile ?? selectedSos.sosProfile)?.medical_note ?? '-'}</p>
                </div>
              )}

              <div>
                <label className="block text-xs text-slate-400 mb-1">Catatan Relawan</label>
                <textarea
                  rows={3}
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  placeholder={t.notesPlaceholder}
                  className="w-full px-3 py-2 rounded-lg bg-elevated border border-borderline text-xs text-white"
                />
              </div>

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => void handleSosTransition('ACKNOWLEDGED')}
                  className="w-full py-2 rounded-lg bg-amber-600/20 hover:bg-amber-600/30 border border-amber-500/40 text-amber-300 text-xs font-semibold"
                >
                  {t.acknowledge}
                </button>
                <button
                  type="button"
                  onClick={() => void handleSosTransition('DISPATCHED')}
                  className="w-full py-2 rounded-lg bg-sky-600/20 hover:bg-sky-600/30 border border-sky-500/40 text-sky-300 text-xs font-semibold"
                >
                  {t.dispatch}
                </button>
                <button
                  type="button"
                  onClick={() => void handleSosTransition('RESOLVED')}
                  className="w-full py-2 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 text-xs font-semibold"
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
