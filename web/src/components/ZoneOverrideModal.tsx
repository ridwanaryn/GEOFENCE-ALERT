'use client';

import { X } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { createCustomZone, overrideZone } from '@/lib/api';
import { AlertTier, HazardZoneFeature } from '@/lib/types';

interface ZoneOverrideModalProps {
  zone: HazardZoneFeature | null;
  pendingShape: {
    kind: 'circle' | 'polygon';
    lat: number;
    lng: number;
    radiusM: number;
    polygon: { type: 'Polygon'; coordinates: number[][][] } | null;
  } | null;
  onClose: () => void;
  onSaved: () => void;
}

export function ZoneOverrideModal({ zone, pendingShape, onClose, onSaved }: ZoneOverrideModalProps) {
  const [radiusKm, setRadiusKm] = useState(
    zone ? Number((zone.properties.effective_radius_m / 1000).toFixed(1)) : 5,
  );
  const [tier, setTier] = useState<AlertTier>(zone?.properties.alert_tier ?? 'CRITICAL');
  const [customName, setCustomName] = useState('Zona Bahaya BPBD');
  const [rekomendasiId, setRekomendasiId] = useState(
    zone?.properties.rekomendasi_id || 'Jauhi area berbahaya sesuai arahan petugas BPBD.',
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  if (!zone && !pendingShape) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      if (zone) {
        await overrideZone(zone.id, {
          override_radius_m: Math.round(radiusKm * 1000),
          alert_tier: tier,
        });
      } else if (pendingShape) {
        await createCustomZone({
          name: customName,
          alert_tier: tier === 'NONE' ? 'ADVISORY' : tier,
          lat: pendingShape.lat,
          lng: pendingShape.lng,
          default_radius_m: pendingShape.radiusM,
          custom_polygon: pendingShape.polygon,
          rekomendasi_id: rekomendasiId,
          rekomendasi_en: rekomendasiId,
        });
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan zona');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[1300] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-panel border border-borderline text-slate-900 dark:text-slate-100 rounded-2xl p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            {zone ? `Override: ${zone.properties.name}` : 'Buat Zona Bahaya Kustom BPBD'}
          </h2>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-700 dark:hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {!zone && (
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Nama Zona</label>
              <input
                type="text"
                required
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-elevated border border-borderline text-sm text-slate-900 dark:text-white focus:outline-none focus:border-accent"
              />
            </div>
          )}

          {(zone || pendingShape?.kind === 'circle') && (
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Radius Eksklusi:{' '}
                <span className="font-mono font-semibold text-teal-600 dark:text-teal-400">{radiusKm} km</span>
              </label>
              <input
                type="range"
                min={1}
                max={30}
                step={0.5}
                value={zone ? radiusKm : Number((pendingShape!.radiusM / 1000).toFixed(1))}
                onChange={(e) => setRadiusKm(Number(e.target.value))}
                disabled={!zone}
                className="w-full accent-teal-600"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Tingkat Peringatan (Alert Tier)
            </label>
            <select
              value={tier}
              onChange={(e) => setTier(e.target.value as AlertTier)}
              className="w-full px-3 py-2 rounded-lg bg-elevated border border-borderline text-sm text-slate-900 dark:text-white focus:outline-none focus:border-accent"
            >
              <option value="CRITICAL">Tier 1 — CRITICAL (Bypass Silent Mode)</option>
              <option value="ADVISORY">Tier 2 — ADVISORY (Banner / Notifikasi)</option>
            </select>
          </div>

          {!zone && (
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Instruksi Resmi (ID)
              </label>
              <textarea
                rows={3}
                value={rekomendasiId}
                onChange={(e) => setRekomendasiId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-elevated border border-borderline text-sm text-slate-900 dark:text-white focus:outline-none focus:border-accent"
              />
            </div>
          )}

          {error && (
            <div className="text-xs text-red-700 bg-red-50 border border-red-200 dark:text-red-300 dark:bg-red-950/50 dark:border-red-700/50 rounded-lg p-2.5">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full py-2.5 rounded-lg bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500 text-white font-semibold text-sm shadow-sm disabled:opacity-60 transition"
          >
            {saving ? 'Menyimpan...' : 'Simpan & Push ke Ponsel'}
          </button>
        </form>
      </div>
    </div>
  );
}
