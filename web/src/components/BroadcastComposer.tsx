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

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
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
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-panel border border-borderline rounded-xl p-6 shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2 text-white font-bold">
            <Megaphone className="w-4 h-4 text-red-400" />
            Siaran Darurat Manual (FCM + WebSocket)
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-300 mb-1">Judul (ID)</label>
              <input
                value={titleId}
                onChange={(e) => setTitleId(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-lg bg-elevated border border-borderline text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Title (EN)</label>
              <input
                value={titleEn}
                onChange={(e) => setTitleEn(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-lg bg-elevated border border-borderline text-sm text-white"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">Pesan (ID)</label>
            <textarea
              rows={2}
              value={bodyId}
              onChange={(e) => setBodyId(e.target.value)}
              required
              className="w-full px-3 py-2 rounded-lg bg-elevated border border-borderline text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">Message (EN)</label>
            <textarea
              rows={2}
              value={bodyEn}
              onChange={(e) => setBodyEn(e.target.value)}
              required
              className="w-full px-3 py-2 rounded-lg bg-elevated border border-borderline text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">Alert Tier</label>
            <select
              value={tier}
              onChange={(e) => setTier(e.target.value as 'CRITICAL' | 'ADVISORY')}
              className="w-full px-3 py-2 rounded-lg bg-elevated border border-borderline text-sm text-white"
            >
              <option value="CRITICAL">CRITICAL</option>
              <option value="ADVISORY">ADVISORY</option>
            </select>
          </div>
          <button
            type="submit"
            disabled={sending}
            className="w-full py-2.5 rounded-lg bg-red-600 hover:bg-red-500 text-white font-semibold text-sm"
          >
            {sending ? 'Mengirim...' : 'Kirim Siaran Sekarang'}
          </button>
        </form>
      </div>
    </div>
  );
}
