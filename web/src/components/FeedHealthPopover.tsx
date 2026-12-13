'use client';

import { Activity, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { useState } from 'react';
import { OverviewResponse } from '@/lib/types';

interface FeedHealthPopoverProps {
  overview: OverviewResponse | null;
  offlineFallback: boolean;
}

export function FeedHealthPopover({ overview, offlineFallback }: FeedHealthPopoverProps) {
  const [open, setOpen] = useState(false);
  const quota = overview?.quota_status;
  const openBreakers = quota?.openBreakers ?? [];

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`px-2.5 py-1 rounded-md border text-xs font-mono flex items-center gap-1.5 transition ${
          offlineFallback
            ? 'bg-amber-500/15 border-amber-400/40 text-amber-300'
            : openBreakers.length > 0
              ? 'bg-orange-500/15 border-orange-400/40 text-orange-300'
              : 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
        }`}
      >
        <Activity className="w-3.5 h-3.5" />
        {offlineFallback ? 'PREVIEW' : openBreakers.length > 0 ? 'DEGRADED' : 'LIVE'}
        {quota && (
          <span className="text-[10px] opacity-80">
            · {quota.callsLastHour}/{quota.maxCallsPerHour}/h
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 bg-white border border-zinc-200 text-zinc-900 rounded-xl shadow-2xl p-3.5 z-[1200] space-y-3 text-left">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-mono font-semibold uppercase text-zinc-500">API Quota &amp; Sync Logs</p>
            <span className="text-[11px] font-mono font-semibold text-teal-700">
              {quota ? `${quota.remainingCalls} left / hr` : 'Offline'}
            </span>
          </div>

          {openBreakers.length > 0 && (
            <div className="p-2 rounded-lg bg-orange-50 border border-orange-200 text-xs text-orange-800 flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-orange-600" />
              <span>Circuit Open: {openBreakers.join(', ')}</span>
            </div>
          )}

          <div className="space-y-1.5 max-h-48 overflow-y-auto">
            {(overview?.sync_logs ?? []).length === 0 ? (
              <p className="text-xs text-zinc-500">Belum ada log sinkronisasi.</p>
            ) : (
              overview!.sync_logs.slice(0, 6).map((log) => (
                <div
                  key={log.id}
                  className="flex items-center justify-between text-[11px] font-mono bg-zinc-50 border border-zinc-200/70 px-2.5 py-1.5 rounded-md"
                >
                  <span className="text-zinc-800 font-medium flex items-center gap-1.5">
                    <CheckCircle2
                      className={`w-3 h-3 ${
                        log.status === 'SUCCESS' ? 'text-emerald-600' : 'text-amber-600'
                      }`}
                    />
                    {log.provider}
                  </span>
                  <span className="text-zinc-500">{log.status}</span>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
