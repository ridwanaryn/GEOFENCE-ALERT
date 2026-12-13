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
        className="px-3 py-1.5 rounded-lg bg-elevated hover:bg-slate-700 border border-borderline text-xs font-semibold text-amber-300 flex items-center gap-1.5"
      >
        <FlaskConical className="w-3.5 h-3.5" />
        Demo
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-64 bg-panel border border-borderline rounded-xl shadow-2xl p-3 z-[1200] space-y-2">
          <p className="text-[11px] font-mono uppercase text-slate-400">Backend Demo Scenarios</p>
          <button
            type="button"
            disabled={busy}
            onClick={() => run('MERAPI_AWAS')}
            className="w-full text-left px-3 py-2 rounded-lg bg-elevated hover:bg-slate-700 text-xs text-white"
          >
            🌋 Simulasi Merapi Level IV (7 km)
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => run('SEMERU_VEN')}
            className="w-full text-left px-3 py-2 rounded-lg bg-elevated hover:bg-slate-700 text-xs text-white"
          >
            🌋 Simulasi Erupsi Semeru (VEN 10 km)
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => run('YOGYA_QUAKE_M62')}
            className="w-full text-left px-3 py-2 rounded-lg bg-elevated hover:bg-slate-700 text-xs text-white"
          >
            📉 Simulasi Gempa M 6.2 Bantul
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => run('RESET')}
            className="w-full text-left px-3 py-2 rounded-lg bg-red-950/60 hover:bg-red-900/60 text-xs text-red-300 flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Demo State
          </button>
        </div>
      )}
    </div>
  );
}
