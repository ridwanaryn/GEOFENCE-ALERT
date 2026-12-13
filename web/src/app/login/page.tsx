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
    <main className="min-h-screen bg-gradient-to-br from-stone-100 via-orange-50/40 to-teal-50/60 flex items-center justify-center p-6 relative overflow-hidden">
      <div className="absolute inset-0 opacity-25 bg-[radial-gradient(circle_at_top_left,_#ef4444_0%,_transparent_45%),radial-gradient(circle_at_bottom_right,_#0d9488_0%,_transparent_45%)] pointer-events-none" />
      <div className="w-full max-w-md bg-white border border-zinc-200 rounded-2xl shadow-xl relative z-10 overflow-hidden">
        <div className="h-1.5 w-full bg-gradient-to-r from-red-600 via-amber-500 to-teal-500" />
        <div className="p-8">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-red-600 to-orange-500 flex items-center justify-center text-white shadow-sm">
                <ShieldAlert className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs font-mono font-semibold uppercase tracking-widest text-teal-700">GEOFENCE-ALERT</p>
                <h1 className="text-lg font-bold text-zinc-900">{t.loginTitle}</h1>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setLocale(locale === 'id' ? 'en' : 'id')}
              className="px-2.5 py-1 text-xs font-mono font-semibold rounded-md bg-zinc-100 border border-zinc-300 text-zinc-700 hover:bg-zinc-200 transition"
            >
              {locale.toUpperCase()}
            </button>
          </div>

          <p className="text-sm text-zinc-600 mb-6">{t.loginSubtitle}</p>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1.5">{t.email}</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@bpbd.demo"
                className="w-full px-3.5 py-2.5 rounded-lg bg-zinc-50 border border-zinc-300 text-zinc-900 text-sm focus:outline-none focus:border-accent"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1.5">{t.password}</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 rounded-lg bg-zinc-50 border border-zinc-300 text-zinc-900 text-sm focus:outline-none focus:border-accent"
              />
            </div>

            {error && (
              <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-lg bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-500 hover:to-rose-500 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-sm transition disabled:opacity-60"
            >
              <Lock className="w-4 h-4" />
              {loading ? '...' : t.signIn}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-zinc-200">
            <p className="text-[11px] font-mono font-semibold uppercase tracking-wider text-zinc-500 mb-2.5">
              Hackathon Demo Quick-Fill
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setEmail('admin@bpbd.demo');
                  setPassword('admin123');
                }}
                className="px-3 py-2 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-xs font-medium text-rose-800 flex items-center justify-center gap-1.5 transition"
              >
                <ShieldAlert className="w-3.5 h-3.5 text-rose-600" />
                {t.demoAdmin}
              </button>
              <button
                type="button"
                onClick={() => {
                  setEmail('relawan@bpbd.demo');
                  setPassword('relawan123');
                }}
                className="px-3 py-2 rounded-lg bg-teal-50 hover:bg-teal-100 border border-teal-200 text-xs font-medium text-teal-800 flex items-center justify-center gap-1.5 transition"
              >
                <UserCheck className="w-3.5 h-3.5 text-teal-600" />
                {t.demoVolunteer}
              </button>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
