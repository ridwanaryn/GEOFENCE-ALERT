import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'GEOFENCE-ALERT · BPBD Command Center',
  description: 'Location-Based Automatic Hazard Radius Warning System',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id" className="dark">
      <body className="bg-canvas text-slate-100 antialiased">{children}</body>
    </html>
  );
}
