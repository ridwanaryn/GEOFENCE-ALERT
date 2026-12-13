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
  OPEN: 'bg-rose-50 text-rose-700 border-rose-200',
  ACKNOWLEDGED: 'bg-amber-50 text-amber-800 border-amber-300',
  DISPATCHED: 'bg-teal-50 text-teal-800 border-teal-300',
  RESOLVED: 'bg-emerald-50 text-emerald-800 border-emerald-200',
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
        <p className="text-[11px] font-mono font-semibold uppercase tracking-wider text-zinc-500 mb-2.5">
          {t.liveFeed}
        </p>
        <div className="grid grid-cols-2 gap-1.5 bg-canvas border border-borderline p-1 rounded-lg">
          <button
            type="button"
            onClick={() => onTabChange('SOS')}
            className={`py-1.5 text-xs font-semibold rounded-md transition ${
              activeTab === 'SOS' ? 'bg-rose-600 text-white shadow-sm' : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            {t.sosTab} ({openCount})
          </button>
          <button
            type="button"
            onClick={() => onTabChange('BREACHES')}
            className={`py-1.5 text-xs font-semibold rounded-md transition ${
              activeTab === 'BREACHES' ? 'bg-amber-500 text-white shadow-sm' : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            {t.breachTab} ({breaches.length})
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-borderline">
        {activeTab === 'SOS' ? (
          sosList.length === 0 ? (
            <p className="p-4 text-xs text-zinc-500">Belum ada sinyal SOS aktif.</p>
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
                  className={`w-full text-left p-3.5 hover:bg-stone-50 transition ${
                    isSelected ? 'bg-rose-50/80 border-l-4 border-l-rose-600' : ''
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="flex items-center gap-1.5 text-xs font-bold text-rose-700">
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
                  <p className="text-xs text-zinc-800 font-medium truncate">{hazardName}</p>
                  <p className="text-[11px] font-mono text-zinc-500 mt-1">
                    {sos.lat.toFixed(4)}, {sos.lng.toFixed(4)}
                  </p>
                </button>
              );
            })
          )
        ) : breaches.length === 0 ? (
          <p className="p-4 text-xs text-zinc-500">Belum ada pelanggaran geofence.</p>
        ) : (
          breaches.map((b) => {
            const tier = b.alert_tier ?? b.alertTier ?? 'ADVISORY';
            const hazardName = b.hazard_name ?? b.hazardName ?? b.hazard_zone_id ?? b.hazardZoneId;
            return (
              <button
                key={b.id}
                type="button"
                onClick={() => onFocusCoords(b.lat, b.lng)}
                className="w-full text-left p-3.5 hover:bg-stone-50 transition"
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-amber-800 truncate">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span className="truncate">{hazardName}</span>
                  </span>
                  <span
                    className={`text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded border shrink-0 ${
                      tier === 'CRITICAL'
                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                        : 'bg-amber-50 text-amber-800 border-amber-300'
                    }`}
                  >
                    {tier}
                  </span>
                </div>
                <p className="text-[11px] font-mono text-zinc-500">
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
