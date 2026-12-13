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

  const statusTone = offlineFallback
    ? 'bg-amber-50 border-amber-200 text-amber-800 dark:bg-amber-950/35 dark:border-amber-500/40 dark:text-amber-300'
    : openBreakers.length > 0
      ? 'bg-orange-50 border-orange-200 text-orange-800 dark:bg-orange-950/35 dark:border-orange-500/40 dark:text-orange-300'
      : 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/35 dark:border-emerald-500/40 dark:text-emerald-300';

  const dotColor = offlineFallback
    ? 'bg-amber-500 shadow-[0_0_8px_#f59e0b]'
    : openBreakers.length > 0
      ? 'bg-orange-500 shadow-[0_0_8px_#f97316]'
      : 'bg-emerald-500 shadow-[0_0_8px_#10b981]';

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`px-3 py-1.5 rounded-xl border flex items-center gap-2.5 text-left transition ${statusTone}`}
      >
        <span className={`w-2 h-2 rounded-full shrink-0 ${dotColor}`} />
        <div className="leading-tight">
          <p className="text-xs font-extrabold tracking-wide flex items-center gap-1">
            {offlineFallback ? 'PREVIEW' : openBreakers.length > 0 ? 'DEGRADED' : 'LIVE'}
          </p>
          <p className="text-[10px] font-mono opacity-80">
            {quota ? `${quota.callsLastHour}/${quota.maxCallsPerHour}/h` : 'Offline'}
          </p>
        </div>
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 bg-panel border border-borderline text-slate-900 dark:text-slate-100 rounded-xl shadow-2xl p-3.5 z-[1200] space-y-3 text-left">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-mono font-semibold uppercase text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-emerald-500" />
              API Quota &amp; Sync Logs
            </p>
            <span className="text-[11px] font-mono font-semibold text-teal-600 dark:text-teal-400">
              {quota ? `${quota.remainingCalls} left / hr` : 'Offline'}
            </span>
          </div>

          {openBreakers.length > 0 && (
            <div className="p-2 rounded-lg bg-orange-50 border border-orange-200 dark:bg-orange-950/40 dark:border-orange-500/40 text-xs text-orange-800 dark:text-orange-200 flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-orange-600 dark:text-orange-400" />
              <span>Circuit Open: {openBreakers.join(', ')}</span>
            </div>
          )}

          <div className="space-y-1.5 max-h-48 overflow-y-auto">
            {(overview?.sync_logs ?? []).length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">Belum ada log sinkronisasi.</p>
            ) : (
              overview!.sync_logs.slice(0, 6).map((log) => (
                <div
                  key={log.id}
                  className="flex items-center justify-between text-[11px] font-mono bg-elevated border border-borderline px-2.5 py-1.5 rounded-md"
                >
                  <span className="text-slate-800 dark:text-slate-200 font-medium flex items-center gap-1.5">
                    <CheckCircle2
                      className={`w-3 h-3 ${
                        log.status === 'SUCCESS'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    />
                    {log.provider}
                  </span>
                  <span className="text-slate-500 dark:text-slate-400">{log.status}</span>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
