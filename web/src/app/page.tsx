'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { getStoredSession } from '@/lib/api';

export default function HomePage() {
  const router = useRouter();

  useEffect(() => {
    const { token } = getStoredSession();
    router.replace(token ? '/dashboard' : '/login');
  }, [router]);

  return (
    <main className="min-h-screen flex items-center justify-center bg-canvas text-zinc-600 font-medium text-sm">
      Memuat Pusat Kendali BPBD...
    </main>
  );
}
