'use client';

import { Megaphone, X } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { sendBroadcast } from '@/lib/api';

interface BroadcastComposerProps {
  open: boolean;
  onClose: () => void;
  onSent: () => void;
}

export function BroadcastComposer({ open, onClose, onSent }: BroadcastComposerProps) {
  const [titleId, setTitleId] = useState('PERINGATAN DINI BPBD');
  const [titleEn, setTitleEn] = useState('BPBD EARLY WARNING');
  const [bodyId, setBodyId] = useState('Warga di sekitar lereng selatan segera menuju titik aman.');
  const [bodyEn, setBodyEn] = useState('Residents near the southern slope evacuate to safe ground.');
  const [tier, setTier] = useState<'CRITICAL' | 'ADVISORY'>('CRITICAL');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSending(true);
    try {
      await sendBroadcast({
        title_id: titleId,
        title_en: titleEn,
        body_id: bodyId,
        body_en: bodyEn,
        alert_tier: tier,
      });
      onSent();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim siaran darurat');
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[1300] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg bg-panel border border-borderline text-slate-900 dark:text-slate-100 rounded-2xl p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5 text-slate-900 dark:text-white font-bold">
            <span className="w-8 h-8 rounded-lg bg-rose-100 text-rose-600 dark:bg-rose-500/20 dark:text-rose-400 flex items-center justify-center">
              <Megaphone className="w-4 h-4" />
            </span>
            Siaran Darurat Manual (FCM + WebSocket)
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-700 dark:hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Judul (ID)</label>
              <input
                value={titleId}
                onChange={(e) => setTitleId(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-lg bg-elevated border border-borderline text-sm text-slate-900 dark:text-white focus:outline-none focus:border-accent"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Title (EN)</label>
              <input
                value={titleEn}
                onChange={(e) => setTitleEn(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-lg bg-elevated border border-borderline text-sm text-slate-900 dark:text-white focus:outline-none focus:border-accent"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Pesan (ID)</label>
            <textarea
              rows={2}
              value={bodyId}
              onChange={(e) => setBodyId(e.target.value)}
              required
              className="w-full px-3 py-2 rounded-lg bg-elevated border border-borderline text-sm text-slate-900 dark:text-white focus:outline-none focus:border-accent"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Message (EN)</label>
            <textarea
              rows={2}
              value={bodyEn}
              onChange={(e) => setBodyEn(e.target.value)}
              required
              className="w-full px-3 py-2 rounded-lg bg-elevated border border-borderline text-sm text-slate-900 dark:text-white focus:outline-none focus:border-accent"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Alert Tier</label>
            <select
              value={tier}
              onChange={(e) => setTier(e.target.value as 'CRITICAL' | 'ADVISORY')}
              className="w-full px-3 py-2 rounded-lg bg-elevated border border-borderline text-sm text-slate-900 dark:text-white focus:outline-none focus:border-accent"
            >
              <option value="CRITICAL">CRITICAL</option>
              <option value="ADVISORY">ADVISORY</option>
            </select>
          </div>
          {error && (
            <div className="text-xs text-red-700 bg-red-50 border border-red-200 dark:text-red-300 dark:bg-red-950/50 dark:border-red-700/50 rounded-lg p-2.5">
              {error}
            </div>
          )}
          <button
            type="submit"
            disabled={sending}
            className="w-full py-2.5 rounded-lg bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500 text-white font-semibold text-sm shadow-sm disabled:opacity-60 transition"
          >
            {sending ? 'Mengirim...' : 'Kirim Siaran Sekarang'}
          </button>
        </form>
      </div>
    </div>
  );
}
