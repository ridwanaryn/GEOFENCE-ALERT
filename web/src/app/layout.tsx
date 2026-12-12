import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'GEOFENCE-ALERT · BPBD Command Center',
  description: 'Location-Based Automatic Hazard Radius Warning System',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id">
      <body style={{ backgroundColor: '#090D16', color: '#F1F5F9', margin: 0 }}>
        {children}
      </body>
    </html>
  );
}
