import fs from 'node:fs';
import admin from 'firebase-admin';
import { DataStore } from '../db/store.js';
import { SosStatus } from '../db/types.js';

export interface FcmDispatcher {
  sendZoneSync(): Promise<number>;
  sendManualBroadcast(payload: {
    id: string;
    titleId: string;
    titleEn: string;
    bodyId: string;
    bodyEn: string;
    alertTier: 'CRITICAL' | 'ADVISORY';
  }): Promise<number>;
  sendSosStatusUpdate(payload: {
    incidentId: string;
    deviceId: string;
    status: SosStatus;
    assignedToName: string | null;
    volunteerNotes: string;
  }): Promise<number>;
}

function sosPushCopy(status: SosStatus, notes: string): { titleId: string; titleEn: string; bodyId: string; bodyEn: string } {
  const noteSuffix = notes ? ` — ${notes}` : '';
  switch (status) {
    case 'ACKNOWLEDGED':
      return {
        titleId: 'SOS Dikonfirmasi Petugas',
        titleEn: 'SOS Acknowledged',
        bodyId: `BPBD/Relawan telah menerima dan memverifikasi SOS Anda${noteSuffix}.`,
        bodyEn: `Responders have received and verified your SOS${noteSuffix}.`,
      };
    case 'DISPATCHED':
      return {
        titleId: 'Tim Relawan Menuju Lokasi!',
        titleEn: 'Response Team Dispatched!',
        bodyId: `Tim SAR/Relawan sedang menuju koordinat Anda${noteSuffix}.`,
        bodyEn: `A rescue team is en route to your location${noteSuffix}.`,
      };
    case 'RESOLVED':
      return {
        titleId: 'Insiden SOS Selesai',
        titleEn: 'SOS Incident Resolved',
        bodyId: `Laporan SOS Anda telah ditandai selesai oleh petugas${noteSuffix}.`,
        bodyEn: `Your SOS incident has been marked resolved${noteSuffix}.`,
      };
    default:
      return {
        titleId: 'Status SOS Diperbarui',
        titleEn: 'SOS Status Updated',
        bodyId: `Status SOS Anda saat ini: ${status}${noteSuffix}.`,
        bodyEn: `Your SOS status is now: ${status}${noteSuffix}.`,
      };
  }
}

export function createFcmDispatcher(store: DataStore, serviceAccountPath: string): FcmDispatcher {
  let enabled = false;

  if (serviceAccountPath && fs.existsSync(serviceAccountPath)) {
    try {
      const credJson = JSON.parse(fs.readFileSync(serviceAccountPath, 'utf8'));
      if (!admin.apps.length) {
        admin.initializeApp({ credential: admin.credential.cert(credJson) });
      }
      enabled = true;
    } catch {
      enabled = false;
    }
  }

  return {
    async sendZoneSync() {
      const tokens = (await store.listDeviceTokens()).map((d) => d.fcmToken).filter(Boolean);
      if (!enabled || tokens.length === 0) return tokens.length;
      await admin.messaging().sendEachForMulticast({
        tokens,
        data: { type: 'ZONE_SYNC', timestamp: new Date().toISOString() },
        android: { priority: 'high' },
      });
      return tokens.length;
    },

    async sendManualBroadcast(payload) {
      const tokens = (await store.listDeviceTokens()).map((d) => d.fcmToken).filter(Boolean);
      if (!enabled || tokens.length === 0) return tokens.length;
      await admin.messaging().sendEachForMulticast({
        tokens,
        notification: {
          title: payload.titleId,
          body: payload.bodyId,
        },
        data: {
          type: 'MANUAL_BROADCAST',
          broadcast_id: payload.id,
          alert_tier: payload.alertTier,
          title_id: payload.titleId,
          title_en: payload.titleEn,
          body_id: payload.bodyId,
          body_en: payload.bodyEn,
        },
        android: { priority: 'high' },
      });
      return tokens.length;
    },

    async sendSosStatusUpdate(payload) {
      const devices = await store.listDeviceTokens();
      const target = devices.find((d) => d.deviceId === payload.deviceId);
      if (!target || !target.fcmToken) return 0;
      if (!enabled) return 1;

      const copy = sosPushCopy(payload.status, payload.volunteerNotes);
      const isEn = target.locale === 'en';
      await admin.messaging().send({
        token: target.fcmToken,
        notification: {
          title: isEn ? copy.titleEn : copy.titleId,
          body: isEn ? copy.bodyEn : copy.bodyId,
        },
        data: {
          type: 'SOS_STATUS_UPDATE',
          incident_id: payload.incidentId,
          status: payload.status,
          assigned_to_name: payload.assignedToName ?? '',
          volunteer_notes: payload.volunteerNotes,
        },
        android: { priority: 'high' },
      });
      return 1;
    },
  };
}
