import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'GEOFENCE-ALERT · BPBD Command Center',
  description: 'Location-Based Automatic Hazard Radius Warning System',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id">
      <body className="bg-canvas text-zinc-900 antialiased">{children}</body>
    </html>
  );
}
