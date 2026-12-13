'use client';

import { ShieldAlert, UserCheck, Lock } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';
import { loginRequest, saveSession } from '@/lib/api';
import { Locale, WEB_COPY } from '@/lib/i18n';

export default function LoginPage() {
  const router = useRouter();
  const [locale, setLocale] = useState<Locale>('id');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const t = WEB_COPY[locale];

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await loginRequest(email, password);
      saveSession(data.access_token, data.user);
      router.push('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-canvas flex items-center justify-center p-6 relative overflow-hidden">
      <div className="absolute inset-0 opacity-20 bg-[radial-gradient(circle_at_top,_#dc2626_0%,_transparent_55%)] pointer-events-none" />
      <div className="w-full max-w-md bg-panel border border-borderline rounded-2xl p-8 shadow-2xl relative z-10">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-600/20 border border-red-500/40 flex items-center justify-center text-red-500">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-mono uppercase tracking-widest text-accent">GEOFENCE-ALERT</p>
              <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100">{t.loginTitle}</h1>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setLocale(locale === 'id' ? 'en' : 'id')}
            className="px-2.5 py-1 text-xs font-mono rounded-md bg-elevated border border-borderline text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
          >
            {locale.toUpperCase()}
          </button>
        </div>

        <p className="text-sm text-slate-600 dark:text-slate-400 mb-6">{t.loginSubtitle}</p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">{t.email}</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@bpbd.demo"
              className="w-full px-3.5 py-2.5 rounded-lg bg-elevated border border-borderline text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:border-accent"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">{t.password}</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3.5 py-2.5 rounded-lg bg-elevated border border-borderline text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:border-accent"
            />
          </div>

          {error && (
            <div className="text-xs text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800/60 rounded-lg p-2.5">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-lg bg-red-600 hover:bg-red-500 text-white font-semibold text-sm flex items-center justify-center gap-2 transition disabled:opacity-60"
          >
            <Lock className="w-4 h-4" />
            {loading ? '...' : t.signIn}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-borderline">
          <p className="text-[11px] font-mono uppercase tracking-wider text-slate-500 mb-2.5">
            Hackathon Demo Quick-Fill
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                setEmail('admin@bpbd.demo');
                setPassword('admin123');
              }}
              className="px-3 py-2 rounded-lg bg-elevated hover:bg-slate-200 dark:hover:bg-slate-700 border border-borderline text-xs text-slate-800 dark:text-slate-200 flex items-center justify-center gap-1.5"
            >
              <ShieldAlert className="w-3.5 h-3.5 text-red-500 dark:text-red-400" />
              {t.demoAdmin}
            </button>
            <button
              type="button"
              onClick={() => {
                setEmail('relawan@bpbd.demo');
                setPassword('relawan123');
              }}
              className="px-3 py-2 rounded-lg bg-elevated hover:bg-slate-200 dark:hover:bg-slate-700 border border-borderline text-xs text-slate-800 dark:text-slate-200 flex items-center justify-center gap-1.5"
            >
              <UserCheck className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
              {t.demoVolunteer}
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
