'use client';

import { AlertTriangle, ShieldCheck, Siren } from 'lucide-react';
import { Locale, WEB_COPY } from '@/lib/i18n';
import { BreachItem, SosItem } from '@/lib/types';

interface BreachSosFeedProps {
  locale: Locale;
  activeTab: 'SOS' | 'BREACHES';
  onTabChange: (tab: 'SOS' | 'BREACHES') => void;
  sosList: SosItem[];
  breaches: BreachItem[];
  selectedSosId: string | null;
  onSelectSos: (sos: SosItem) => void;
  onFocusCoords: (lat: number, lng: number) => void;
}

const STATUS_STYLE: Record<string, string> = {
  OPEN: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-500/40',
  ACKNOWLEDGED:
    'bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-500/40',
  DISPATCHED:
    'bg-teal-50 text-teal-800 border-teal-300 dark:bg-teal-950/40 dark:text-teal-300 dark:border-teal-500/40',
  RESOLVED:
    'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-500/40',
};

export function BreachSosFeed({
  locale,
  activeTab,
  onTabChange,
  sosList,
  breaches,
  selectedSosId,
  onSelectSos,
  onFocusCoords,
}: BreachSosFeedProps) {
  const t = WEB_COPY[locale];
  const openCount = sosList.filter((s) => s.status !== 'RESOLVED').length;
  const isId = locale === 'id';

  return (
    <aside className="w-80 shrink-0 bg-panel border-r border-borderline flex flex-col h-full overflow-hidden">
      <div className="p-3.5 border-b border-borderline">
        <p className="text-[11px] font-mono font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2.5">
          {t.liveFeed}
        </p>
        <div className="grid grid-cols-2 gap-1.5 bg-canvas border border-borderline p-1 rounded-xl">
          <button
            type="button"
            onClick={() => onTabChange('SOS')}
            className={`py-1.5 text-xs font-bold rounded-lg transition ${
              activeTab === 'SOS'
                ? 'bg-gradient-to-r from-rose-600 to-red-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {t.sosTab} ({openCount})
          </button>
          <button
            type="button"
            onClick={() => onTabChange('BREACHES')}
            className={`py-1.5 text-xs font-bold rounded-lg transition ${
              activeTab === 'BREACHES'
                ? 'bg-amber-500 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {t.breachTab} ({breaches.length})
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-borderline">
        {activeTab === 'SOS' ? (
          sosList.length === 0 ? (
            <div className="p-4">
              <div className="rounded-2xl bg-elevated/90 border border-borderline px-5 py-8 flex flex-col items-center text-center shadow-sm">
                <div className="w-12 h-12 rounded-full bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center text-emerald-500 mb-3.5">
                  <ShieldCheck className="w-6 h-6" />
                </div>
                <p className="text-sm font-bold text-slate-900 dark:text-white">
                  {isId ? 'Belum ada sinyal SOS aktif' : 'No active SOS signals'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
                  {isId
                    ? 'Semua aman. Sistem terus memantau secara langsung dan akan menampilkan sinyal baru di sini.'
                    : 'All clear. The system is monitoring live and will surface incoming alerts here.'}
                </p>
              </div>
            </div>
          ) : (
            sosList.map((sos) => {
              const profile = sos.sos_profile ?? sos.sosProfile;
              const hazardName = sos.hazard_name ?? sos.hazardName ?? 'Lokasi Umum';
              const isSelected = selectedSosId === sos.id;
              return (
                <button
                  key={sos.id}
                  type="button"
                  onClick={() => onSelectSos(sos)}
                  className={`w-full text-left p-3.5 hover:bg-elevated/70 transition ${
                    isSelected ? 'bg-rose-50/80 dark:bg-rose-950/30 border-l-4 border-l-rose-600' : ''
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="flex items-center gap-1.5 text-xs font-bold text-rose-700 dark:text-rose-400">
                      <Siren className="w-3.5 h-3.5" />
                      {profile?.name ? profile.name : `SOS #${sos.id.slice(0, 6)}`}
                    </span>
                    <span
                      className={`text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded border ${
                        STATUS_STYLE[sos.status] ?? ''
                      }`}
                    >
                      {sos.status}
                    </span>
                  </div>
                  <p className="text-xs text-slate-800 dark:text-slate-200 font-medium truncate">{hazardName}</p>
                  <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-1">
                    {sos.lat.toFixed(4)}, {sos.lng.toFixed(4)}
                  </p>
                </button>
              );
            })
          )
        ) : breaches.length === 0 ? (
          <div className="p-4">
            <div className="rounded-2xl bg-elevated/90 border border-borderline px-5 py-8 flex flex-col items-center text-center shadow-sm">
              <div className="w-12 h-12 rounded-full bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center text-emerald-500 mb-3.5">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                {isId ? 'Belum ada pelanggaran geofence' : 'No geofence breaches'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
                {isId
                  ? 'Semua perangkat terpantau di luar radius bahaya aktif.'
                  : 'All monitored devices are outside active hazard zones.'}
              </p>
            </div>
          </div>
        ) : (
          breaches.map((b) => {
            const tier = b.alert_tier ?? b.alertTier ?? 'ADVISORY';
            const hazardName = b.hazard_name ?? b.hazardName ?? b.hazard_zone_id ?? b.hazardZoneId;
            return (
              <button
                key={b.id}
                type="button"
                onClick={() => onFocusCoords(b.lat, b.lng)}
                className="w-full text-left p-3.5 hover:bg-elevated/70 transition"
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300 truncate">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                    <span className="truncate">{hazardName}</span>
                  </span>
                  <span
                    className={`text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded border shrink-0 ${
                      tier === 'CRITICAL'
                        ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-500/40'
                        : 'bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-500/40'
                    }`}
                  >
                    {tier}
                  </span>
                </div>
                <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  {b.lat.toFixed(4)}, {b.lng.toFixed(4)}
                </p>
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
}
