'use client';

import { Megaphone, Siren, X } from 'lucide-react';

export interface ToastNotice {
  id: string;
  kind: 'SOS' | 'BROADCAST';
  title: string;
  body: string;
  lat?: number;
  lng?: number;
}

interface AlertToastProps {
  toasts: ToastNotice[];
  onDismiss: (id: string) => void;
  onInspectCoords?: (lat: number, lng: number) => void;
}

export function playDashboardChime() {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.setValueAtTime(660, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
  } catch {
    // Audio playback may be blocked prior to user interaction
  }
}

export function AlertToastStack({ toasts, onDismiss, onInspectCoords }: AlertToastProps) {
  if (toasts.length === 0) return null;

  return (
    <div className="fixed top-16 left-1/2 -translate-x-1/2 z-[1250] flex flex-col gap-2.5 w-96 max-w-[calc(100vw-2rem)] pointer-events-auto">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`rounded-xl border p-3.5 shadow-2xl backdrop-blur ${
            toast.kind === 'SOS'
              ? 'bg-rose-600 border-rose-400 text-white'
              : 'bg-panel/95 border-amber-400/70 text-slate-900 dark:text-slate-100'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold">
              {toast.kind === 'SOS' ? (
                <Siren className="w-4 h-4 text-white shrink-0" />
              ) : (
                <Megaphone className="w-4 h-4 text-amber-500 shrink-0" />
              )}
              <span>{toast.title}</span>
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className={
                toast.kind === 'SOS'
                  ? 'text-rose-100 hover:text-white'
                  : 'text-slate-400 hover:text-slate-700 dark:hover:text-white'
              }
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p
            className={`text-xs mt-1.5 leading-relaxed ${
              toast.kind === 'SOS' ? 'text-rose-50' : 'text-slate-700 dark:text-slate-300'
            }`}
          >
            {toast.body}
          </p>
          {toast.lat !== undefined && toast.lng !== undefined && onInspectCoords && (
            <button
              type="button"
              onClick={() => {
                onInspectCoords(toast.lat!, toast.lng!);
                onDismiss(toast.id);
              }}
              className={`mt-2 text-[11px] font-mono font-semibold px-2 py-0.5 rounded transition ${
                toast.kind === 'SOS'
                  ? 'bg-white/20 hover:bg-white/30 text-white'
                  : 'bg-teal-50 hover:bg-teal-100 text-teal-700 dark:bg-teal-950/50 dark:text-teal-300 dark:hover:bg-teal-900/60'
              }`}
            >
              Lokasi Peta ({toast.lat.toFixed(4)}, {toast.lng.toFixed(4)}) →
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
