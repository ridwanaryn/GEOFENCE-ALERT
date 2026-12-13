'use client';

import { FlaskConical, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { triggerDemoScenario } from '@/lib/api';

interface DemoControllerProps {
  onApplied: () => void;
}

export function DemoController({ onApplied }: DemoControllerProps) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const run = async (scenario: 'MERAPI_AWAS' | 'SEMERU_VEN' | 'YOGYA_QUAKE_M62' | 'RESET') => {
    setBusy(true);
    try {
      await triggerDemoScenario(scenario);
      onApplied();
      setOpen(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="h-9 px-3 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-800 dark:bg-amber-950/35 dark:hover:bg-amber-900/45 dark:border-amber-500/40 dark:text-amber-300 text-xs font-semibold flex items-center gap-1.5 transition"
      >
        <FlaskConical className="w-3.5 h-3.5" />
        Demo
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-64 bg-panel border border-borderline text-slate-900 dark:text-slate-100 rounded-xl shadow-2xl p-3 z-[1200] space-y-2">
          <p className="text-[11px] font-mono font-semibold uppercase text-slate-500 dark:text-slate-400">
            Backend Demo Scenarios
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => run('MERAPI_AWAS')}
            className="w-full text-left px-3 py-2 rounded-lg bg-elevated hover:bg-amber-50 dark:hover:bg-amber-950/30 border border-borderline text-xs font-medium text-slate-800 dark:text-slate-100 transition"
          >
            🌋 Simulasi Merapi Level IV (7 km)
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => run('SEMERU_VEN')}
            className="w-full text-left px-3 py-2 rounded-lg bg-elevated hover:bg-amber-50 dark:hover:bg-amber-950/30 border border-borderline text-xs font-medium text-slate-800 dark:text-slate-100 transition"
          >
            🌋 Simulasi Erupsi Semeru (VEN 10 km)
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => run('YOGYA_QUAKE_M62')}
            className="w-full text-left px-3 py-2 rounded-lg bg-elevated hover:bg-amber-50 dark:hover:bg-amber-950/30 border border-borderline text-xs font-medium text-slate-800 dark:text-slate-100 transition"
          >
            📉 Simulasi Gempa M 6.2 Bantul
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => run('RESET')}
            className="w-full text-left px-3 py-2 rounded-lg bg-red-50 hover:bg-red-100 border border-red-200 dark:bg-red-950/40 dark:hover:bg-red-900/50 dark:border-red-500/40 text-xs font-semibold text-red-700 dark:text-red-300 flex items-center gap-1.5 transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Demo State
          </button>
        </div>
      )}
    </div>
  );
}
