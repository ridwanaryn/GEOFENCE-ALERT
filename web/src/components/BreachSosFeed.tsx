'use client';

import { AlertTriangle, Siren } from 'lucide-react';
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
  OPEN: 'bg-red-600/20 text-red-400 border-red-500/40',
  ACKNOWLEDGED: 'bg-amber-600/20 text-amber-300 border-amber-500/40',
  DISPATCHED: 'bg-sky-600/20 text-sky-300 border-sky-500/40',
  RESOLVED: 'bg-emerald-600/20 text-emerald-300 border-emerald-500/40',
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

  return (
    <aside className="w-80 shrink-0 bg-panel border-r border-borderline flex flex-col h-full overflow-hidden">
      <div className="p-3.5 border-b border-borderline">
        <p className="text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-2.5">
          {t.liveFeed}
        </p>
        <div className="grid grid-cols-2 gap-1.5 bg-canvas p-1 rounded-lg">
          <button
            type="button"
            onClick={() => onTabChange('SOS')}
            className={`py-1.5 text-xs font-semibold rounded-md transition ${
              activeTab === 'SOS' ? 'bg-red-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            {t.sosTab} ({openCount})
          </button>
          <button
            type="button"
            onClick={() => onTabChange('BREACHES')}
            className={`py-1.5 text-xs font-semibold rounded-md transition ${
              activeTab === 'BREACHES' ? 'bg-amber-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            {t.breachTab} ({breaches.length})
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-borderline">
        {activeTab === 'SOS' ? (
          sosList.length === 0 ? (
            <p className="p-4 text-xs text-slate-500">Belum ada sinyal SOS aktif.</p>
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
                    isSelected ? 'bg-elevated border-l-2 border-l-hazard-sos' : ''
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="flex items-center gap-1.5 text-xs font-bold text-rose-400">
                      <Siren className="w-3.5 h-3.5" />
                      {profile?.name ? profile.name : `SOS #${sos.id.slice(0, 6)}`}
                    </span>
                    <span
                      className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${
                        STATUS_STYLE[sos.status] ?? ''
                      }`}
                    >
                      {sos.status}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 truncate">{hazardName}</p>
                  <p className="text-[11px] font-mono text-slate-500 mt-1">
                    {sos.lat.toFixed(4)}, {sos.lng.toFixed(4)}
                  </p>
                </button>
              );
            })
          )
        ) : breaches.length === 0 ? (
          <p className="p-4 text-xs text-slate-500">Belum ada pelanggaran geofence.</p>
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
                <div className="flex items-center justify-between mb-1">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    {hazardName}
                  </span>
                  <span className="text-[10px] font-mono text-slate-400">{tier}</span>
                </div>
                <p className="text-[11px] font-mono text-slate-500">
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
