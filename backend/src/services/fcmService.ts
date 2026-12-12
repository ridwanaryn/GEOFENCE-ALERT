import fs from 'node:fs';
import admin from 'firebase-admin';
import { DataStore } from '../db/store.js';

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
  };
}
