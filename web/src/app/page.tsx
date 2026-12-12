import Link from 'next/link';

export default function HomePage() {
  return (
    <main style={{ padding: '2rem', fontFamily: 'system-ui, sans-serif' }}>
      <h1>GEOFENCE-ALERT · BPBD &amp; Volunteer Portal</h1>
      <p>Base repository scaffold ready. See EXECUTION.md Phase 6.</p>
      <Link href="/login">Go to Login</Link>
    </main>
  );
}
